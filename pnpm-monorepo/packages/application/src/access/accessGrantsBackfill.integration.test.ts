import { prisma } from "@sam-monorepo/database";
import {
  AccessGrantGranteeKind,
  EventSource,
  EventTemplateAccessType,
  EventVisibility,
  FlowRoleAccessType,
  TaskRewardType,
  TaskVisibility,
  WikiPageAccessType,
  WikiPageEditability,
  WikiPageEventScope,
  WikiPageNamespace,
  WikiPageUploadability,
  WikiPageVisibility,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  getAccessGranteeKey,
  getAccessManagers,
  getMigratedEventOwnerId,
  mapEventManagersToGrants,
  mapEventTemplateRoleAccessToGrants,
  mapEventVisibilityToGrants,
  mapEventWikiScopesToFields,
  mapFlowRoleAccessToGrants,
  mapWikiPageAccessToFields,
  type AccessGrant,
  type WikiPageAccessFields,
} from "@sam-monorepo/domain";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";
import { createTestActor } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { resolveFlowPermissionsOfActor } from "../career/flowContext.js";
import {
  ACCESS_GRANT_SELECT,
  getAccessOwnerId,
  toAccessGrants,
} from "./accessGrantRows.js";

/**
 * The migrations of the test database ran on an empty database, thus the
 * test inserts the access shapes of the previous release and runs the
 * backfill again, two times: the second run must change nothing. Then it
 * compares the owner grants and the grants with the mapping of the old rows
 * by the domain (`storedAccessMapping.ts`): the SQL must give the same
 * grants. The migration career_flow_access_grants runs again as a whole:
 * its schema statements change nothing on the second run.
 */

const MONOREPO_ROOT = fileURLToPath(new URL("../../../..", import.meta.url));

const BACKFILL_MIGRATION_PATHS = [
  "20261212180100_access_grants_backfill",
  "20261212180200_career_flow_access_grants",
].map((migration) =>
  fileURLToPath(
    new URL(
      `../../../database/prisma/migrations/${migration}/migration.sql`,
      import.meta.url,
    ),
  ),
);

const DISCORD_CREATOR_ID = "discord-creator";

/** The Discord user who created an event on Discord and has no citizen */
const UNKNOWN_DISCORD_CREATOR_ID = "unknown-discord-creator";

const runBackfill = async () => {
  for (const migrationPath of BACKFILL_MIGRATION_PATHS) {
    const child = spawn(
      "pnpm",
      [
        "--filter",
        "@sam-monorepo/database",
        "exec",
        "prisma",
        "db",
        "execute",
        "--file",
        migrationPath,
      ],
      { cwd: MONOREPO_ROOT, env: process.env, stdio: "inherit" },
    );

    const [code] = await once(child, "exit");
    if (code !== 0)
      throw new Error(`prisma db execute exited with code ${code}`);
  }
};

/** The order of the grants of an item has no meaning */
const sortGrants = (grants: readonly AccessGrant[]) =>
  grants.toSorted((first, second) =>
    getAccessGranteeKey(first.grantee).localeCompare(
      getAccessGranteeKey(second.grantee),
    ),
  );

const sortFields = (fields: WikiPageAccessFields) => ({
  ...fields,
  grants: sortGrants(fields.grants),
});

const getSubsets = <Item>(items: readonly Item[]): Item[][] =>
  items.reduce<Item[][]>(
    (subsets, item) => [
      ...subsets,
      ...subsets.map((subset) => [...subset, item]),
    ],
    [[]],
  );

