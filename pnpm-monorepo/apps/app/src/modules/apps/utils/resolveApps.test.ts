import { cornerstoneImageBrowserItemTypes } from "@/modules/cornerstone-image-browser/utils/config";
import type * as ApplicationModule from "@sam-monorepo/application";
import {
  createActor,
  OpenDecisionKind,
  type Actor,
  type ApplicationContext,
  type OpenDecisionGroup,
} from "@sam-monorepo/application";
import { UserRole } from "@sam-monorepo/database/browser";
import {
  AppId,
  ReadMarkerSubject,
  transformPermissionStringToPermissionSet,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  findIntegratedApp,
  resolveAppDotBadgeCounts,
  resolveCommandMenuEntries,
  resolveCreateEntries,
  resolveNavigationTabs,
  resolveOpenDecisionEntries,
} from "./resolveApps";

vi.mock("@/modules/application", () => ({ getApplicationContext: vi.fn() }));

vi.mock("@/modules/career/queries/getMyReadableFlows", () => ({
  getMyReadableFlows: vi.fn(),
  hasAnyReadableFlow: vi.fn(),
}));

vi.mock("@/modules/event-templates/queries/hasEventTemplatesAccess", () => ({
  hasEventTemplatesAccess: vi.fn(),
}));

vi.mock("@sam-monorepo/application", async (importOriginal) => ({
  ...(await importOriginal<typeof ApplicationModule>()),
  countOpenWikiReports: vi.fn(),
  countNewItemsBySubject: vi.fn(),
  countOpenDecisions: vi.fn(),
  listOpenDecisions: vi.fn(),
}));

const { getMyReadableFlows, hasAnyReadableFlow } =
  await import("@/modules/career/queries/getMyReadableFlows");
const { hasEventTemplatesAccess } =
  await import("@/modules/event-templates/queries/hasEventTemplatesAccess");
const {
  countOpenWikiReports,
  countNewItemsBySubject,
  countOpenDecisions,
  listOpenDecisions,
} = await import("@sam-monorepo/application");

