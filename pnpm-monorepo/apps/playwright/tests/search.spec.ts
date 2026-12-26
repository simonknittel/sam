import type { Locator, Page } from "@playwright/test";
import {
  AuditEventType,
  SearchContentType,
  SearchPlace,
  WikiPageVisibilityChoice,
} from "@sam-monorepo/domain";
import {
  AccessLevel,
  createAppEvent,
  createCitizen,
  createRole,
  createWikiPage,
  futureEvent,
  roleGrant,
  wikiDocument,
  wikiParagraph,
} from "../fixtures/factories";
import {
  ALL_RESULTS_TEXT,
  clickUntilVisible,
  fillUntilVisible,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const DAY = 24 * 60 * 60 * 1_000;

const menuOf = (page: Page) => page.getByRole("dialog", { name: "Navigation" });

/** The entries of the menu and the hits, without the link to all results */
const optionsOf = (page: Page) =>
  menuOf(page).getByRole("option").filter({ hasNotText: ALL_RESULTS_TEXT });

const openMenu = async (page: Page) => {
  await page.goto("/app/dashboard");
  await waitForAppShellHydration(page);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(menuOf(page)).toBeVisible();
};

const searchInMenu = async (page: Page, query: string, reaction: Locator) => {
  await openMenu(page);
  await fillUntilVisible(
    menuOf(page).getByPlaceholder("Suche ..."),
    query,
    reaction,
  );
};

const isSearchRequest = (url: URL) =>
  url.pathname.startsWith("/api/trpc/") && url.pathname.includes("search.find");

test("Ctrl+K finds the content that the viewer can access, and the admin mode finds all", async ({
  page,
  prisma,
  signIn,
  switchUser,
  enableAdminMode,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "leser",
    permissionStrings: ["citizen;read", "event;read"],
  });
  const admin = await createCitizen(prisma, { handle: "admin", admin: true });
  const secretRole = await createRole(prisma, { name: "geheim" });

  await createCitizen(prisma, { handle: "falkenauge" });
  const handbook = await createWikiPage(prisma, {
    title: "Handbuch",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const wikiPage = await createWikiPage(prisma, {
    title: "Stationen",
    parentId: handbook.id,
    content: wikiDocument(
      wikiParagraph("Am Falkenhorst tanken alle Schiffe vor dem Sprung."),
    ),
  });
  await createWikiPage(prisma, {
    title: "Falkenplan",
    visibility: WikiPageVisibilityChoice.Restricted,
    grants: [roleGrant(secretRole.id, AccessLevel.View)],
  });
  await createAppEvent(prisma, {
    name: "Falkenjagd",
    createdById: viewer.entity.id,
    startTime: new Date(Date.now() - 2 * DAY),
    endTime: new Date(Date.now() - DAY),
  });
  await createAppEvent(prisma, {
    name: "Falkenflug",
    createdById: viewer.entity.id,
    ...futureEvent(),
  });
  await synchronizeSearchIndex();

  const options = optionsOf(page);
  const wikiHit = options.filter({ hasText: "Stationen" });
  const secretHit = options.filter({ hasText: "Falkenplan" });

  await signIn(viewer.user);
  await searchInMenu(page, "falken", wikiHit);
  await expect(options.filter({ hasText: "falkenauge" })).toBeVisible();
  await expect(wikiHit).toContainText("Handbuch");
  await expect(wikiHit).toContainText("Am Falkenhorst tanken");
  await expect(secretHit).toHaveCount(0);

  await expect(options.filter({ hasText: "Falkenflug" })).toBeVisible();
  await expect(options.filter({ hasText: "Falkenjagd" })).toBeVisible();
  const titles = await options.allInnerTexts();
  const positionOf = (title: string) =>
    titles.findIndex((text) => text.includes(title));
  expect(positionOf("Falkenflug")).toBeLessThan(positionOf("Falkenjagd"));

  await wikiHit.click();
  await expect(page).toHaveURL(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);

  await switchUser(admin.user);
  await searchInMenu(page, "falken", wikiHit);
  await expect(secretHit).toHaveCount(0);

  await enableAdminMode();
  await searchInMenu(page, "falken", secretHit);
});

test("Ctrl+K finds the synonyms of a word and the full text of an abbreviation", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, { handle: "leser" });
  for (const title of ["Stealth", "Rules of Engagement"])
    await createWikiPage(prisma, {
      title,
      visibility: WikiPageVisibilityChoice.Public,
    });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  const options = optionsOf(page);
  await searchInMenu(page, "Tarnung", options.filter({ hasText: "Stealth" }));
  await expect(options).toHaveCount(1);

  await menuOf(page).getByPlaceholder("Suche ...").fill("ROE");
  await expect(options).toHaveText(/Rules of Engagement/);
});

