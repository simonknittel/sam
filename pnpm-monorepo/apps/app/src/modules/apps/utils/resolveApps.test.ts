import {
  createActor,
  NO_OPEN_DECISIONS,
  OpenDecisionKind,
  type Actor,
  type OpenDecisionGroup,
  type OpenDecisions,
} from "@sam-monorepo/application";
import { UserRole } from "@sam-monorepo/database/browser";
import {
  AppId,
  ReadMarkerSubject,
  transformPermissionStringToPermissionSet,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { INTEGRATED_APPS } from "./INTEGRATED_APPS";
import {
  getPageAccessRule,
  isAllowedByRule,
  resolveAppDotBadgeCounts,
  resolveCommandMenuEntries,
  resolveCreateEntries,
  resolveNavigationTabs,
  resolveOpenDecisionEntries,
} from "./resolveApps";

vi.mock("@/modules/career/queries/getMyReadableFlows", () => ({
  getMyReadableFlows: vi.fn(),
  hasAnyReadableFlow: vi.fn(),
}));

vi.mock("@/modules/event-templates/queries/hasEventTemplatesAccess", () => ({
  hasEventTemplatesAccess: vi.fn(),
}));

vi.mock("./queries/getOpenDecisions", () => ({ getOpenDecisions: vi.fn() }));

const { getMyReadableFlows, hasAnyReadableFlow } =
  await import("@/modules/career/queries/getMyReadableFlows");
const { hasEventTemplatesAccess } =
  await import("@/modules/event-templates/queries/hasEventTemplatesAccess");
const { getOpenDecisions } = await import("./queries/getOpenDecisions");

const createTestActor = (
  permissionStrings: readonly string[],
  adminMode = false,
): Actor =>
  createActor({
    userId: "user",
    userRole: adminMode ? UserRole.ADMIN : null,
    emailConfirmedAt: new Date(),
    citizen: { id: "citizen", handle: "citizen" },
    roleIds: new Set(),
    discordUserId: null,
    discordTwoFactorEnabled: true,
    permissionSets: permissionStrings.map(
      transformPermissionStringToPermissionSet,
    ),
    adminMode,
  });

const admin = createTestActor([], true);
/** Without access to the Remote Control Program, a career flow or a template */
const viewer = createTestActor([
  "login;manage",
  "event;read",
  "task;read",
  "citizen;read",
]);

const openDecisions = (
  count: number,
  groups: OpenDecisionGroup[] = [],
): OpenDecisions => ({ count, list: () => Promise.resolve(groups) });

/** The career flows and the event templates have their access in tables */
const mockDataAccess = (hasAccess: boolean) => {
  vi.mocked(hasAnyReadableFlow).mockResolvedValue(hasAccess);
  vi.mocked(getMyReadableFlows).mockResolvedValue(
    hasAccess ? [{ name: "Security", slug: "security" } as never] : [],
  );
  vi.mocked(hasEventTemplatesAccess).mockResolvedValue(hasAccess);
};

beforeEach(() => {
  vi.mocked(getOpenDecisions).mockResolvedValue(openDecisions(2));
});

const tabsOf = async (appId: AppId, actor: Actor) =>
  (await resolveNavigationTabs(INTEGRATED_APPS[appId], actor)).map(
    (tab) => tab.title,
  );

const commandMenuEntryOf = async (appId: AppId, actor: Actor) =>
  new Map(
    (await resolveCommandMenuEntries(actor)).map((entry) => [
      entry.slug,
      entry,
    ]),
  ).get(appId);

describe("the rules of the manifest", () => {
  test("a viewer misses the gated apps in Ctrl+K", async () => {
    mockDataAccess(false);

    const slugs = (await resolveCommandMenuEntries(viewer)).map(
      (entry) => entry.slug,
    );

    expect(slugs).toEqual(
      expect.arrayContaining([AppId.Events, AppId.Spynet, AppId.Tasks]),
    );
    for (const appId of [
      AppId.AuecWallet,
      AppId.Career,
      AppId.Fleet,
      AppId.Iam,
      AppId.PenaltyPoints,
      AppId.SystemLog,
    ])
      expect(slugs, appId).not.toContain(appId);
  });

  test("an app without access has no tabs, and the viewer misses the gated tabs", async () => {
    mockDataAccess(false);

    expect(await tabsOf(AppId.Events, viewer)).toEqual(["Alle Events"]);
    expect(await tabsOf(AppId.Spynet, viewer)).toEqual([
      "Suche",
      "Geburtstage",
    ]);
    expect(await tabsOf(AppId.Wiki, viewer)).toEqual([
      "Startseite",
      "Papierkorb",
    ]);

    for (const appId of [
      AppId.AiAgents,
      AppId.Career,
      AppId.Fleet,
      AppId.Iam,
      AppId.PenaltyPoints,
    ])
      expect(await tabsOf(appId, viewer), appId).toEqual([]);
  });

  test("the loaded tabs of the career flows and the count of the wiki reports", async () => {
    mockDataAccess(true);

    expect(await tabsOf(AppId.Career, admin)).toEqual([
      "Security",
      "Einstellungen",
    ]);
    expect(await tabsOf(AppId.Wiki, admin)).toEqual([
      "Startseite",
      "Papierkorb",
      "Meldungen (2)",
      "Einstellungen",
    ]);
  });

  test("a create form follows its own rule", async () => {
    mockDataAccess(false);

    const entries = await resolveCreateEntries(viewer);

    expect(entries.forms.map((form) => form.label)).toEqual(["Wiki-Seite"]);
    expect(entries.links).toEqual([
      { label: "SILO-Anfrage", href: "/app/external/silo-request/" },
    ]);
  });

  test("the sub-entries of Spynet in Ctrl+K follow their rules, and without one the entry opens the app", async () => {
    const subEntriesOf = async (actor: Actor) =>
      (await commandMenuEntryOf(AppId.Spynet, actor))?.subEntries?.map(
        (subEntry) => subEntry.label,
      ) ?? null;

    expect(await subEntriesOf(viewer)).toEqual([
      "Mein Profil",
      "Profil suchen",
    ]);
    expect(await subEntriesOf(createTestActor(["organization;read"]))).toEqual([
      "Profil suchen",
    ]);

    const activityEntry = await commandMenuEntryOf(
      AppId.Spynet,
      createTestActor(["spynetActivity;read"]),
    );
    expect(activityEntry).toMatchObject({
      href: "/app/spynet",
      subEntries: null,
    });
  });
});

/**
 * The rule of an app opens each page that a viewer could open before the
 * manifest: each permission string of the app or of one of its tabs is
 * sufficient alone
 */
describe("no lockout", () => {
  const permissionStringCases = Object.values(INTEGRATED_APPS).flatMap(
    (app) => {
      if (app.access.check) return [];

      const permissionStrings = new Set([
        ...(app.access.permissionStrings ?? []),
        ...app.navigation.flatMap((entry) =>
          "load" in entry ? [] : (entry.access?.permissionStrings ?? []),
        ),
      ]);

      return [...permissionStrings].map(
        (permissionString) => [app.id, permissionString] as const,
      );
    },
  );

  test.each(permissionStringCases)(
    "%s opens with only %s",
    async (appId, permissionString) => {
      expect(
        await isAllowedByRule(
          INTEGRATED_APPS[appId].access,
          createTestActor([permissionString]),
        ),
      ).toBe(true);
    },
  );

  test("Karriere opens with a readable flow or with career;manage", async () => {
    const { access } = INTEGRATED_APPS[AppId.Career];

    mockDataAccess(true);
    expect(await isAllowedByRule(access, createTestActor([]))).toBe(true);

    mockDataAccess(false);
    expect(
      await isAllowedByRule(access, createTestActor(["career;manage"])),
    ).toBe(true);
    expect(await isAllowedByRule(access, createTestActor([]))).toBe(false);
  });

  test("the aUEC Wallet and the Log Analyzer open with the Remote Control Program", async () => {
    const remoteControlProgramUse = "remoteControlProgram;use";

    expect(
      await isAllowedByRule(
        INTEGRATED_APPS[AppId.AuecWallet].access,
        createTestActor([remoteControlProgramUse]),
      ),
    ).toBe(true);
    expect(
      await isAllowedByRule(
        INTEGRATED_APPS[AppId.LogAnalyzer].access,
        createTestActor(["logAnalyzer;read", remoteControlProgramUse]),
      ),
    ).toBe(true);
    expect(
      await isAllowedByRule(
        INTEGRATED_APPS[AppId.LogAnalyzer].access,
        createTestActor(["logAnalyzer;read"]),
      ),
    ).toBe(false);
  });

  test("the pages of the event templates have the rule of the templates instead of event;read", async () => {
    mockDataAccess(true);
    const events = INTEGRATED_APPS[AppId.Events];
    const templateEditor = createTestActor(["event;create"]);

    for (const requestPath of [
      "/app/events/templates",
      "/app/events/templates/[templateId]/lineup",
    ])
      expect(
        await isAllowedByRule(
          getPageAccessRule(events, requestPath),
          templateEditor,
        ),
        requestPath,
      ).toBe(true);

    expect(
      await isAllowedByRule(
        getPageAccessRule(events, "/app/events/[id]"),
        templateEditor,
      ),
    ).toBe(false);
  });
});

describe("the badge sources", () => {
  const group = (
    subjectName: string,
    count: number,
    oldestAt: string,
  ): OpenDecisionGroup => ({
    subjectId: subjectName.toLowerCase(),
    subjectName,
    count,
    oldestAt: new Date(oldestAt),
  });

  const loadFrom =
    (decisions: Partial<Record<OpenDecisionKind, OpenDecisions>>) =>
    (kind: OpenDecisionKind) =>
      Promise.resolve(decisions[kind] ?? NO_OPEN_DECISIONS);

  test("the new items and the open decisions add up to the dot of an app", async () => {
    const newItemCounts = {
      [ReadMarkerSubject.Task]: 0,
      [ReadMarkerSubject.Event]: 2,
      [ReadMarkerSubject.ChangelogEntry]: 0,
    };

    expect(
      await resolveAppDotBadgeCounts(
        newItemCounts,
        loadFrom({
          [OpenDecisionKind.EventApplication]: openDecisions(3),
          [OpenDecisionKind.LineupPositionApplication]: openDecisions(1),
          [OpenDecisionKind.WikiReport]: openDecisions(4),
        }),
      ),
    ).toEqual({
      [AppId.Events]: 6,
      [AppId.Wiki]: 4,
    });
  });

  test("the dashboard lists the open decisions of all apps, the oldest first", async () => {
    const entries = await resolveOpenDecisionEntries(
      loadFrom({
        [OpenDecisionKind.EventApplication]: openDecisions(3, [
          group("Mining", 1, "2026-12-10T18:00:00Z"),
          group("Patrouille", 2, "2026-12-08T18:00:00Z"),
        ]),
        [OpenDecisionKind.WikiReport]: openDecisions(3, [
          group("Regeln", 3, "2026-12-09T18:00:00Z"),
        ]),
      }),
    );

    expect(entries).toEqual([
      {
        key: "event_application:patrouille",
        appName: "Events",
        subjectName: "Patrouille",
        description: "2 offene Teilnahmeanfragen",
        href: "/app/events/patrouille/participants",
      },
      {
        key: "wiki_report:regeln",
        appName: "Wiki",
        subjectName: "Regeln",
        description: "3 offene Meldungen",
        href: "/app/wiki/reports",
      },
      {
        key: "event_application:mining",
        appName: "Events",
        subjectName: "Mining",
        description: "1 offene Teilnahmeanfrage",
        href: "/app/events/mining/participants",
      },
    ]);
  });
});
