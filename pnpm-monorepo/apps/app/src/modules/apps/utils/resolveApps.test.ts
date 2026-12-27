import {
  createActor,
  type Actor,
  type PublishedExternalApp,
} from "@sam-monorepo/application";
import { UserRole } from "@sam-monorepo/database/browser";
import {
  AppId,
  ExternalAppIcon,
  ReadMarkerSubject,
  toIntegratedAppKey,
  transformPermissionStringToPermissionSet,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { INTEGRATED_APPS } from "./INTEGRATED_APPS";
import {
  getPageAccessRule,
  isAllowedByRule,
  resolveAppDotBadgeCounts,
  resolveAppLinks,
  resolveCommandMenuEntries,
  resolveCreateEntries,
  resolveNavigationTabs,
} from "./resolveApps";
import { AppKind } from "./types";

vi.mock("@/modules/career/queries/getMyReadableFlows", () => ({
  getMyReadableFlows: vi.fn(),
  hasAnyReadableFlow: vi.fn(),
}));

vi.mock("@/modules/event-templates/queries/hasEventTemplatesAccess", () => ({
  hasEventTemplatesAccess: vi.fn(),
}));

vi.mock("@/modules/wiki/queries/getOpenWikiPageReportCount", () => ({
  getOpenWikiPageReportCount: vi.fn(),
}));

const { getMyReadableFlows, hasAnyReadableFlow } =
  await import("@/modules/career/queries/getMyReadableFlows");
const { hasEventTemplatesAccess } =
  await import("@/modules/event-templates/queries/hasEventTemplatesAccess");
const { getOpenWikiPageReportCount } =
  await import("@/modules/wiki/queries/getOpenWikiPageReportCount");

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

const EXTERNAL_APPS: readonly PublishedExternalApp[] = [
  {
    id: "silo",
    name: "SILO-Anfrage",
    tags: [],
    isFeatured: true,
    canOpen: true,
    slug: "silo-request",
    description: null,
    icon: ExternalAppIcon.Form,
    image: null,
    createMenuPages: [
      { slug: "", title: "SILO-Anfrage" },
      { slug: "prices", title: "Neue Preisliste" },
    ],
  },
  {
    id: "restricted",
    name: "Aktenschrank",
    tags: [],
    isFeatured: false,
    canOpen: false,
  },
];

/** The career flows and the event templates have their access in tables */
const mockDataAccess = (hasAccess: boolean) => {
  vi.mocked(hasAnyReadableFlow).mockResolvedValue(hasAccess);
  vi.mocked(getMyReadableFlows).mockResolvedValue(
    hasAccess ? [{ name: "Security", slug: "security" } as never] : [],
  );
  vi.mocked(hasEventTemplatesAccess).mockResolvedValue(hasAccess);
};

beforeEach(() => {
  vi.mocked(getOpenWikiPageReportCount).mockResolvedValue(2);
});

const tabsOf = async (appId: AppId, actor: Actor) =>
  (await resolveNavigationTabs(INTEGRATED_APPS[appId], actor)).map(
    (tab) => tab.title,
  );

const commandMenuEntryOf = async (appId: AppId, actor: Actor) =>
  new Map(
    (await resolveCommandMenuEntries(actor, [])).map((entry) => [
      entry.slug,
      entry,
    ]),
  ).get(appId);

describe("resolveAppLinks", () => {
  test("a restricted app keeps its place in the order by name, but not its name", async () => {
    mockDataAccess(false);

    const links = await resolveAppLinks(viewer, EXTERNAL_APPS);
    const accountIndex = links.findIndex(
      (link) => link.kind !== AppKind.Redacted && link.slug === AppId.Account,
    );

    expect(links[accountIndex + 1]).toEqual({
      kind: AppKind.Redacted,
      id: "restricted",
      tags: [],
      featured: false,
    });
    expect(JSON.stringify(links)).not.toContain("Aktenschrank");
  });
});

describe("the rules of the manifest", () => {
  test("a viewer misses the gated apps in Ctrl+K", async () => {
    mockDataAccess(false);

    const slugs = (await resolveCommandMenuEntries(viewer, EXTERNAL_APPS)).map(
      (entry) => entry.slug,
    );

    expect(slugs).toEqual(
      expect.arrayContaining([AppId.Events, AppId.Spynet, AppId.Tasks]),
    );
    expect(slugs.filter((slug) => slug.startsWith("external-"))).toEqual([
      "external-silo-request",
    ]);
    for (const appId of [
      AppId.AuecWallet,
      AppId.Career,
      AppId.Fleet,
      AppId.GameMfd,
      AppId.GameTelemetryInspector,
      AppId.Iam,
      AppId.PenaltyPoints,
      AppId.SystemLog,
    ])
      expect(slugs, appId).not.toContain(appId);
  });

  test("an app without access has no tabs, and the viewer misses the gated tabs", async () => {
    mockDataAccess(false);

    expect(await tabsOf(AppId.Events, viewer)).toEqual(["Alle Events"]);
    expect(await tabsOf(AppId.Spynet, viewer)).toEqual(["Geburtstage"]);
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

    const entries = await resolveCreateEntries(viewer, EXTERNAL_APPS);

    expect(entries.forms.map((form) => form.label)).toEqual(["Wiki-Seite"]);
    expect(entries.links).toEqual([
      { label: "SILO-Anfrage", href: "/app/external/silo-request" },
      { label: "Neue Preisliste", href: "/app/external/silo-request/prices" },
    ]);
  });

  test("the sub-entries of Spynet in Ctrl+K follow their rules, and without one the entry opens the app", async () => {
    const subEntriesOf = async (actor: Actor) =>
      (await commandMenuEntryOf(AppId.Spynet, actor))?.subEntries?.map(
        (subEntry) => subEntry.label,
      ) ?? null;

    expect(await subEntriesOf(viewer)).toEqual([
      "Mein Profil",
      "Spynet durchsuchen",
    ]);
    expect(
      await subEntriesOf(
        createTestActor(["spynetActivity;read", "organization;read"]),
      ),
    ).toEqual(["Spynet durchsuchen"]);

    const activityEntry = await commandMenuEntryOf(
      AppId.Spynet,
      createTestActor(["spynetActivity;read"]),
    );
    expect(activityEntry).toMatchObject({
      href: "/app/spynet",
      subEntries: null,
      tabs: [{ label: "Aktivität", target: { href: "/app/spynet/activity" } }],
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

  test("the aUEC Wallet, the Game MFD, the Game Telemetry Inspector and the Log Analyzer open with the Remote Control Program", async () => {
    const remoteControlProgramUse = "remoteControlProgram;use";

    for (const appId of [
      AppId.AuecWallet,
      AppId.GameMfd,
      AppId.GameTelemetryInspector,
    ]) {
      const { access } = INTEGRATED_APPS[appId];
      expect(
        await isAllowedByRule(
          access,
          createTestActor([remoteControlProgramUse]),
        ),
        appId,
      ).toBe(true);
      expect(await isAllowedByRule(access, createTestActor([])), appId).toBe(
        false,
      );
    }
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

  test("an organization opens with only organization;read, although the Spynet has no tab for it", async () => {
    const spynet = INTEGRATED_APPS[AppId.Spynet];
    const organizationReader = createTestActor(["organization;read"]);

    expect(
      await isAllowedByRule(
        getPageAccessRule(spynet, "/app/spynet/organization/[id]"),
        organizationReader,
      ),
    ).toBe(true);
    expect(await isAllowedByRule(spynet.access, organizationReader)).toBe(
      false,
    );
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

  test("the pages of one event template check only the template, not the rule of the templates", async () => {
    // For example the owner of only deleted templates without `event;create`
    mockDataAccess(false);
    const events = INTEGRATED_APPS[AppId.Events];
    const ownerOfDeletedTemplate = createTestActor([]);

    for (const requestPath of [
      "/app/events/templates/[templateId]",
      "/app/events/templates/[templateId]/sharing",
      "/app/events/templates/[templateId]/briefing/[pageId]/[[...slug]]",
    ])
      expect(
        await isAllowedByRule(
          getPageAccessRule(events, requestPath),
          ownerOfDeletedTemplate,
        ),
        requestPath,
      ).toBe(true);

    expect(
      await isAllowedByRule(
        getPageAccessRule(events, "/app/events/templates"),
        ownerOfDeletedTemplate,
      ),
    ).toBe(false);
  });
});

describe("the badge sources", () => {
  test("only the apps with new items have a dot", () => {
    expect(
      resolveAppDotBadgeCounts({
        [ReadMarkerSubject.Task]: 0,
        [ReadMarkerSubject.Event]: 2,
        [ReadMarkerSubject.ChangelogEntry]: 1,
      }),
    ).toEqual({
      [toIntegratedAppKey(AppId.Events)]: 2,
      [toIntegratedAppKey(AppId.Changelog)]: 1,
    });
  });
});
