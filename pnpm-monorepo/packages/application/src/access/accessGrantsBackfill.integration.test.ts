import { prisma } from "@sam-monorepo/database";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  EventSource,
  EventTemplateAccessType,
  EventVisibility,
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
  EVENT_TEMPLATE_ACCESS,
  EventMembershipSet,
  TASK_ACCESS,
  getAccessGranteeKey,
  getMigratedEventOwnerId,
  isInEventMembershipSet,
  mapEventManagersToGrants,
  mapEventTemplateRoleAccessToGrants,
  mapEventVisibilityToGrants,
  mapEventWikiScopesToFields,
  mapWikiPageAccessToFields,
  resolveAccess,
  resolveBriefingPageAccess,
  resolveEventTemplatePermissions,
  resolveEventWikiPagePermissions,
  resolveWikiPageAccess,
  resolveWikiPagePermissions,
  type AccessGrant,
  type AccessGrantee,
  type EventWikiViewer,
  type WikiPageAccessFields,
} from "@sam-monorepo/domain";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, test } from "vitest";
import { createTestActor } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import type { Actor } from "../actor.js";
import { isAllowedToManageEvent } from "../events/eventManageRules.js";
import { canActorSeeEvent } from "../events/eventVisibility.js";
import { isAllowedToManageTask } from "../tasks/taskRules.js";

/**
 * The migrations of the test database ran on an empty database, thus the
 * test inserts the access shapes of the previous release and runs the
 * backfill again, two times: the second run must change nothing. Then it
 * compares the access of the old rules on the old rows with the access of
 * the new rules on the owners and the grants, for each shape and viewer. The
 * domain tests of `storedAccessMapping.ts` compare all combinations of the
 * settings in memory; this test checks that the SQL gives the same grants.
 */

const MONOREPO_ROOT = fileURLToPath(new URL("../../../..", import.meta.url));

const BACKFILL_MIGRATION_PATH = fileURLToPath(
  new URL(
    "../../../database/prisma/migrations/20261212180100_access_grants_backfill/migration.sql",
    import.meta.url,
  ),
);

const DISCORD_CREATOR_ID = "discord-creator";

/** The Discord user who created an event on Discord and has no citizen */
const UNKNOWN_DISCORD_CREATOR_ID = "unknown-discord-creator";

const runBackfill = async () => {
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
      BACKFILL_MIGRATION_PATH,
    ],
    { cwd: MONOREPO_ROOT, env: process.env, stdio: "inherit" },
  );

  const [code] = await once(child, "exit");
  if (code !== 0) throw new Error(`prisma db execute exited with code ${code}`);
};

const ACCESS_GRANT_SELECT = {
  granteeKind: true,
  granteeCitizenId: true,
  granteeRoleId: true,
  granteePositionId: true,
  level: true,
} as const satisfies Prisma.AccessGrantSelect;

type AccessGrantRow = Prisma.AccessGrantGetPayload<{
  select: typeof ACCESS_GRANT_SELECT;
}>;

const toAccessLevel = (level: AccessGrantLevel) => {
  switch (level) {
    case AccessGrantLevel.view:
      return AccessLevel.View;
    case AccessGrantLevel.edit:
      return AccessLevel.Edit;
    case AccessGrantLevel.manage:
      return AccessLevel.Manage;
    default:
      throw new Error(`Unknown access grant level: ${level satisfies never}`);
  }
};

const toAccessGrantee = (row: AccessGrantRow): AccessGrantee => {
  switch (row.granteeKind) {
    case AccessGrantGranteeKind.citizen:
      return {
        kind: AccessGranteeKind.Citizen,
        citizenId: row.granteeCitizenId!,
      };
    case AccessGrantGranteeKind.role:
      return { kind: AccessGranteeKind.Role, roleId: row.granteeRoleId! };
    case AccessGrantGranteeKind.everyone:
      return { kind: AccessGranteeKind.Everyone };
    case AccessGrantGranteeKind.event_viewers:
      return { kind: AccessGranteeKind.EventViewers };
    case AccessGrantGranteeKind.event_participants:
      return { kind: AccessGranteeKind.EventParticipants };
    case AccessGrantGranteeKind.event_managers:
      return { kind: AccessGranteeKind.EventManagers };
    case AccessGrantGranteeKind.position:
      return {
        kind: AccessGranteeKind.Position,
        positionId: row.granteePositionId,
      };
    default:
      throw new Error(
        `Unknown access grantee kind: ${row.granteeKind satisfies never}`,
      );
  }
};

