import type { Locator, Page } from "@playwright/test";
import {
  AuditEventType,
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
  fillUntilVisible,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const DAY = 24 * 60 * 60 * 1_000;

const menuOf = (page: Page) => page.getByRole("dialog", { name: "Navigation" });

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

  const options = menuOf(page).getByRole("option");
  const wikiHit = options.filter({ hasText: "Stationen" });
  const secretHit = options.filter({ hasText: "Falkenplan" });

  await signIn(viewer.user);
  await searchInMenu(page, "falken", wikiHit);
  await expect(options.filter({ hasText: "falkenauge" })).toBeVisible();
  await expect(wikiHit).toContainText("Handbuch");
  await expect(wikiHit).toContainText("Am Falkenhorst tanken");
  await expect(secretHit).toHaveCount(0);

  const titles = await options.allInnerTexts();
  const positionOf = (title: string) =>
    titles.findIndex((text) => text.includes(title));
  expect(positionOf("Falkenflug")).toBeLessThan(positionOf("Falkenjagd"));

  await wikiHit.click();
  await expect(page).toHaveURL(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  // One event for the search, not one for each letter
  await expect
    .poll(() =>
      prisma.auditEvent.findMany({
        where: { type: AuditEventType.CONTENT_SEARCHED },
        select: { createdById: true, data: true },
      }),
    )
    .toEqual([
      {
        createdById: viewer.user.id,
        data: {
          arguments: { query: "falken", place: SearchPlace.CommandMenu },
        },
      },
    ]);

  await switchUser(admin.user);
  await searchInMenu(page, "falken", wikiHit);
  await expect(secretHit).toHaveCount(0);

  await enableAdminMode();
  await searchInMenu(page, "falken", secretHit);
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
  const options = menuOf(page).getByRole("option");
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