test("each finished search is recorded one time", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "falkenauge",
    permissionStrings: ["citizen;read"],
  });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  const hit = page.getByRole("option").filter({ hasText: "falkenauge" });
  const menuInput = menuOf(page).getByPlaceholder("Suche ...");

  /** The text stays in the closed menu, and is not a second search */
  await searchInMenu(page, "falken", hit);
  await page.keyboard.press("Escape");
  await expect(menuOf(page)).toBeHidden();
  await page.keyboard.press("ControlOrMeta+k");
  await expect(hit).toBeVisible();

  /** A different text ends the search before, an entry of the menu is no search */
  await menuInput.fill("auge");
  await expect(hit).toBeVisible();
  await menuInput.fill("changelog");
  await expect(menuOf(page).getByText("Suche läuft …")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/app/changelog");

  await page.goto("/app/dashboard");
  const tileInput = page.getByRole("combobox", { name: "Spynet durchsuchen" });
  await fillUntilVisible(tileInput, "falkenau", hit);
  // Not by its role: the open popup hides the button from screen readers
  await page.getByLabel("Suche löschen").click();
  await expect(hit).toBeHidden();
  await fillUntilVisible(tileInput, "falkenaug", hit);
  await hit.click();
  await expect(page).toHaveURL(`/app/spynet/citizen/${viewer.entity.id}`);

  await expect
    .poll(async () => {
      const events = await prisma.auditEvent.findMany({
        where: { type: AuditEventType.CONTENT_SEARCHED },
        select: { data: true },
        orderBy: { createdAt: "asc" },
      });
      return events.map(({ data }) => data);
    })
    .toEqual(
      [
        { query: "falken", place: SearchPlace.CommandMenu },
        { query: "auge", place: SearchPlace.CommandMenu },
        { query: "falkenau", place: SearchPlace.Spynet },
        { query: "falkenaug", place: SearchPlace.Spynet },
      ].map((input) => ({ arguments: input })),
    );
});