const createTestActor = (
  permissionStrings: readonly string[],
  adminMode: boolean,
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
const viewer = createTestActor(
  ["login;manage", "event;read", "task;read", "citizen;read"],
  false,
);

beforeEach(() => {
  vi.mocked(countOpenWikiReports).mockResolvedValue(2);
});

/** The career flows and the event templates have their access in tables */
const mockDataAccess = (hasAccess: boolean) => {
  vi.mocked(hasAnyReadableFlow).mockResolvedValue(hasAccess);
  vi.mocked(getMyReadableFlows).mockResolvedValue(
    hasAccess ? [{ name: "Security", slug: "security" } as never] : [],
  );
  vi.mocked(hasEventTemplatesAccess).mockResolvedValue(hasAccess);
};

/**
 * The entries of the apps in Ctrl+K before the manifest (`CmdK/List.tsx`),
 * with the label, the link and the labels of the sub-entries. The entry of
 * the Dashboard linked to `/app`, which redirects to `/app/dashboard`.
 */
const commandMenuOf = async (actor: Actor) =>
  (await resolveCommandMenuEntries(actor))
    .map((entry) => ({
      label: entry.label,
      href: entry.href,
      subEntries: entry.subEntries?.map((subEntry) => subEntry.label) ?? null,
    }))
    .toSorted((first, second) => first.label.localeCompare(second.label, "de"));

describe("the manifest gives the entries of the shell from before it", () => {
  test("Ctrl+K for an admin", async () => {
    mockDataAccess(true);

    const entries = await commandMenuOf(admin);

    expect(entries.map((entry) => entry.label)).toEqual([
      "Account",
      "aUEC Wallet",
      "Avatar Creator",
      "Benachrichtigungen",
      "Changelog",
      "Cornerstone Image Browser",
      "Dashboard",
      "Dogfight Trainer",
      "Dokumente",
      "Events",
      "Flotte",
      "IAM",
      "Kalender",
      "Karriere",
      "KI-Agenten",
      "Log Analyzer",
      "Projekte",
      "Scrapper's Codex",
      "SILC",
      "SILO-Anfrage",
      "SINcome",
      "Spynet",
      "Statistiken",
      "Strafpunkte",
      "System Log",
      "Tasks",
      "Timezones",
      "Uploads",
      "Wiki",
    ]);
    expect(entries.find((entry) => entry.label === "IAM")?.subEntries).toEqual([
      "Benutzer",
      "Berechtigungsmatrix",
      "Vererbungsmatrix",
      "Rollen",
      "Tags",
    ]);
    expect(
      entries.find((entry) => entry.label === "Spynet")?.subEntries,
    ).toEqual(["Mein Profil", "Profil suchen"]);
    expect(
      entries.find((entry) => entry.label === "Cornerstone Image Browser")
        ?.subEntries,
    ).toHaveLength(cornerstoneImageBrowserItemTypes.length);
    expect(entries.find((entry) => entry.label === "SILO-Anfrage")?.href).toBe(
      "/app/external/silo-request",
    );
  });

  test("Ctrl+K for a viewer with few permissions", async () => {
    mockDataAccess(false);

    const entries = await commandMenuOf(viewer);

    expect(entries.map((entry) => entry.label)).toEqual([
      "Account",
      "Avatar Creator",
      "Changelog",
      "Cornerstone Image Browser",
      "Dashboard",
      "Dogfight Trainer",
      "Dokumente",
      "Events",
      "Kalender",
      "Projekte",
      "Scrapper's Codex",
      "SILO-Anfrage",
      "Spynet",
      "Tasks",
      "Timezones",
      "Uploads",
      "Wiki",
    ]);
    expect(
      entries.find((entry) => entry.label === "Spynet")?.subEntries,
    ).toEqual(["Mein Profil", "Profil suchen"]);
  });

  /**
   * The navigation files before the manifest (`getNavigationItems.ts` of each
   * app, and the layouts of the wiki and the Dogfight Trainer)
   */
  const tabsOf = async (appId: AppId, actor: Actor) =>
    (await resolveNavigationTabs(findIntegratedApp(appId), actor)).map(
      (tab) => tab.title,
    );

  test("the tabs for an admin", async () => {
    mockDataAccess(true);

    expect(await tabsOf(AppId.Account, admin)).toEqual([
      "Profil",
      "Darstellung",
      "Benachrichtigungen",
      "Sitzungen",
      "Analytics",
    ]);
    expect(await tabsOf(AppId.Career, admin)).toEqual([
      "Security",
      "Einstellungen",
    ]);
    expect(await tabsOf(AppId.CornerstoneImageBrowser, admin)).toEqual([
      "Alle Kategorien",
    ]);
    expect(await tabsOf(AppId.Documents, admin)).toEqual(["Alle Dokumente"]);
    expect(await tabsOf(AppId.DogfightTrainer, admin)).toEqual([
      "In einem neuen Tab öffnen",
    ]);
    expect(await tabsOf(AppId.Events, admin)).toEqual([
      "Alle Events",
      "Vorlagen",
    ]);
    expect(await tabsOf(AppId.Fleet, admin)).toEqual([
      "Organisation",
      "Meine Schiffe",
      "Änderungen",
      "Einstellungen",
    ]);
    expect(await tabsOf(AppId.Iam, admin)).toEqual([
      "Rollen",
      "Tags",
      "Berechtigungsmatrix",
      "Vererbungsmatrix",
      "Einstellungen",
      "Benutzer",
    ]);
    expect(await tabsOf(AppId.AiAgents, admin)).toEqual([
      "Übersicht",
      "Plugin für Claude",
      "Manuell",
      "Verbundene Clients",
    ]);
    expect(await tabsOf(AppId.PenaltyPoints, admin)).toEqual([
      "Alle Strafpunkte",
    ]);
    expect(await tabsOf(AppId.ProfitDistribution, admin)).toEqual([
      "Alle Zeiträume",
    ]);
    expect(await tabsOf(AppId.Silc, admin)).toEqual([
      "Dashboard",
      "Transaktionen",
      "Einstellungen",
    ]);
    expect(await tabsOf(AppId.Spynet, admin)).toEqual([
      "Suche",
      "Aktivität",
      "Citizen",
      "Geburtstage",
      "Notizen",
      "Sonstige",
      "Einstellungen",
    ]);
    expect(await tabsOf(AppId.Tasks, admin)).toEqual(["Alle Tasks"]);
    expect(await tabsOf(AppId.Wiki, admin)).toEqual([
      "Startseite",
      "Papierkorb",
      "Meldungen (2)",
      "Einstellungen",
    ]);
  });

  /**
   * Before the manifest, the static tabs of an app also showed without
   * access to the app (for example "Alle Strafpunkte"), above the 403 page of
   * the app. Now an app without access has no tabs.
   */
  test("the tabs for a viewer with few permissions", async () => {
    mockDataAccess(false);

    expect(await tabsOf(AppId.Account, viewer)).toEqual([
      "Profil",
      "Darstellung",
      "Benachrichtigungen",
      "Sitzungen",
    ]);
    expect(await tabsOf(AppId.Events, viewer)).toEqual(["Alle Events"]);
    expect(await tabsOf(AppId.Spynet, viewer)).toEqual([
      "Suche",
      "Geburtstage",
    ]);
    expect(await tabsOf(AppId.Tasks, viewer)).toEqual(["Alle Tasks"]);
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
      AppId.ProfitDistribution,
      AppId.Silc,
    ])
      expect(await tabsOf(appId, viewer), appId).toEqual([]);
  });

  /** `useCreateItems.ts` before the manifest */
  test("the create menu for an admin and for a viewer", async () => {
    mockDataAccess(true);
    const adminEntries = await resolveCreateEntries(admin);

    expect(adminEntries.forms.map((form) => form.label).toSorted()).toEqual(
      [
        "Benachrichtigung",
        "Citizen",
        "Event",
        "Event-Vorlage",
        "Karrierebaum",
        "Organisation",
        "Rolle",
        "SILC-Transaktion",
        "SINcome-Zeitraum",
        "Schiff",
        "Strafpunkte",
        "Task",
        "Wiki-Seite",
      ].toSorted(),
    );
    expect(adminEntries.links).toEqual([
      { label: "SILO-Anfrage", href: "/app/external/silo-request/" },
    ]);

    mockDataAccess(false);
    const viewerEntries = await resolveCreateEntries(viewer);

    expect(viewerEntries.forms.map((form) => form.label)).toEqual([
      "Wiki-Seite",
    ]);
    expect(viewerEntries.links).toEqual(adminEntries.links);
  });
});

