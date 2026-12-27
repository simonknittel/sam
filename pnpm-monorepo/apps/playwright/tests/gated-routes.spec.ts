import type { Locator, Page } from "@playwright/test";
import { WikiPageVisibilityChoice } from "@sam-monorepo/domain";
import {
  createAppEvent,
  createCitizen,
  createUserWithoutCitizen,
  createWikiPage,
  futureEvent,
} from "../fixtures/factories";
import {
  FORBIDDEN_TEXT,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import {
  LOG_ANALYZER_PAGE_PATH,
  LOG_ANALYZER_PERMISSIONS,
} from "../fixtures/log-analyzer";
import {
  friendListTrigger,
  sharingPopoverTrigger,
} from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";

/**
 * The routes that are closed to a citizen with only the login permission, taken
 * from the pages' own guards. Routes whose gate needs an id (an event, a
 * template, a citizen) stay with the spec that owns that entity: the gate there
 * is about the entity, not about the route.
 */
const GATED_ROUTES = [
  "/app/account/analytics",
  "/app/ai-agents",
  "/app/ai-agents/claude-plugin",
  "/app/ai-agents/clients",
  "/app/ai-agents/manual",
  "/app/apps/external",
  "/app/auec-wallet",
  "/app/career",
  "/app/career/settings",
  "/app/events",
  "/app/events/templates",
  "/app/fleet",
  "/app/fleet/changes",
  "/app/fleet/my-ships",
  "/app/fleet/org",
  "/app/fleet/settings/manufacturer",
  "/app/game-mfd",
  "/app/game-mfd/dashboards",
  "/app/game-telemetry-inspector",
  "/app/iam",
  "/app/iam/inheritance-matrix",
  "/app/iam/permission-matrix",
  "/app/iam/roles",
  "/app/iam/settings",
  "/app/iam/tags",
  "/app/iam/users",
  "/app/manual-notifications",
  "/app/penalty-points",
  "/app/silc",
  "/app/silc/dashboard",
  "/app/silc/settings",
  "/app/silc/transactions",
  "/app/sincome",
  "/app/spynet",
  "/app/spynet/activity",
  "/app/spynet/birthdays",
  "/app/spynet/citizen",
  "/app/spynet/notes",
  "/app/spynet/other",
  "/app/spynet/settings",
  "/app/statistics",
  "/app/system-log",
  "/app/tasks",
  "/app/tools/log-analyzer",
  "/app/wiki/reports",
  "/app/wiki/settings",
] as const;

/**
 * Each route has something that only its rendered page shows, so a gate that
 * closes one of them by mistake fails here. `/app/uploads` is among them on
 * purpose: everyone manages their own files, and `upload;manage` widens the
 * query instead of opening the route.
 */
const OPEN_ROUTES: readonly [route: string, marker: (page: Page) => Locator][] =
  [
    [
      "/app/dashboard",
      (page) => page.getByRole("heading", { name: "Mein Profil" }),
    ],
    ["/app/apps", (page) => page.getByRole("link", { name: "Changelog" })],
    /** The search finds only what the viewer can see in the apps */
    [
      "/app/search",
      (page) => page.getByText("Gib einen Suchbegriff mit mindestens"),
    ],
    /** Each entry type keeps the read rule of its source */
    [
      "/app/calendar",
      (page) => page.getByText("Saisonale Events", { exact: true }),
    ],
    [
      "/app/account/appearance",
      (page) => page.getByRole("heading", { name: "Saisonale Events" }),
    ],
    [
      "/app/uploads",
      (page) => page.getByText("Du hast bisher keine Dateien hochgeladen."),
    ],
    /** The wiki only closes for a viewer without a citizen of their own */
    [
      "/app/wiki",
      (page) => page.getByRole("heading", { name: "Seiten durchsuchen" }),
    ],
  ];

test("a citizen without permissions gets the 403 page on each gated route and the content of each open route", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "ohne-rechte" });
  await signIn(citizen.user);

  const forbidden = page.getByText(FORBIDDEN_TEXT);

  for (const route of GATED_ROUTES) {
    await page.goto(route);
    await expect(forbidden, `${route} must be forbidden`).toBeVisible();
  }

  for (const [route, marker] of OPEN_ROUTES) {
    await page.goto(route);
    await expect(marker(page), `${route} must stay open`).toBeVisible();
    await expect(forbidden, `${route} must stay open`).toHaveCount(0);
  }
});

enum LogAnalyzerAccess {
  Open = "open",
  Gated = "gated",
}

/**
 * Where the Log Analyzer shows for the signed-in user: the page, the list of
 * the apps, the Cmd+K menu, and the trigger of the sharing popover in the
 * top bar
 */