test("a chip limits the search to one source", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "falkenauge",
    permissionStrings: ["citizen;read", "event;read"],
  });
  const wikiPage = await createWikiPage(prisma, {
    title: "Changelog der Falken",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  const options = optionsOf(page);
  const filter = menuOf(page).getByRole("group", {
    name: "Nach Quelle filtern",
  });
  const wikiChip = filter.getByRole("button", { name: "Wiki" });
  const input = menuOf(page).getByPlaceholder("Suche ...");

  await searchInMenu(page, "falken", options.first());
  await expect(options).toHaveCount(2);
  // The viewer can read events, but no event exists
  await expect(filter.getByRole("button")).toHaveText(["Citizens", "Wiki"]);

  await wikiChip.click();
  await expect(wikiChip).toHaveAttribute("aria-pressed", "true");
  await expect(options).toHaveCount(1);
  await expect(options).toContainText("Changelog der Falken");
  await expect(input).toBeFocused();

  // The second click finds everything again, also with the keyboard
  await wikiChip.press("Enter");
  await expect(wikiChip).toHaveAttribute("aria-pressed", "false");
  await expect(options).toHaveCount(2);

  // The filter stays for a changed text, and also hides the entries of the menu
  await wikiChip.click();
  await input.fill("changelog");
  await expect(options).toHaveCount(1);
  await expect(options).toContainText("Changelog der Falken");

  // An empty text removes the filter
  await input.fill("");
  await input.fill("falken");
  await expect(options).toHaveCount(2);
  await expect(wikiChip).toHaveAttribute("aria-pressed", "false");

  // One of the two chips removes the selected hit from the list
  for (const chip of [
    filter.getByRole("button", { name: "Citizens" }),
    wikiChip,
  ]) {
    await chip.click();
    await expect(options).toHaveCount(1);
    await expect(options).toHaveAttribute("aria-selected", "true");
    await chip.click();
    await expect(options).toHaveCount(2);
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
  }

  // The keyboard: from the input to the chips, and then to the hits
  await input.press("Tab");
  await expect(filter.getByRole("button", { name: "Citizens" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(wikiChip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(options).toHaveCount(1);
  await page.keyboard.press("Tab");
  await expect(menuOf(page).getByRole("listbox")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);

  await expect
    .poll(async () => {
      const events = await prisma.auditEvent.findMany({
        where: { type: AuditEventType.CONTENT_SEARCHED },
        select: { data: true },
        orderBy: { createdAt: "asc" },
      });
      return events.map(({ data }) => data);
    })
    .toContainEqual({
      arguments: {
        query: "falken",
        place: SearchPlace.CommandMenu,
        types: [SearchContentType.WikiPage],
      },
    });
});

test("the entries of Ctrl+K stay on top and selected while the hits arrive", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "leser",
    permissionStrings: ["ship;manage"],
  });
  await createWikiPage(prisma, {
    title: "Meine Schiffe verwalten",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  const response = Promise.withResolvers<void>();
  await page.route(isSearchRequest, async (route) => {
    await response.promise;
    await route.continue();
  });

  // A tab of an app: only a search shows it in the menu
  const menuEntry = menuOf(page).getByRole("option", {
    name: /^Meine Schiffe/,
  });
  await searchInMenu(page, "meine schiffe", menuEntry);
  await expect(menuOf(page).getByText("Suche läuft …")).toBeAttached();
  await expect(menuEntry).toHaveAttribute("aria-selected", "true");

  response.resolve();
  const options = optionsOf(page);
  await expect(options).toHaveCount(2);
  await expect(options.last()).toContainText("Meine Schiffe verwalten");
  await expect(options.first()).toHaveAttribute("aria-selected", "true");

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/app/fleet/my-ships");
});

test("the entries of Ctrl+K still work without the search engine", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, { handle: "leser" });
  await signIn(viewer.user);
  await page.route(isSearchRequest, (route) => route.abort());

  await searchInMenu(
    page,
    "changelog",
    menuOf(page).getByText("Die Suche ist fehlgeschlagen."),
  );
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/app/changelog");
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the button in the flyout opens the search", async ({
    page,
    prisma,
    signIn,
    synchronizeSearchIndex,
  }) => {
    const viewer = await createCitizen(prisma, {
      handle: "falkenauge",
      permissionStrings: ["citizen;read"],
    });
    await synchronizeSearchIndex();
    await signIn(viewer.user);
    await page.goto("/app/dashboard");

    const flyoutToggle = page.getByRole("button", { name: "Apps" });
    const searchButton = page.getByRole("button", {
      name: "Suche",
      exact: true,
    });
    await clickUntilVisible(flyoutToggle, searchButton);
    await searchButton.click();
    await expect(searchButton).toBeHidden();

    const input = menuOf(page).getByPlaceholder("Suche ...");
    await expect(input).toBeFocused();
    const hit = menuOf(page).getByRole("option", { name: /falkenauge/ });
    await fillUntilVisible(input, "falken", hit);
    await hit.click();
    await expect(page).toHaveURL(`/app/spynet/citizen/${viewer.entity.id}`);
    await expect(menuOf(page)).toBeHidden();
  });
});