/** Everything that the backfill writes, without the generated ids */
const readBackfillResult = async () => ({
  grants: await prisma.accessGrant.findMany({
    select: {
      ...ACCESS_GRANT_SELECT,
      eventTemplateId: true,
      wikiPageId: true,
      eventId: true,
      taskId: true,
      flowId: true,
    },
    orderBy: [
      { eventTemplateId: "asc" },
      { wikiPageId: "asc" },
      { eventId: "asc" },
      { taskId: "asc" },
      { flowId: "asc" },
      { granteeKind: "asc" },
      { granteeCitizenId: "asc" },
      { granteeRoleId: "asc" },
      { granteePositionId: "asc" },
      { level: "asc" },
    ],
  }),
  briefingSettings: await prisma.wikiPage.findMany({
    where: { namespace: WikiPageNamespace.EVENT },
    select: { id: true, visibility: true, editability: true },
    orderBy: { id: "asc" },
  }),
});

interface Fixtures {
  readonly ownerId: string;
  readonly creatorId: string;
  readonly managerId: string;
  readonly discordCreatorId: string;
  readonly roleId: string;
  readonly otherRoleId: string;
  readonly eventId: string;
  readonly squadPositionId: string;
  readonly wingPositionId: string;
  readonly fleetPositionId: string;
}

const createCitizen = (handle: string, discordId: string | null = null) =>
  prisma.citizen.create({ data: { handle, discordId } });

const createTemplates = async ({ ownerId, roleId, otherRoleId }: Fixtures) => {
  const roleAccessSets = [
    [],
    [{ roleId, type: EventTemplateAccessType.READ }],
    [{ roleId, type: EventTemplateAccessType.EDIT }],
    [
      { roleId, type: EventTemplateAccessType.READ },
      { roleId: otherRoleId, type: EventTemplateAccessType.EDIT },
    ],
  ];

  for (const [index, roleAccess] of roleAccessSets.entries())
    for (const deletedAt of [null, new Date()])
      await prisma.eventTemplate.create({
        data: {
          name: `Vorlage ${index}`,
          ownedById: ownerId,
          deletedAt,
          roleAccess: { create: roleAccess },
        },
      });

  /** NULL after the hard delete of the owner */
  await prisma.eventTemplate.create({
    data: { name: "Vorlage ohne Besitzer", ownedById: null },
  });
};

const WIKI_ROOT_SETTINGS = Object.values(WikiPageVisibility).flatMap(
  (visibility) =>
    Object.values(WikiPageEditability).flatMap((editability) =>
      getSubsets(Object.values(WikiPageAccessType)).map((types) => ({
        visibility,
        editability,
        types,
      })),
    ),
);

/** PUBLIC only on a top-level page (CHECK `WikiPage_public_top_level_check`) */
const WIKI_CHILD_SETTINGS = WIKI_ROOT_SETTINGS.filter(
  ({ visibility }) => visibility !== WikiPageVisibility.PUBLIC,
);

/** Each combination as a top-level page and as a child page */
const createWikiPages = async ({ ownerId, roleId }: Fixtures) => {
  for (const [index, rootSettings] of WIKI_ROOT_SETTINGS.entries()) {
    const childSettings =
      WIKI_CHILD_SETTINGS[index % WIKI_CHILD_SETTINGS.length]!;
    const root = await prisma.wikiPage.create({
      data: {
        title: `Seite ${index}`,
        slug: `seite-${index}`,
        ownerId,
        visibility: rootSettings.visibility,
        editability: rootSettings.editability,
        imageUploadability: WikiPageUploadability.EDITORS,
        attachmentUploadability: WikiPageUploadability.RESTRICTED,
        roleAccess: {
          create: rootSettings.types.map((type) => ({ roleId, type })),
        },
      },
    });
    await prisma.wikiPage.create({
      data: {
        title: `Unterseite ${index}`,
        slug: `unterseite-${index}`,
        parentId: root.id,
        visibility: childSettings.visibility,
        editability: childSettings.editability,
        imageUploadability: WikiPageUploadability.INHERIT,
        attachmentUploadability: WikiPageUploadability.EDITORS,
        roleAccess: {
          create: childSettings.types.map((type) => ({ roleId, type })),
        },
      },
    });
  }
};

/**
 * The scopes of the briefing dialog, and a POSITION scope whose position the
 * test deletes before the backfill
 */