const toAccessGrants = (rows: readonly AccessGrantRow[]): AccessGrant[] =>
  rows.map((row) => ({
    grantee: toAccessGrantee(row),
    level: toAccessLevel(row.level),
  }));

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
    },
    orderBy: [
      { eventTemplateId: "asc" },
      { wikiPageId: "asc" },
      { eventId: "asc" },
      { taskId: "asc" },
      { granteeKind: "asc" },
      { granteeCitizenId: "asc" },
      { granteeRoleId: "asc" },
      { granteePositionId: "asc" },
      { level: "asc" },
    ],
  }),
  templateOwners: await prisma.eventTemplate.findMany({
    select: { id: true, ownerId: true },
    orderBy: { id: "asc" },
  }),
  eventOwners: await prisma.event.findMany({
    select: { id: true, ownerId: true },
    orderBy: { id: "asc" },
  }),
  taskOwners: await prisma.task.findMany({
    select: { id: true, ownerId: true },
    orderBy: { id: "asc" },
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
  readonly memberId: string;
  readonly discordCreatorId: string;
  readonly strangerId: string;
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

const createFixtures = async (): Promise<Fixtures> => {
  const [owner, creator, manager, member, discordCreator, stranger] =
    await Promise.all([
      createCitizen("owner"),
      createCitizen("creator"),
      createCitizen("manager"),
      createCitizen("member"),
      createCitizen("discord-creator", DISCORD_CREATOR_ID),
      createCitizen("stranger"),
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
    memberId: member.id,
    discordCreatorId: discordCreator.id,
    strangerId: stranger.id,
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
        ownerId: true,
        deletedAt: true,
        roleAccess: { select: { roleId: true, type: true } },
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

  test("the owner and the grants are the mapping of the old rows", async () => {
    for (const template of await loadTemplates()) {
      expect(template.ownerId).toBe(template.ownedById);
      expect(sortGrants(toAccessGrants(template.accessGrants))).toEqual(
        sortGrants(mapEventTemplateRoleAccessToGrants(template.roleAccess)),
      );
    }
  });

  test("give the access of the old rules", async () => {
    const viewers = [
      { citizenId: fixtures.ownerId, hasEventManage: false, hasShare: false },
      { citizenId: fixtures.ownerId, hasEventManage: false, hasShare: true },
      { citizenId: fixtures.memberId, hasEventManage: false, hasShare: true },
      { citizenId: null, hasEventManage: true, hasShare: false },
    ].flatMap((viewer) =>
      [new Set<string>(), new Set([fixtures.roleId])].map((roleIds) => ({
        ...viewer,
        roleIds,
      })),
    );

    for (const template of await loadTemplates())
      for (const viewer of viewers) {
        const before = resolveEventTemplatePermissions([template], {
          citizenId: viewer.citizenId,
          roleIds: viewer.roleIds,
          hasEventManage: viewer.hasEventManage,
          hasTemplateShareManage: viewer.hasShare,
        }).get(template.id);
        const after = resolveAccess({
          configuration: EVENT_TEMPLATE_ACCESS,
          item: {
            ownerId: template.ownerId,
            deletedAt: template.deletedAt,
            grants: toAccessGrants(template.accessGrants),
          },
          viewer: {
            citizenId: viewer.citizenId,
            roleIds: viewer.roleIds,
            hasOverridePermission: viewer.hasEventManage,
            hasSharePermission: viewer.hasShare,
          },
        });

        expect({
          canRead: after.canView,
          canEdit: after.canEdit,
          canManage: after.canManage,
          canManageShares: after.canChangeAccess,
        }).toEqual(before);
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

  test("give the access of the old rules", async () => {
    const pages = await loadWikiPages();
    const viewers = [
      { citizenId: fixtures.strangerId, roleIds: new Set<string>() },
      { citizenId: fixtures.memberId, roleIds: new Set([fixtures.roleId]) },
      { citizenId: fixtures.ownerId, roleIds: new Set<string>() },
    ].flatMap((viewer) =>
      [false, true].map((hasWikiManage) => ({ ...viewer, hasWikiManage })),
    );

    for (const viewer of viewers) {
      const before = resolveWikiPagePermissions(pages, viewer);
      const after = resolveWikiPageAccess(pages, {
        citizenId: viewer.citizenId,
        roleIds: viewer.roleIds,
        hasOverridePermission: viewer.hasWikiManage,
      });

      for (const page of pages) {
        const {
          canChangeAccess: _canChangeAccess,
          canTransferOwner: _canTransferOwner,
          ...permissions
        } = after.get(page.id) ?? {};

        expect(permissions).toEqual(before.get(page.id));
      }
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

  test("the settings and the grants are the mapping of the scopes", async () => {
    const pages = await loadBriefingPages();
    expect(
      pages.some(
        (page) =>
          page.eventReadScope === WikiPageEventScope.POSITION &&
          page.eventReadScopePositionId === null,
      ),
    ).toBe(true);

    for (const page of pages)
      expect(
        sortFields({
          visibility: page.visibility,
          editability: page.editability,
          grants: page.grants,
        }),
      ).toEqual(sortFields(mapEventWikiScopesToFields(page)));
  });

  test("give the access of the old rules", async () => {
    const pages = (await loadBriefingPages()).filter(
      (page) => page.eventId === fixtures.eventId,
    );
    const viewers: EventWikiViewer[] = [
      {
        isParticipant: false,
        isEventManager: false,
        positionScopeIds: new Set(),
      },
      {
        isParticipant: true,
        isEventManager: false,
        positionScopeIds: new Set(),
      },
      {
        isParticipant: true,
        isEventManager: false,
        positionScopeIds: new Set([
          fixtures.squadPositionId,
          fixtures.wingPositionId,
          fixtures.fleetPositionId,
        ]),
      },
      {
        isParticipant: false,
        isEventManager: true,
        positionScopeIds: new Set(),
      },
    ];
    const optionSets = [false, true].flatMap((frozen) =>
      [false, true].map((participationEnabled) => ({
        frozen,
        participationEnabled,
      })),
    );

    for (const viewer of viewers)
      for (const options of optionSets) {
        const before = resolveEventWikiPagePermissions(pages, viewer, options);
        const after = resolveBriefingPageAccess(
          pages,
          {
            citizenId: fixtures.memberId,
            roleIds: new Set(),
            hasOverridePermission: false,
          },
          {
            isEventViewer: true,
            isEventParticipant: viewer.isParticipant,
            isEventManager: viewer.isEventManager,
            positionScopeIds: viewer.positionScopeIds,
          },
          options,
        );

        for (const page of pages) {
          const { canChangeAccess: _canChangeAccess, ...permissions } =
            after.get(page.id) ?? {};

          expect(permissions).toEqual(before.get(page.id));
        }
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
  const loadEvents = () =>
    prisma.event.findMany({
      select: {
        id: true,
        name: true,
        visibility: true,
        createdById: true,
        discordCreatorId: true,
        deletedAt: true,
        ownerId: true,
        visibilityRoles: { select: { roleId: true } },
        managers: { select: { id: true } },
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
    });

  test("the owner and the grants are the mapping of the old rows", async () => {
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
          ...mapEventManagersToGrants(event.managers.map(({ id }) => id)),
        ]),
      );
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

  /**
   * The Discord creator of an event without a creator could manage, but not
   * see, a restricted event. As the owner, the citizen now does both: the
   * managers are a part of the viewers.
   */
  test("give the access of the old rules", async () => {
    const actors: Actor[] = [
      fixtures.strangerId,
      fixtures.memberId,
      fixtures.creatorId,
      fixtures.managerId,
    ].map((citizenId) =>
      createTestActor({
        userId: `user-${citizenId}`,
        citizen: { id: citizenId, handle: null },
        roleIds: citizenId === fixtures.memberId ? [fixtures.roleId] : [],
      }),
    );
    actors.push(
      createTestActor({
        userId: "user-discord-creator",
        citizen: { id: fixtures.discordCreatorId, handle: null },
        discordUserId: DISCORD_CREATOR_ID,
      }),
      createTestActor({
        userId: "user-event-manager",
        permissionStrings: ["event;manage"],
      }),
    );

    for (const event of await loadEvents())
      for (const actor of actors) {
        const source = {
          ownerId: event.ownerId,
          deletedAt: event.deletedAt,
          grants: toAccessGrants(event.accessGrants),
        };
        const viewer = {
          citizenId: actor.citizen?.id ?? null,
          roleIds: actor.roleIds,
          hasEventManage: actor.authorize("event", "manage"),
          isActiveParticipant: false,
          positionScopeIds: new Set<string>(),
        };
        const options = { includeEventManagePermission: true };
        const couldManage =
          event.deletedAt === null && isAllowedToManageEvent(actor, event);

        expect({
          event: event.name,
          isViewer: isInEventMembershipSet(
            EventMembershipSet.Viewers,
            source,
            viewer,
            options,
          ),
          isManager: isInEventMembershipSet(
            EventMembershipSet.Managers,
            source,
            viewer,
            options,
          ),
        }).toEqual({
          event: event.name,
          isViewer: canActorSeeEvent(actor, event) || couldManage,
          isManager: couldManage,
        });
      }
  });
});

describe("tasks", () => {
  test("the owner is the creator, with the access of the old rule", async () => {
    const tasks = await prisma.task.findMany({
      select: { id: true, createdById: true, ownerId: true },
    });
    const actors = [
      createTestActor({
        userId: "user-creator",
        citizen: { id: fixtures.creatorId, handle: null },
      }),
      createTestActor({
        userId: "user-stranger",
        citizen: { id: fixtures.strangerId, handle: null },
      }),
      createTestActor({
        userId: "user-task-manager",
        permissionStrings: ["task;manage"],
      }),
    ];

    for (const task of tasks) {
      expect(task.ownerId).toBe(task.createdById);

      for (const actor of actors)
        expect(
          resolveAccess({
            configuration: TASK_ACCESS,
            item: { ownerId: task.ownerId, deletedAt: null, grants: [] },
            viewer: {
              citizenId: actor.citizen?.id ?? null,
              roleIds: actor.roleIds,
              hasOverridePermission: actor.authorize("task", "manage"),
              hasSharePermission: false,
            },
          }).canManage,
        ).toBe(isAllowedToManageTask(actor, task));
    }
  });
});