const expectLogAnalyzerAccess = async (
  page: Page,
  access: LogAnalyzerAccess,
) => {
  const isOpen = access === LogAnalyzerAccess.Open;

  await page.goto(LOG_ANALYZER_PAGE_PATH);
  /** The marker of the page is in the bundle of the Log Analyzer */
  await expect(
    isOpen
      ? page.getByRole("button", { name: "Filter", exact: true })
      : page.getByText(FORBIDDEN_TEXT),
  ).toBeVisible();

  await page.goto("/app/apps");
  await expect(
    page.getByRole("link", { name: "Changelog", exact: true }).first(),
  ).toBeVisible();
  const appLink = page
    .locator("#main-content")
    .getByRole("link", { name: "Log Analyzer", exact: true });
  if (isOpen) await expect(appLink.first()).toBeVisible();
  else await expect(appLink).toHaveCount(0);

  /** The shortcut listener is only available after the hydration */
  await waitForAppShellHydration(page);
  await expect(sharingPopoverTrigger(page)).toHaveCount(isOpen ? 1 : 0);
  await expect(friendListTrigger(page)).toHaveCount(isOpen ? 1 : 0);

  const cmdK = page.getByRole("dialog", { name: "Navigation" });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(cmdK).toBeVisible();
  await page.keyboard.type("Log Analyzer");
  /** The Cmd+K menu filters in the browser, thus the list is final at once */
  await expect(
    cmdK.getByRole("option", { name: "Log Analyzer", exact: true }),
  ).toHaveCount(isOpen ? 1 : 0);
  await page.keyboard.press("Escape");
  await expect(cmdK).toBeHidden();
};

/**
 * The Log Analyzer is a control UI of the Remote Control Program. Thus it
 * needs `remoteControlProgram;use` next to `logAnalyzer;read`, also for the
 * own log (decision 24 of the program). The program needs a citizen: admin
 * mode replaces the permission, but not the citizen.
 */
test("the Log Analyzer and the sharing popover need remoteControlProgram;use", async ({
  page,
  prisma,
  signIn,
  switchUser,
  enableAdminMode,
}) => {
  const withProgram = await createCitizen(prisma, {
    handle: "mit-programm",
    permissionStrings: LOG_ANALYZER_PERMISSIONS,
  });
  const withoutProgram = await createCitizen(prisma, {
    handle: "ohne-programm",
    permissionStrings: ["logAnalyzer;read"],
  });
  const adminWithoutCitizen = await createUserWithoutCitizen(prisma, {
    name: "admin-ohne-citizen",
    admin: true,
  });

  // The control: the same checks find the Log Analyzer with both permissions
  await signIn(withProgram.user);
  await expectLogAnalyzerAccess(page, LogAnalyzerAccess.Open);

  await switchUser(withoutProgram.user);
  await expectLogAnalyzerAccess(page, LogAnalyzerAccess.Gated);

  await switchUser(adminWithoutCitizen);
  await enableAdminMode();
  await page.goto(LOG_ANALYZER_PAGE_PATH);
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
  await waitForAppShellHydration(page);
  await expect(sharingPopoverTrigger(page)).toHaveCount(0);
  await expect(friendListTrigger(page)).toHaveCount(0);
});

/** The settings need a permission of their own, also for a reader of the Spynet */
test("the spynet settings answer 403 to a reader of the Spynet", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "spynet-leser",
    permissionStrings: ["citizen;read"],
  });
  await signIn(citizen.user);

  await page.goto("/app/spynet/settings");

  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
  await expect(page).toHaveURL("/app/spynet/settings");
});

/**
 * Next.js renders the segments of a route separately and streams them in one
 * response, thus the redirect of the root layout of `/app` does not stop the
 * data of a nested layout or of `generateMetadata`. The test reads the raw
 * response, because the browser follows the redirect before it shows
 * anything.
 */
test("a user without clearance gets no data of a layout or of a page title", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const permissionStrings = ["event;read"];
  const cleared = await createCitizen(prisma, {
    handle: "mit-freigabe",
    permissionStrings,
  });
  const unconfirmed = await createCitizen(prisma, {
    handle: "unbestaetigt",
    permissionStrings,
  });
  await prisma.user.update({
    where: { id: unconfirmed.user.id },
    data: { emailVerified: null },
  });
  const withoutLogin = await createCitizen(prisma, {
    handle: "ohne-anmeldung",
    permissionStrings,
    canLogIn: false,
  });
  const withoutTwoFactor = await createCitizen(prisma, {
    handle: "ohne-2fa",
    permissionStrings: [...permissionStrings, "role;manage"],
    discordTwoFactorEnabled: false,
  });

  const wikiPage = await createWikiPage(prisma, {
    title: "Sichtbare Wiki-Seite",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await createWikiPage(prisma, {
    title: "Unterseite im Seitenbaum",
    parentId: wikiPage.id,
  });
  const event = await createAppEvent(prisma, {
    name: "Event mit Namen",
    createdById: cleared.entity.id,
    ...futureEvent(),
  });

  const readBodies = async () =>
    Promise.all(
      [`/app/wiki/${wikiPage.id}`, `/app/events/${event.id}`].map(
        async (path) => (await page.request.get(path)).text(),
      ),
    );
  const TITLES = [
    "Sichtbare Wiki-Seite",
    "Unterseite im Seitenbaum",
    "Event mit Namen",
  ];

  // The control: the bodies carry the titles for a user with clearance
  await signIn(cleared.user);
  const clearedBodies = (await readBodies()).join("\n");
  for (const title of TITLES) expect(clearedBodies).toContain(title);

  for (const citizen of [unconfirmed, withoutLogin, withoutTwoFactor]) {
    await switchUser(citizen.user);
    const bodies = (await readBodies()).join("\n");

    for (const title of TITLES)
      expect(
        bodies,
        `${citizen.entity.handle} must not get ${title}`,
      ).not.toContain(title);
  }
});