describe("the badge sources", () => {
  const context = {} as ApplicationContext;

  const group = (
    kind: OpenDecisionKind,
    subjectName: string,
    count: number,
    oldestAt: string,
  ): OpenDecisionGroup => ({
    kind,
    subjectId: subjectName.toLowerCase(),
    subjectName,
    count,
    oldestAt: new Date(oldestAt),
  });

  test("the new items and the open decisions add up to the dot of an app", async () => {
    vi.mocked(countNewItemsBySubject).mockResolvedValue({
      [ReadMarkerSubject.Task]: 0,
      [ReadMarkerSubject.Event]: 2,
      [ReadMarkerSubject.ChangelogEntry]: 0,
    });
    const openDecisionCounts: Record<OpenDecisionKind, number> = {
      [OpenDecisionKind.EventApplication]: 3,
      [OpenDecisionKind.LineupPositionApplication]: 1,
      [OpenDecisionKind.SpynetIdentityReport]: 0,
      [OpenDecisionKind.SpynetOrganizationMembership]: 0,
      [OpenDecisionKind.WikiReport]: 4,
      [OpenDecisionKind.ProfitDistributionPayout]: 0,
    };
    vi.mocked(countOpenDecisions).mockImplementation((_context, _actor, kind) =>
      Promise.resolve(openDecisionCounts[kind]),
    );

    expect(await resolveAppDotBadgeCounts(context, viewer)).toEqual({
      [AppId.Events]: 6,
      [AppId.Wiki]: 4,
    });
  });

  test("the dashboard lists the open decisions of all apps, the oldest first", async () => {
    const openDecisionGroups: Partial<
      Record<OpenDecisionKind, OpenDecisionGroup[]>
    > = {
      [OpenDecisionKind.EventApplication]: [
        group(
          OpenDecisionKind.EventApplication,
          "Mining",
          1,
          "2026-12-10T18:00:00Z",
        ),
        group(
          OpenDecisionKind.EventApplication,
          "Patrouille",
          2,
          "2026-12-08T18:00:00Z",
        ),
      ],
      [OpenDecisionKind.WikiReport]: [
        group(OpenDecisionKind.WikiReport, "Regeln", 3, "2026-12-09T18:00:00Z"),
      ],
    };
    vi.mocked(listOpenDecisions).mockImplementation((_context, _actor, kind) =>
      Promise.resolve(openDecisionGroups[kind] ?? []),
    );

    expect(await resolveOpenDecisionEntries(context, viewer)).toEqual([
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