enum BriefingScopePosition {
  None = "none",
  Wing = "wing",
  Deleted = "deleted",
}

const BRIEFING_SCOPES = [
  { scope: WikiPageEventScope.INHERIT, position: BriefingScopePosition.None },
  { scope: WikiPageEventScope.MANAGERS, position: BriefingScopePosition.None },
  {
    scope: WikiPageEventScope.PARTICIPANTS,
    position: BriefingScopePosition.None,
  },
  { scope: WikiPageEventScope.POSITION, position: BriefingScopePosition.Wing },
  {
    scope: WikiPageEventScope.POSITION,
    position: BriefingScopePosition.Deleted,
  },
  { scope: WikiPageEventScope.ALL, position: BriefingScopePosition.None },
];

const BRIEFING_SETTINGS = BRIEFING_SCOPES.flatMap((read) =>
  BRIEFING_SCOPES.map((edit) => ({ read, edit })),
);

/**
 * Each combination of the scopes on a top-level page and on a child page. The
 * briefing of an event has one root page; the resolvers do not need it. A
 * template briefing uses the same columns.
 */
const createBriefings = async (fixtures: Fixtures) => {
  const deletedPosition = await prisma.eventPosition.create({
    data: { eventId: fixtures.eventId, name: "Gestrichen" },
  });
  const positionIdOf = (position: BriefingScopePosition) => {
    switch (position) {
      case BriefingScopePosition.None:
        return null;
      case BriefingScopePosition.Wing:
        return fixtures.wingPositionId;
      case BriefingScopePosition.Deleted:
        return deletedPosition.id;
      default:
        throw new Error(`Unknown scope position: ${position satisfies never}`);
    }
  };
  const scopeColumnsOf = (
    settings: (typeof BRIEFING_SETTINGS)[number],
  ): Prisma.WikiPageUncheckedCreateInput => ({
    title: "Briefing",
    slug: "briefing",
    namespace: WikiPageNamespace.EVENT,
    eventId: fixtures.eventId,
    eventReadScope: settings.read.scope,
    eventReadScopePositionId: positionIdOf(settings.read.position),
    eventEditScope: settings.edit.scope,
    eventEditScopePositionId: positionIdOf(settings.edit.position),
  });

  for (const [index, settings] of BRIEFING_SETTINGS.entries()) {
    const root = await prisma.wikiPage.create({
      data: {
        ...scopeColumnsOf(settings),
        /** The previous release wrote an owner on the root of a briefing */
        ownerId: fixtures.ownerId,
        imageUploadability: WikiPageUploadability.RESTRICTED,
        attachmentUploadability: WikiPageUploadability.EDITORS,
      },
    });
    await prisma.wikiPage.create({
      data: {
        ...scopeColumnsOf(
          BRIEFING_SETTINGS[(index * 7 + 3) % BRIEFING_SETTINGS.length]!,
        ),
        parentId: root.id,
        imageUploadability: WikiPageUploadability.EDITORS,
        attachmentUploadability: WikiPageUploadability.INHERIT,
      },
    });
  }

  await prisma.eventPosition.delete({ where: { id: deletedPosition.id } });

  const template = await prisma.eventTemplate.create({
    data: {
      name: "Vorlage mit Briefing",
      ownedById: fixtures.ownerId,
      positions: { create: { name: "Staffel" } },
    },
    select: { id: true, positions: { select: { id: true } } },
  });
  const templateRoot = await prisma.wikiPage.create({
    data: {
      title: "Briefing",
      slug: "briefing",
      namespace: WikiPageNamespace.EVENT,
      templateId: template.id,
      eventReadScope: WikiPageEventScope.POSITION,
      eventReadScopePositionId: template.positions[0]!.id,
      eventEditScope: WikiPageEventScope.POSITION,
      eventEditScopePositionId: template.positions[0]!.id,
    },
  });
  await prisma.wikiPage.create({
    data: {
      title: "Ablauf",
      slug: "ablauf",
      namespace: WikiPageNamespace.EVENT,
      templateId: template.id,
      parentId: templateRoot.id,
      eventReadScope: WikiPageEventScope.ALL,
      eventEditScope: WikiPageEventScope.PARTICIPANTS,
    },
  });
};

