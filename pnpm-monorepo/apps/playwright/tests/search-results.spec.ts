import type { Page } from "@playwright/test";
import {
  ConfirmationStatus,
  TaskRewardType,
  TaskVisibility,
} from "@sam-monorepo/database/browser";
import {
  AuditEventType,
  SearchContentAge,
  SearchContentType,
  SearchPlace,
  WikiPageVisibilityChoice,
} from "@sam-monorepo/domain";
import { menuOf, searchInMenu, searchInSpynet } from "../fixtures/command-menu";
import {
  createAppEvent,
  createCitizen,
  createWikiPage,
  futureEvent,
  wikiDocument,
  wikiParagraph,
} from "../fixtures/factories";
import {
  ALL_RESULTS_TEXT,
  fillUntilVisible,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const DAY = 24 * 60 * 60 * 1_000;

const resultsOf = (page: Page) =>
  page.locator("#main-content").getByRole("listitem");

const allResultsLink = (page: Page) =>
  page.getByRole("option", { name: ALL_RESULTS_TEXT });

const searchParametersOf = (page: Page) =>
  Object.fromEntries(new URL(page.url()).searchParams);

test("Ctrl+K leads to the page with all results, which shows the text of the notes and has chips for several sources", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const noteType = await prisma.noteType.create({
    data: { name: "Beobachtung" },
  });
  const [open, secret] = await Promise.all(
    ["Offen", "Geheim"].map((name) =>
      prisma.classificationLevel.create({ data: { name } }),
    ),
  );
  const viewer = await createCitizen(prisma, {
    handle: "falkenauge",
    permissionStrings: [
      "citizen;read",
      `note;read;noteTypeId=${noteType.id};classificationLevelId=${open!.id}`,
    ],
  });
  const target = await createCitizen(prisma, { handle: "zielperson" });
  const beforeMatch = "Der erste Satz der Notiz steht weit vor der Fundstelle.";
  const afterMatch = "Danach flog der Konvoi ohne weitere Verluste nach Hause.";
  await prisma.citizenLog.createMany({
    data: [
      {
        content: `${beforeMatch} Beim Falkenhorst gab es ein Gefecht mit drei Angreifern. ${afterMatch}`,
        classificationLevelId: open!.id,
      },
      {
        content: "Verrät den Falkenhorst an die Gegenseite.",
        classificationLevelId: secret!.id,
      },
    ].map((note) => ({
      ...note,
      type: "note",
      citizenId: target.entity.id,
      noteTypeId: noteType.id,
      confirmed: ConfirmationStatus.CONFIRMED,
      confirmedAt: new Date(),
    })),
  });
  await createWikiPage(prisma, {
    title: "Stationen",
    visibility: WikiPageVisibilityChoice.Public,
    content: wikiDocument(wikiParagraph("Am Falkenhorst tanken alle Schiffe.")),
  });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  await page.goto("/app/dashboard");
  await waitForAppShellHydration(page);
  await page.keyboard.press("ControlOrMeta+k");
  await fillUntilVisible(
    page.getByRole("dialog").getByPlaceholder("Suche ..."),
    "falken",
    allResultsLink(page),
  );
  await allResultsLink(page).click();

  const results = resultsOf(page);
  const note = results.filter({ hasText: "Notiz zu zielperson" });
  await expect(
    page.getByRole("heading", { name: "3 Ergebnisse" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(searchParametersOf(page)).toEqual({ q: "falken" });
  await expect(results).toHaveCount(3);
  await expect(note).toContainText(beforeMatch);
  await expect(note).toContainText(afterMatch);
  await expect(page.getByText("Gegenseite")).toHaveCount(0);

  const filter = page.getByRole("group", { name: "Nach Quelle filtern" });
  await filter.getByRole("button", { name: "Notizen" }).click();
  await expect(results).toHaveCount(1);
  await expect(note).toBeVisible();
  await filter.getByRole("button", { name: "Wiki" }).click();
  await expect(results).toHaveCount(2);
  expect(searchParametersOf(page)).toEqual({
    q: "falken",
    type: [SearchContentType.Note, SearchContentType.WikiPage].join(),
  });

  await note.getByRole("link").click();
  await expect(page).toHaveURL(`/app/spynet/citizen/${target.entity.id}/notes`);

  /** The search in the menu continued on the page, thus it is one search */
  await page.goBack();
  await expect(results).toHaveCount(2);
  await page.goForward();
  await expect(page).toHaveURL(`/app/spynet/citizen/${target.entity.id}/notes`);
  // A second record of the first search would arrive before this one
  await page.keyboard.press("ControlOrMeta+k");
  await fillUntilVisible(
    page.getByRole("dialog").getByPlaceholder("Suche ..."),
    "stationen",
    allResultsLink(page),
  );
  await page.keyboard.press("Escape");
  await expect
    .poll(async () => {
      const events = await prisma.auditEvent.findMany({
        where: { type: AuditEventType.CONTENT_SEARCHED },
        select: { data: true },
        orderBy: { createdAt: "asc" },
      });
      return events.map(({ data }) => data);
    })
    .toEqual([
      {
        arguments: {
          query: "falken",
          place: SearchPlace.ResultsPage,
          types: [SearchContentType.Note, SearchContentType.WikiPage],
        },
      },
      { arguments: { query: "stationen", place: SearchPlace.CommandMenu } },
    ]);
});

test("the page with all results shows either the current content or the past events and closed tasks", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "leser",
    permissionStrings: ["event;read", "task;read"],
  });
  await createAppEvent(prisma, {
    name: "Falkenflug",
    createdById: viewer.entity.id,
    ...futureEvent(),
  });
  await createAppEvent(prisma, {
    name: "Falkenjagd",
    createdById: viewer.entity.id,
    startTime: new Date(Date.now() - 2 * DAY),
    endTime: new Date(Date.now() - DAY),
  });
  await prisma.task.create({
    data: {
      title: "Falken zählen",
      visibility: TaskVisibility.PUBLIC,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm und Ehre",
      completedAt: new Date(),
    },
  });
  await createWikiPage(prisma, {
    title: "Falkenkunde",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  const options = menuOf(page).getByRole("option");
  await searchInMenu(page, "falken", options.filter({ hasText: "Falkenflug" }));
  await expect(options).toHaveCount(3);
  await expect(options.filter({ hasText: "Falkenkunde" })).toBeVisible();
  await expect(options.last()).toHaveText(ALL_RESULTS_TEXT);

  /** Without a hit, the menu leads to the outdated content */
  const outdatedResultsLink = options.filter({
    hasText: "Vergangenes und Abgeschlossenes durchsuchen",
  });
  await searchInMenu(page, "falkenjagd", outdatedResultsLink);
  await outdatedResultsLink.click();

  const results = resultsOf(page);
  await expect(results).toHaveCount(1);
  await expect(results).toContainText("Falkenjagd");
  await expect(results).toContainText("Vergangen");
  expect(searchParametersOf(page)).toEqual({
    q: "falkenjagd",
    age: SearchContentAge.Outdated,
  });

  await page.getByRole("textbox", { name: "Suchbegriff" }).fill("falken");
  await expect(results).toHaveCount(2);
  await expect(results.filter({ hasText: "Falkenjagd" })).toBeVisible();
  await expect(results.filter({ hasText: "Falken zählen" })).toContainText(
    "Erfüllt",
  );
  const sources = page
    .getByRole("group", { name: "Nach Quelle filtern" })
    .getByRole("button");
  await expect(sources).toHaveText(["Events", "Tasks"]);

  await page
    .getByRole("radiogroup", { name: "Aktualität" })
    .getByText("Aktuell")
    .click();
  await expect(results.filter({ hasText: "Falkenflug" })).toBeVisible();
  await expect(results.filter({ hasText: "Falkenkunde" })).toBeVisible();
  await expect(results).toHaveCount(2);
  await expect(sources).toHaveText(["Wiki", "Events", "Tasks"]);
  expect(searchParametersOf(page)).toEqual({ q: "falken" });
});

test("the results have pages, and a new search term starts with the first page", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "leser",
    permissionStrings: ["organization;read"],
  });
  await prisma.organization.createMany({
    data: Array.from({ length: 30 }, (_, index) => ({
      name: `Falken ${index}`,
      spectrumId: `FALKEN${index}`,
    })),
  });
  await prisma.organization.create({
    data: { name: "Falken Eisvogel", spectrumId: "EISVOGEL" },
  });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  const results = resultsOf(page);
  await page.goto("/app/search?q=falken");
  await expect(
    page.getByRole("heading", { name: "31 Ergebnisse" }),
  ).toBeVisible();
  await expect(results).toHaveCount(25);
  const firstPage = await results.allInnerTexts();

  const next = page.getByRole("button", { name: "Weiter" });
  await next.click();
  await expect(results).toHaveCount(6);
  await expect(next).toBeDisabled();
  const secondPage = await results.allInnerTexts();
  expect(new Set([...firstPage, ...secondPage]).size).toBe(31);

  await page.getByRole("textbox", { name: "Suchbegriff" }).fill("eisvogel");
  await expect(
    page.getByRole("heading", { name: "1 Ergebnis", exact: true }),
  ).toBeVisible();
  await expect(results).toContainText("Falken Eisvogel");
  expect(searchParametersOf(page)).toEqual({ q: "eisvogel" });

  await page.getByRole("textbox", { name: "Suchbegriff" }).fill("xylophon");
  await expect(
    page.locator("#main-content").getByText("Keine Ergebnisse."),
  ).toBeVisible();
});

test("the Spynet search and the wiki search lead to the results of their sources", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "falkenauge",
    permissionStrings: ["citizen;read", "organization;read"],
  });
  await prisma.organization.create({
    data: { name: "Falken", spectrumId: "FALKEN" },
  });
  await createWikiPage(prisma, {
    title: "Falkenkunde",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  const results = resultsOf(page);
  const link = allResultsLink(page);

  await searchInSpynet(page, "falken", link);
  await link.click();
  await expect(results).toHaveCount(2);
  await expect(results.filter({ hasText: "Falkenkunde" })).toHaveCount(0);
  expect(searchParametersOf(page)).toEqual({
    q: "falken",
    type: [SearchContentType.Citizen, SearchContentType.Organization].join(),
  });

  await page.goto("/app/wiki");
  await fillUntilVisible(
    page
      .locator("#main-content")
      .getByRole("combobox", { name: "Seiten durchsuchen" })
      .last(),
    "falken",
    link,
  );
  await link.click();
  await expect(results).toHaveCount(1);
  await expect(results).toContainText("Falkenkunde");
  expect(searchParametersOf(page)).toEqual({
    q: "falken",
    type: SearchContentType.WikiPage,
  });
});