const createEvents = async ({
  creatorId,
  managerId,
  discordCreatorId,
  roleId,
  otherRoleId,
}: Fixtures) => {
  const appEvent = (
    name: string,
    data: Omit<
      Prisma.EventUncheckedCreateInput,
      "name" | "source" | "startTime"
    >,
  ) =>
    prisma.event.create({
      data: {
        ...data,
        name,
        source: EventSource.APP,
        startTime: new Date("2026-07-01T18:00:00.000Z"),
        createdById: creatorId,
      },
    });
  const discordEvent = (
    name: string,
    data: Omit<
      Prisma.EventUncheckedCreateInput,
      "name" | "source" | "startTime" | "discordId"
    >,
  ) =>
    prisma.event.create({
      data: {
        ...data,
        name,
        source: EventSource.DISCORD,
        discordId: `discord-event-${name}`,
        startTime: new Date("2026-07-01T18:00:00.000Z"),
      },
    });

  await appEvent("public", {
    visibility: EventVisibility.PUBLIC,
    managers: { connect: { id: managerId } },
  });
  await appEvent("public-with-role", {
    visibility: EventVisibility.PUBLIC,
    visibilityRoles: { create: { roleId: otherRoleId } },
  });
  await appEvent("restricted-with-role", {
    visibility: EventVisibility.RESTRICTED,
    visibilityRoles: { create: { roleId } },
    managers: { connect: { id: managerId } },
  });
  await appEvent("restricted-without-role", {
    visibility: EventVisibility.RESTRICTED,
  });
  /** The previous release let the creator be a manager too */
  await appEvent("creator-is-manager", {
    visibility: EventVisibility.PUBLIC,
    managers: { connect: [{ id: creatorId }, { id: managerId }] },
  });
  await appEvent("deleted", {
    visibility: EventVisibility.RESTRICTED,
    visibilityRoles: { create: { roleId } },
    deletedAt: new Date(),
  });
  await discordEvent("discord-without-creator", {
    visibility: EventVisibility.RESTRICTED,
    discordCreatorId: DISCORD_CREATOR_ID,
    createdById: null,
  });
  await discordEvent("discord-with-creator", {
    visibility: EventVisibility.PUBLIC,
    discordCreatorId: DISCORD_CREATOR_ID,
    createdById: discordCreatorId,
  });
  await discordEvent("discord-creator-is-manager", {
    visibility: EventVisibility.PUBLIC,
    discordCreatorId: DISCORD_CREATOR_ID,
    createdById: null,
    managers: { connect: { id: discordCreatorId } },
  });
  await discordEvent("discord-creator-without-citizen", {
    visibility: EventVisibility.PUBLIC,
    discordCreatorId: UNKNOWN_DISCORD_CREATOR_ID,
    createdById: null,
  });
};

const createTasks = async ({ creatorId }: Fixtures) => {
  for (const createdById of [creatorId, null])
    await prisma.task.create({
      data: {
        title: "Aufgabe",
        rewardType: TaskRewardType.TEXT,
        rewardTypeTextValue: "Dank",
        visibility: TaskVisibility.PUBLIC,
        createdById,
      },
    });
};

/** Each set of role rows, also on a deleted flow */
const createFlows = async ({ roleId, otherRoleId }: Fixtures) => {
  const roleAccessSets = [
    [],
    [{ roleId, type: FlowRoleAccessType.READ }],
    [{ roleId, type: FlowRoleAccessType.UPDATE }],
    [
      { roleId, type: FlowRoleAccessType.READ },
      { roleId: otherRoleId, type: FlowRoleAccessType.UPDATE },
    ],
  ];

  for (const [index, roleAccess] of roleAccessSets.entries())
    for (const deletedAt of [null, new Date()])
      await prisma.flow.create({
        data: {
          name: `Karrierebaum ${index}`,
          slug: `karrierebaum-${index}-${deletedAt ? "geloescht" : "aktiv"}`,
          deletedAt,
          roleAccess: { create: roleAccess },
        },
      });
};

const createFixtures = async (): Promise<Fixtures> => {
  const [owner, creator, manager, discordCreator] = await Promise.all([
    createCitizen("owner"),
    createCitizen("creator"),
    createCitizen("manager"),
    createCitizen("discord-creator", DISCORD_CREATOR_ID),
  ]);
  const [role, otherRole] = await Promise.all([
    prisma.role.create({ data: { name: "Mitglied" } }),
    prisma.role.create({ data: { name: "Offizier" } }),
  ]);
  const event = await prisma.event.create({
    data: {
      name: "Einsatz mit Briefing",
      source: EventSource.APP,
      startTime: new Date("2026-07-01T18:00:00.000Z"),
      createdById: creator.id,
      visibility: EventVisibility.PUBLIC,
    },
  });
  const fleet = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Flotte" },
  });
  const wing = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Geschwader", parentPositionId: fleet.id },
  });
  const squad = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Staffel", parentPositionId: wing.id },
  });

  const fixtures: Fixtures = {
    ownerId: owner.id,
    creatorId: creator.id,
    managerId: manager.id,
    discordCreatorId: discordCreator.id,
    roleId: role.id,
    otherRoleId: otherRole.id,
    eventId: event.id,
    squadPositionId: squad.id,
    wingPositionId: wing.id,
    fleetPositionId: fleet.id,
  };

  await createTemplates(fixtures);
  await createWikiPages(fixtures);
  await createBriefings(fixtures);
  await createEvents(fixtures);
  await createTasks(fixtures);
  await createFlows(fixtures);

  return fixtures;
};

let fixtures: Fixtures;
let firstRun: Awaited<ReturnType<typeof readBackfillResult>>;
let secondRun: Awaited<ReturnType<typeof readBackfillResult>>;

beforeAll(async () => {
  await truncateAllTables();
  fixtures = await createFixtures();

  await runBackfill();
  firstRun = await readBackfillResult();
  await runBackfill();
  secondRun = await readBackfillResult();
});

test("a second run of the backfill changes nothing", () => {
  expect(firstRun.grants.length).toBeGreaterThan(0);
  expect(secondRun).toEqual(firstRun);
});

describe("event templates", () => {
  const loadTemplates = () =>
    prisma.eventTemplate.findMany({
      select: {
        id: true,
        ownedById: true,
        deletedAt: true,
        roleAccess: { select: { roleId: true, type: true } },
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

  test("the owner grant and the grants are the mapping of the old rows", async () => {
    for (const template of await loadTemplates()) {
      expect(getAccessOwnerId(template.accessGrants)).toBe(template.ownedById);
      expect(sortGrants(toAccessGrants(template.accessGrants))).toEqual(
        sortGrants(mapEventTemplateRoleAccessToGrants(template.roleAccess)),
      );
    }
  });
});

describe("wiki pages", () => {
  const loadWikiPages = async () => {
    const pages = await prisma.wikiPage.findMany({
      where: { namespace: WikiPageNamespace.WIKI },
      select: {
        id: true,
        parentId: true,
        ownerId: true,
        visibility: true,
        editability: true,
        imageUploadability: true,
        attachmentUploadability: true,
        roleAccess: { select: { roleId: true, type: true } },
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

    return pages.map((page) => ({
      ...page,
      grants: toAccessGrants(page.accessGrants),
    }));
  };

  test("the owner grant is the old owner column, and a page without one inherits", async () => {
    const pages = await loadWikiPages();
    expect(pages.some(({ ownerId }) => ownerId === null)).toBe(true);

    for (const page of pages)
      expect(getAccessOwnerId(page.accessGrants)).toBe(page.ownerId);
  });

  /**
   * The visibility PUBLIC stays until the contract migration, which turns it
   * into RESTRICTED with an "everyone" View grant
   */
  test("the grants are the mapping of the old rows, without the grant of PUBLIC", async () => {
    for (const page of await loadWikiPages()) {
      const isPublic = page.visibility === WikiPageVisibility.PUBLIC;

      expect(
        sortFields({
          visibility: isPublic
            ? WikiPageVisibility.RESTRICTED
            : page.visibility,
          editability: page.editability,
          grants: [
            ...(isPublic
              ? [
                  {
                    grantee: { kind: AccessGranteeKind.Everyone },
                    level: AccessLevel.View,
                  } as const,
                ]
              : []),
            ...page.grants,
          ],
        }),
      ).toEqual(sortFields(mapWikiPageAccessToFields(page)));
    }
  });
});

describe("briefing pages", () => {
  const loadBriefingPages = async () => {
    const pages = await prisma.wikiPage.findMany({
      where: { namespace: WikiPageNamespace.EVENT },
      select: {
        id: true,
        parentId: true,
        eventId: true,
        visibility: true,
        editability: true,
        eventReadScope: true,
        eventReadScopePositionId: true,
        eventEditScope: true,
        eventEditScopePositionId: true,
        imageUploadability: true,
        attachmentUploadability: true,
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

    return pages.map((page) => ({
      ...page,
      grants: toAccessGrants(page.accessGrants),
    }));
  };

  test("the settings and the grants are the mapping of the scopes, without an owner", async () => {
    const pages = await loadBriefingPages();
    expect(
      pages.some(
        (page) =>
          page.eventReadScope === WikiPageEventScope.POSITION &&
          page.eventReadScopePositionId === null,
      ),
    ).toBe(true);

    for (const page of pages) {
      expect(getAccessOwnerId(page.accessGrants)).toBeNull();
      expect(
        sortFields({
          visibility: page.visibility,
          editability: page.editability,
          grants: page.grants,
        }),
      ).toEqual(sortFields(mapEventWikiScopesToFields(page)));
    }
  });

  test("the deletion of a lineup subtree keeps the position grants without a position", async () => {
    const wingGrants = await prisma.accessGrant.findMany({
      where: {
        granteePositionId: {
          in: [fixtures.wingPositionId, fixtures.squadPositionId],
        },
      },
      select: { id: true },
    });
    expect(wingGrants.length).toBeGreaterThan(1);

    await prisma.eventPosition.delete({
      where: { id: fixtures.fleetPositionId },
    });

    expect(
      await prisma.accessGrant.findMany({
        where: { id: { in: wingGrants.map(({ id }) => id) } },
        select: { granteeKind: true, granteePositionId: true },
      }),
    ).toEqual(
      wingGrants.map(() => ({
        granteeKind: AccessGrantGranteeKind.position,
        granteePositionId: null,
      })),
    );
  });
});

describe("events", () => {
  const loadEvents = async () => {
    const events = await prisma.event.findMany({
      select: {
        id: true,
        name: true,
        visibility: true,
        createdById: true,
        discordCreatorId: true,
        deletedAt: true,
        visibilityRoles: { select: { roleId: true } },
        managers: { select: { id: true } },
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

    return events.map((event) => ({
      ...event,
      ownerId: getAccessOwnerId(event.accessGrants),
    }));
  };

  test("the owner grant and the grants are the mapping of the old rows", async () => {
    const citizens = await prisma.citizen.findMany({
      where: { discordId: { not: null }, deletedAt: null },
      select: { id: true, discordId: true },
    });
    const citizenIdsByDiscordId = new Map(
      citizens.map((citizen) => [citizen.discordId!, citizen.id]),
    );

    for (const event of await loadEvents()) {
      expect(event.ownerId).toBe(
        getMigratedEventOwnerId(event, citizenIdsByDiscordId),
      );
      expect(sortGrants(toAccessGrants(event.accessGrants))).toEqual(
        sortGrants([
          ...mapEventVisibilityToGrants(
            event.visibility,
            event.visibilityRoles.map(({ roleId }) => roleId),
          ),
          ...mapEventManagersToGrants(
            event.managers.map(({ id }) => id),
            event.ownerId,
          ),
        ]),
      );
    }
  });

  test("the owner keeps no own Manage grant", async () => {
    const events = await loadEvents();
    const ownersAsManagers = events.filter(({ name }) =>
      ["creator-is-manager", "discord-creator-is-manager"].includes(name),
    );

    expect(ownersAsManagers).toHaveLength(2);
    for (const event of ownersAsManagers) {
      expect(event.ownerId).not.toBeNull();
      expect(event.managers.map(({ id }) => id)).toContain(event.ownerId);
      expect(
        getAccessManagers(toAccessGrants(event.accessGrants)).citizenIds,
      ).not.toContain(event.ownerId);
    }
  });

  /**
   * The owner decided that a citizen exists for each Discord creator. The
   * backfill invents no owner when the data has none.
   */
  test("only the events from Discord whose Discord creator has no citizen keep no owner", async () => {
    const eventsWithoutOwner = (await loadEvents()).filter(
      (event) => event.ownerId === null,
    );

    expect(eventsWithoutOwner.map(({ name }) => name)).toEqual([
      "discord-creator-without-citizen",
    ]);
  });
});

describe("tasks", () => {
  test("the owner is the creator", async () => {
    const tasks = await prisma.task.findMany({
      select: {
        createdById: true,
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

    expect(tasks.length).toBeGreaterThan(0);
    for (const task of tasks)
      expect(getAccessOwnerId(task.accessGrants)).toBe(task.createdById);
  });
});

describe("career flows", () => {
  const loadFlows = () =>
    prisma.flow.findMany({
      select: {
        id: true,
        deletedAt: true,
        roleAccess: { select: { roleId: true, type: true } },
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

  /**
   * The rule of the role rows: a deleted flow gives nothing, `career;manage`
   * gives read and update, UPDATE gives update and read, READ gives read
   */
  const resolveFromRoleRows = (
    flow: Awaited<ReturnType<typeof loadFlows>>[number],
    roleIds: readonly string[],
    hasCareerManage: boolean,
  ) => {
    if (flow.deletedAt !== null) return { canRead: false, canUpdate: false };
    if (hasCareerManage) return { canRead: true, canUpdate: true };

    const types = flow.roleAccess
      .filter((access) => roleIds.includes(access.roleId))
      .map(({ type }) => type);
    const canUpdate = types.includes(FlowRoleAccessType.UPDATE);

    return {
      canRead: canUpdate || types.includes(FlowRoleAccessType.READ),
      canUpdate,
    };
  };

  test("the grants are the mapping of the role rows", async () => {
    const flows = await loadFlows();
    expect(flows.some(({ roleAccess }) => roleAccess.length > 0)).toBe(true);

    for (const flow of flows) {
      expect(getAccessOwnerId(flow.accessGrants)).toBeNull();
      expect(sortGrants(toAccessGrants(flow.accessGrants))).toEqual(
        sortGrants(mapFlowRoleAccessToGrants(flow.roleAccess)),
      );
    }
  });

  test("the grants give each viewer the access of the role rows", async () => {
    for (const flow of await loadFlows())
      for (const roleIds of getSubsets([fixtures.roleId, fixtures.otherRoleId]))
        for (const hasCareerManage of [false, true]) {
          const actor = createTestActor({
            userId: "viewer",
            roleIds,
            permissionStrings: hasCareerManage ? ["career;manage"] : [],
          });

          expect(resolveFlowPermissionsOfActor(actor, flow)).toEqual(
            resolveFromRoleRows(flow, roleIds, hasCareerManage),
          );
        }
  });
});
