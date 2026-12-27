import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  ACCESS_CHANGED_EVENT_NAME,
  AuditEventType,
  CapabilityId,
  CitizenRealtimeChannel,
  GAME_ACTION_NAMES,
  GAME_ACTIONS,
  GranteeKind,
  GrantOperation,
  GrantValidityPreset,
  LIVE_WINDOW_HOURS,
  type ReadableCapabilityId,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test, vi } from "vitest";
import { eventAccessData } from "../../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  createClearedCitizen,
  createHistoryGrantRow,
  createShareGrantRow,
  DAY_MILLISECONDS,
  EVERYONE_GRANTEE,
  getTimeAfterNow,
  getTimeBeforeNow,
  HOUR_MILLISECONDS,
  IN_ONE_HOUR,
  ONE_HOUR_AGO,
  toCitizenGrantee,
  TWO_HOURS_AGO,
  VIEWER_PERMISSIONS,
  type ShareGrantRowGrantee,
} from "../../../test/remoteControlProgram.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../errors.js";
import { loadReadAccessToOwner } from "../access/loadReadAccess.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { createShareGrant } from "./createShareGrant.js";
import {
  listOwnersOfViewer,
  type OwnersOfViewer,
} from "./listOwnersOfViewer.js";
import { listOwnShareGrants } from "./listOwnShareGrants.js";
import { listShareableEvents } from "./listShareableEvents.js";
import { MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER } from "./ownShareGrant.js";
import { revokeShareGrant } from "./revokeShareGrant.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";
import {
  createShareGrantInputSchema,
  ShareGrantValidityKind,
  updateShareGrantInputSchema,
  type CreateShareGrantInput,
  type UpdateShareGrantInput,
} from "./shareGrantFields.js";
import { updateShareGrant } from "./updateShareGrant.js";

/** The owner can see all roles, like the role picker of the sharing popover */
const OWNER_PERMISSIONS = [...VIEWER_PERMISSIONS, "otherRole;read;roleId=*"];

beforeEach(async () => {
  await truncateAllTables();
});

test("creates live grants to a citizen, to roles and to everyone, a history grant, and writes the audit events", async () => {
  const owner = await createCitizenActor("owner", OWNER_PERMISSIONS);
  const grantee = await createCitizenActor("grantee");
  const [pilotRole, medicRole] = await Promise.all(
    ["Pilots", "Medics"].map((name) => prisma.role.create({ data: { name } })),
  );
  const { context, auditEvents } = createTestApplicationContext();
  const capabilityIds: ReadableCapabilityId[] = [CapabilityId.LogEntries];

  const citizenGrant = await createShareGrant(context, owner, {
    grantee: { kind: GranteeKind.citizen, citizen_id: grantee.citizen!.id },
    capability_ids: capabilityIds,
    operation: GrantOperation.Read,
    validity: {
      kind: ShareGrantValidityKind.Preset,
      preset: GrantValidityPreset.OneHour,
    },
  });
  const roleGrant = await createShareGrant(context, owner, {
    grantee: {
      kind: GranteeKind.role,
      role_ids: [pilotRole!.id, medicRole!.id, pilotRole!.id],
      excluded_citizen_ids: [],
    },
    capability_ids: capabilityIds,
    operation: GrantOperation.Read,
    validity: {
      kind: ShareGrantValidityKind.Preset,
      preset: GrantValidityPreset.NoEnd,
    },
  });
  // A start in the past also shares the older entries (decision 8)
  const everyoneGrant = await createShareGrant(context, owner, {
    grantee: { kind: GranteeKind.everyone, excluded_citizen_ids: [] },
    capability_ids: capabilityIds,
    operation: GrantOperation.Read,
    validity: {
      kind: ShareGrantValidityKind.Custom,
      starts_at: TWO_HOURS_AGO,
      ends_at: IN_ONE_HOUR,
    },
  });

  // A history grant is valid from its creation until the owner revokes it
  const historyGrant = await createShareGrant(context, owner, {
    grantee: { kind: GranteeKind.citizen, citizen_id: grantee.citizen!.id },
    capability_ids: capabilityIds,
    operation: GrantOperation.ReadHistory,
  });
  // The deprecated capabilities are not in the catalog any more
  expect(
    createShareGrantInputSchema.safeParse({
      grantee: { kind: GranteeKind.citizen, citizen_id: grantee.citizen!.id },
      capability_ids: [CapabilityId.PlayerVitals],
      operation: GrantOperation.ReadHistory,
    }).success,
  ).toBe(false);

  const shared = {
    capabilityIds,
    operation: GrantOperation.Read,
    // Only a grant for actions names actions
    actionNames: [],
    createdAt: expect.any(Date),
  };
  expect(citizenGrant).toEqual({
    ...shared,
    id: expect.any(String),
    grantee: {
      kind: GranteeKind.citizen,
      citizen: { id: grantee.citizen!.id, handle: "grantee" },
    },
    startsAt: TEST_NOW,
    endsAt: IN_ONE_HOUR,
  });
  expect(roleGrant).toEqual({
    ...shared,
    id: expect.any(String),
    grantee: {
      kind: GranteeKind.role,
      roles: [
        { id: medicRole!.id, name: "Medics" },
        { id: pilotRole!.id, name: "Pilots" },
      ],
      excludedCitizens: [],
    },
    startsAt: TEST_NOW,
    endsAt: null,
  });
  expect(everyoneGrant).toEqual({
    ...shared,
    id: expect.any(String),
    grantee: { kind: GranteeKind.everyone, excludedCitizens: [] },
    startsAt: TWO_HOURS_AGO,
    endsAt: IN_ONE_HOUR,
  });
  expect(historyGrant).toEqual({
    ...shared,
    operation: GrantOperation.ReadHistory,
    id: expect.any(String),
    grantee: {
      kind: GranteeKind.citizen,
      citizen: { id: grantee.citizen!.id, handle: "grantee" },
    },
    startsAt: TEST_NOW,
    endsAt: null,
  });

  const createdEvent = (
    grantId: string,
    grantee: {
      granteeKind: GranteeKind;
      granteeCitizenId: string | null;
      granteeRoleIds: string[];
    },
    startsAt: Date,
    endsAt: Date | null,
    operation = GrantOperation.Read,
  ) => ({
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5,
    data: {
      grantId,
      ownerCitizenId: owner.citizen!.id,
      ...grantee,
      granteeEventId: null,
      excludedCitizenIds: [],
      capabilityIds,
      operations: [operation],
      actionNames: [],
      startsAt,
      endsAt,
    },
    createdById: owner.userId,
  });
  expect(auditEvents).toEqual([
    createdEvent(
      citizenGrant.id,
      {
        granteeKind: GranteeKind.citizen,
        granteeCitizenId: grantee.citizen!.id,
        granteeRoleIds: [],
      },
      TEST_NOW,
      IN_ONE_HOUR,
    ),
    createdEvent(
      roleGrant.id,
      {
        granteeKind: GranteeKind.role,
        granteeCitizenId: null,
        granteeRoleIds: [pilotRole!.id, medicRole!.id],
      },
      TEST_NOW,
      null,
    ),
    createdEvent(
      everyoneGrant.id,
      {
        granteeKind: GranteeKind.everyone,
        granteeCitizenId: null,
        granteeRoleIds: [],
      },
      TWO_HOURS_AGO,
      IN_ONE_HOUR,
    ),
    createdEvent(
      historyGrant.id,
      {
        granteeKind: GranteeKind.citizen,
        granteeCitizenId: grantee.citizen!.id,
        granteeRoleIds: [],
      },
      TEST_NOW,
      null,
      GrantOperation.ReadHistory,
    ),
  ]);
});

test("creates a grant for actions of the selected actions with the validity of a live grant, and refuses actions in a grant of states and states in a grant for actions", async () => {
  const owner = await createCitizenActor("owner");
  const grantee = await createCitizenActor("grantee");
  const { context, auditEvents } = createTestApplicationContext();
  const granteeInput = {
    kind: GranteeKind.citizen,
    citizen_id: grantee.citizen!.id,
  } as const;

  const actionGrant = await createShareGrant(context, owner, {
    grantee: granteeInput,
    capability_ids: [CapabilityId.GameActions],
    action_names: ["v_self_destruct", "v_lights_on", "mobiglas", "v_lights_on"],
    operation: GrantOperation.Request,
    validity: {
      kind: ShareGrantValidityKind.Preset,
      preset: GrantValidityPreset.OneHour,
    },
  });
  // Each action once, in the order of the game
  const actionNames = ["v_lights_on", "mobiglas", "v_self_destruct"];

  expect(actionGrant).toEqual({
    id: expect.any(String),
    grantee: {
      kind: GranteeKind.citizen,
      citizen: { id: grantee.citizen!.id, handle: "grantee" },
    },
    capabilityIds: [CapabilityId.GameActions],
    operation: GrantOperation.Request,
    actionNames,
    startsAt: TEST_NOW,
    endsAt: IN_ONE_HOUR,
    createdAt: expect.any(Date),
  });
  expect(auditEvents).toEqual([
    expect.objectContaining({
      type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5,
      data: expect.objectContaining({
        grantId: actionGrant.id,
        capabilityIds: [CapabilityId.GameActions],
        operations: [GrantOperation.Request],
        actionNames,
        startsAt: TEST_NOW,
        endsAt: IN_ONE_HOUR,
      }),
    }),
  ]);
  await expect(listOwnShareGrants(context, owner)).resolves.toEqual({
    grants: [actionGrant],
  });

  const parse = (
    operation: GrantOperation,
    capabilityId: CapabilityId,
    actionNames: readonly string[] = ["v_lights_on"],
  ) =>
    createShareGrantInputSchema.safeParse({
      grantee: granteeInput,
      capability_ids: [capabilityId],
      action_names: actionNames,
      operation,
      validity: {
        kind: ShareGrantValidityKind.Preset,
        preset: GrantValidityPreset.OneHour,
      },
    }).success;
  expect(parse(GrantOperation.Request, CapabilityId.GameActions)).toBe(true);
  expect(parse(GrantOperation.Request, CapabilityId.PlayerStatus)).toBe(false);
  expect(parse(GrantOperation.Read, CapabilityId.GameActions)).toBe(false);
  expect(parse(GrantOperation.ReadHistory, CapabilityId.GameActions)).toBe(
    false,
  );
  // A grant for actions names at least one action of the game, and at most all
  expect(
    parse(GrantOperation.Request, CapabilityId.GameActions, GAME_ACTION_NAMES),
  ).toBe(true);
  expect(parse(GrantOperation.Request, CapabilityId.GameActions, [])).toBe(
    false,
  );
  expect(
    parse(GrantOperation.Request, CapabilityId.GameActions, ["unknown"]),
  ).toBe(false);
  expect(
    parse(GrantOperation.Request, CapabilityId.GameActions, [
      ...GAME_ACTION_NAMES,
      "v_lights_on",
    ]),
  ).toBe(false);
  expect(GAME_ACTION_NAMES).toHaveLength(GAME_ACTIONS.length);
  // A live grant names no actions: the schema drops them
  expect(
    createShareGrantInputSchema.parse({
      grantee: granteeInput,
      capability_ids: [CapabilityId.PlayerStatus],
      action_names: ["v_lights_on"],
      operation: GrantOperation.Read,
      validity: {
        kind: ShareGrantValidityKind.Preset,
        preset: GrantValidityPreset.OneHour,
      },
    }),
  ).not.toHaveProperty("action_names");
  // The database refuses a grant for actions without an action, and a live grant with one
  await expect(
    createShareGrantRow(
      owner.citizen!.id,
      toCitizenGrantee(grantee.citizen!.id),
      { startsAt: ONE_HOUR_AGO },
      [CapabilityId.GameActions],
      GrantOperation.Request,
      [],
    ),
  ).rejects.toThrow(/ShareGrant_action_names_check/);
  await expect(
    createShareGrantRow(
      owner.citizen!.id,
      toCitizenGrantee(grantee.citizen!.id),
      { startsAt: ONE_HOUR_AGO },
      [CapabilityId.PlayerStatus],
      GrantOperation.Read,
      ["v_lights_on"],
    ),
  ).rejects.toThrow(/ShareGrant_action_names_check/);
});

test("refuses a grant to the owner, a grant to a role that the owner cannot see, a grant without the permission, an ended validity, a start before the live window and more active grants than the limit", async () => {
  const owner = await createCitizenActor("owner");
  const role = await prisma.role.create({ data: { name: "Pilots" } });
  const withoutPermission = await createCitizenActor("withoutPermission", [
    "login;manage",
    "logAnalyzer;read",
  ]);
  const { context, auditEvents } = createTestApplicationContext();
  const input: CreateShareGrantInput = {
    grantee: { kind: GranteeKind.everyone, excluded_citizen_ids: [] },
    capability_ids: [CapabilityId.LogEntries],
    operation: GrantOperation.Read,
    validity: {
      kind: ShareGrantValidityKind.Preset,
      preset: GrantValidityPreset.TwoHours,
    },
  };

  await expect(
    createShareGrant(context, owner, {
      ...input,
      grantee: { kind: GranteeKind.citizen, citizen_id: owner.citizen!.id },
    }),
  ).rejects.toThrow(new ValidationError(ShareGrantErrorMessage.GranteeIsOwner));
  // The owner has no `otherRole;read` for the role
  await expect(
    createShareGrant(context, owner, {
      ...input,
      grantee: {
        kind: GranteeKind.role,
        role_ids: [role.id],
        excluded_citizen_ids: [],
      },
    }),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.GranteeRoleNotFound),
  );
  await expect(
    createShareGrant(context, withoutPermission, input),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
  await expect(
    createShareGrant(context, owner, {
      ...input,
      validity: {
        kind: ShareGrantValidityKind.Custom,
        starts_at: TWO_HOURS_AGO,
        ends_at: ONE_HOUR_AGO,
      },
    }),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.ValidityEndNotInFuture),
  );
  await expect(
    createShareGrant(context, owner, {
      ...input,
      validity: {
        kind: ShareGrantValidityKind.Custom,
        starts_at: getTimeBeforeNow(
          (LIVE_WINDOW_HOURS + 1) * HOUR_MILLISECONDS,
        ),
        ends_at: null,
      },
    }),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.ValidityStartBeforeLiveWindow),
  );
  await expect(prisma.shareGrant.count()).resolves.toBe(0);

  // The revoked and the ended grants do not count
  await createShareGrantRow(owner.citizen!.id, EVERYONE_GRANTEE, {
    startsAt: TWO_HOURS_AGO,
    revokedAt: ONE_HOUR_AGO,
  });
  await prisma.shareGrant.createMany({
    data: Array.from(
      { length: MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER - 1 },
      () => ({
        ownerId: owner.citizen!.id,
        granteeKind: GranteeKind.everyone,
        capabilityIds: [CapabilityId.LogEntries],
        operations: [GrantOperation.Read],
        startsAt: TWO_HOURS_AGO,
      }),
    ),
  });
  await createShareGrant(context, owner, input);
  await expect(createShareGrant(context, owner, input)).rejects.toThrow(
    new ConflictError(ShareGrantErrorMessage.TooManyActiveGrants),
  );

  expect(auditEvents).toHaveLength(1);
});

const createWatchLease = (
  viewerId: string,
  ownerIds: string[],
  {
    capabilityId = CapabilityId.PlayerStatus,
    expiresAt = IN_ONE_HOUR,
  }: { capabilityId?: CapabilityId; expiresAt?: Date } = {},
) =>
  prisma.remoteControlProgramWatchLease.create({
    data: {
      viewerId,
      capabilityId,
      consumerId: crypto.randomUUID(),
      ownerIds,
      expiresAt,
    },
  });

const sortByCitizenId = <Item extends { readonly citizenId: string }>(
  items: readonly Item[],
) =>
  items.toSorted((first, second) =>
    first.citizenId.localeCompare(second.citizenId),
  );

/** One event without data for each citizen, sorted by the citizen */
const toAccessChangedEvents = (citizenIds: readonly string[]) =>
  sortByCitizenId(
    citizenIds.map((citizenId) => ({
      channel: CitizenRealtimeChannel.RemoteControlProgram,
      citizenId,
      name: ACCESS_CHANGED_EVENT_NAME,
      data: {},
    })),
  );

test("changes the grantee, the data and the end of an own active grant, keeps its start, and writes the audit event", async () => {
  const owner = await createCitizenActor("owner");
  const otherCitizen = await createCitizenActor("otherCitizen");
  const ownerId = owner.citizen!.id;
  const granteeId = otherCitizen.citizen!.id;
  // Before the live window, with seconds that the form does not show
  const startsAt = getTimeBeforeNow(3 * DAY_MILLISECONDS - 27_123);
  const grant = await createShareGrantRow(
    ownerId,
    EVERYONE_GRANTEE,
    { startsAt },
    [CapabilityId.PlayerStatus, CapabilityId.LogEntries],
  );
  const { context, auditEvents } = createTestApplicationContext();
  const toMinute = (time: Date) =>
    new Date(Math.floor(time.getTime() / 60_000) * 60_000);
  const input: UpdateShareGrantInput = {
    grant_id: grant.id,
    grantee: { kind: GranteeKind.citizen, citizen_id: granteeId },
    capability_ids: [CapabilityId.PlayerStatus],
    operation: GrantOperation.Read,
    validity: {
      kind: ShareGrantValidityKind.Custom,
      starts_at: toMinute(startsAt),
      ends_at: IN_ONE_HOUR,
    },
  };

  const changedGrant = await updateShareGrant(context, owner, input);

  expect(changedGrant).toEqual({
    id: grant.id,
    grantee: {
      kind: GranteeKind.citizen,
      citizen: { id: granteeId, handle: "otherCitizen" },
    },
    capabilityIds: [CapabilityId.PlayerStatus],
    operation: GrantOperation.Read,
    actionNames: [],
    startsAt,
    endsAt: IN_ONE_HOUR,
    createdAt: grant.createdAt,
  });
  await expect(listOwnShareGrants(context, owner)).resolves.toEqual({
    grants: [changedGrant],
  });
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2,
      data: {
        grantId: grant.id,
        ownerCitizenId: ownerId,
        operations: [GrantOperation.Read],
        previousGranteeKind: GranteeKind.everyone,
        granteeKind: GranteeKind.citizen,
        previousGranteeCitizenId: null,
        granteeCitizenId: granteeId,
        previousGranteeRoleIds: [],
        granteeRoleIds: [],
        previousGranteeEventId: null,
        granteeEventId: null,
        previousExcludedCitizenIds: [],
        excludedCitizenIds: [],
        previousCapabilityIds: [
          CapabilityId.PlayerStatus,
          CapabilityId.LogEntries,
        ],
        capabilityIds: [CapabilityId.PlayerStatus],
        previousActionNames: [],
        actionNames: [],
        previousStartsAt: startsAt,
        startsAt,
        previousEndsAt: null,
        endsAt: IN_ONE_HOUR,
      },
      createdById: owner.userId,
    },
  ]);

  // Only the start of the grant itself can be before the live window
  await expect(
    updateShareGrant(context, owner, {
      ...input,
      validity: {
        kind: ShareGrantValidityKind.Custom,
        starts_at: getTimeBeforeNow(DAY_MILLISECONDS),
        ends_at: null,
      },
    }),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.ValidityStartBeforeLiveWindow),
  );
  await expect(
    updateShareGrant(context, owner, {
      ...input,
      grantee: { kind: GranteeKind.citizen, citizen_id: ownerId },
    }),
  ).rejects.toThrow(new ValidationError(ShareGrantErrorMessage.GranteeIsOwner));
  expect(auditEvents).toHaveLength(1);
});

test("changes the actions of a grant for actions and the data of a history grant, and both keep their validity", async () => {
  const owner = await createCitizenActor("owner");
  const ownerId = owner.citizen!.id;
  const validity = { startsAt: ONE_HOUR_AGO, endsAt: IN_ONE_HOUR };
  const actionGrant = await createShareGrantRow(
    ownerId,
    EVERYONE_GRANTEE,
    validity,
    [CapabilityId.GameActions],
    GrantOperation.Request,
  );
  const historyGrant = await createHistoryGrantRow(ownerId, EVERYONE_GRANTEE);
  const { context } = createTestApplicationContext();

  await expect(
    updateShareGrant(context, owner, {
      grant_id: actionGrant.id,
      grantee: { kind: GranteeKind.everyone, excluded_citizen_ids: [] },
      capability_ids: [CapabilityId.GameActions],
      action_names: ["mobiglas", "v_lights_on"],
      operation: GrantOperation.Request,
      validity: { kind: ShareGrantValidityKind.Unchanged },
    }),
  ).resolves.toMatchObject({
    operation: GrantOperation.Request,
    actionNames: ["v_lights_on", "mobiglas"],
    ...validity,
  });
  await expect(
    updateShareGrant(context, owner, {
      grant_id: historyGrant.id,
      grantee: { kind: GranteeKind.everyone, excluded_citizen_ids: [] },
      capability_ids: [CapabilityId.WalletBalance],
      operation: GrantOperation.ReadHistory,
    }),
  ).resolves.toMatchObject({
    operation: GrantOperation.ReadHistory,
    capabilityIds: [CapabilityId.WalletBalance],
    startsAt: ONE_HOUR_AGO,
    endsAt: null,
  });

  // A new grant has no validity to keep
  expect(
    createShareGrantInputSchema.safeParse({
      grantee: { kind: GranteeKind.everyone, excluded_citizen_ids: [] },
      capability_ids: [CapabilityId.PlayerStatus],
      operation: GrantOperation.Read,
      validity: { kind: ShareGrantValidityKind.Unchanged },
    }).success,
  ).toBe(false);
});

test("refuses the change of a grant of a different owner, of a grant that is not active, of the operation, and without the permission", async () => {
  const owner = await createCitizenActor("owner");
  const otherCitizen = await createCitizenActor("otherCitizen");
  const ownerId = owner.citizen!.id;
  const grant = await createShareGrantRow(ownerId, EVERYONE_GRANTEE);
  const revokedGrant = await createShareGrantRow(ownerId, EVERYONE_GRANTEE, {
    startsAt: TWO_HOURS_AGO,
    revokedAt: ONE_HOUR_AGO,
  });
  const endedGrant = await createShareGrantRow(ownerId, EVERYONE_GRANTEE, {
    startsAt: TWO_HOURS_AGO,
    endsAt: TEST_NOW,
  });
  const { context, auditEvents } = createTestApplicationContext();
  const toInput = (
    grantId: string,
    fields: Readonly<Record<string, unknown>> = {},
  ) =>
    updateShareGrantInputSchema.parse({
      grant_id: grantId,
      grantee: { kind: GranteeKind.everyone, excluded_citizen_ids: [] },
      capability_ids: [CapabilityId.PlayerStatus],
      operation: GrantOperation.Read,
      validity: {
        kind: ShareGrantValidityKind.Preset,
        preset: GrantValidityPreset.NoEnd,
      },
      ...fields,
    });

  for (const [actor, input] of [
    [otherCitizen, toInput(grant.id)],
    [owner, toInput(revokedGrant.id)],
    [owner, toInput(endedGrant.id)],
    [owner, toInput(grant.id, { operation: GrantOperation.ReadHistory })],
  ] as const)
    await expect(updateShareGrant(context, actor, input)).rejects.toThrow(
      new NotFoundError(ShareGrantErrorMessage.GrantNotFound),
    );
  await expect(
    updateShareGrant(
      context,
      createTestActor({
        userId: owner.userId,
        citizen: owner.citizen,
        permissionStrings: ["login;manage"],
      }),
      toInput(grant.id),
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );

  expect(auditEvents).toEqual([]);
  await expect(
    prisma.shareGrant.findMany({
      where: { capabilityIds: { has: CapabilityId.PlayerStatus } },
    }),
  ).resolves.toEqual([]);
});

test("a change keeps a role and an event that the owner cannot see any more, but accepts no other ones", async () => {
  const [currentRole, otherRole] = await Promise.all(
    ["Pilots", "Medics"].map((name) => prisma.role.create({ data: { name } })),
  );
  // The owner can see no role and no event
  const owner = await createCitizenActor("owner");
  const ownerId = owner.citizen!.id;
  const [endedEvent, otherEvent] = await Promise.all(
    [getTimeBeforeNow(DAY_MILLISECONDS), TEST_NOW].map((startTime) =>
      prisma.event.create({
        data: {
          source: EventSource.APP,
          name: "Operation",
          startTime,
          ...eventAccessData({ ownerId }),
        },
      }),
    ),
  );
  const roleGrant = await createShareGrantRow(ownerId, {
    granteeKind: GranteeKind.role,
    granteeRoleIds: [currentRole!.id],
  });
  const eventGrant = await createShareGrantRow(ownerId, {
    granteeKind: GranteeKind.event_participants,
    granteeEventId: endedEvent!.id,
  });
  const { context } = createTestApplicationContext();
  const change = (
    grantId: string,
    grantee: UpdateShareGrantInput["grantee"],
    preset?: GrantValidityPreset,
  ) =>
    updateShareGrant(context, owner, {
      grant_id: grantId,
      grantee,
      capability_ids: [CapabilityId.PlayerStatus],
      operation: GrantOperation.Read,
      validity: preset
        ? { kind: ShareGrantValidityKind.Preset, preset }
        : { kind: ShareGrantValidityKind.Unchanged },
    });
  const toRoles = (...roleIds: string[]) =>
    ({
      kind: GranteeKind.role,
      role_ids: roleIds,
      excluded_citizen_ids: [],
    }) satisfies UpdateShareGrantInput["grantee"];
  const toEvent = (eventId: string) =>
    ({
      kind: GranteeKind.event_participants,
      event_id: eventId,
      excluded_citizen_ids: [],
    }) satisfies UpdateShareGrantInput["grantee"];

  await expect(
    change(roleGrant.id, toRoles(currentRole!.id)),
  ).resolves.toMatchObject({
    grantee: { roles: [{ id: currentRole!.id }] },
    capabilityIds: [CapabilityId.PlayerStatus],
  });
  await expect(
    change(roleGrant.id, toRoles(currentRole!.id, otherRole!.id)),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.GranteeRoleNotFound),
  );

  await expect(
    change(eventGrant.id, toEvent(endedEvent!.id)),
  ).resolves.toMatchObject({ grantee: { event: { id: endedEvent!.id } } });
  await expect(
    change(
      eventGrant.id,
      toEvent(endedEvent!.id),
      GrantValidityPreset.EventEnd,
    ),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.GranteeEventEnded),
  );
  await expect(change(eventGrant.id, toEvent(otherEvent!.id))).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.GranteeEventNotFound),
  );
});

test("an exception takes the data and the actions of a grant from one of its grantees, also at a change", async () => {
  const role = await prisma.role.create({ data: { name: "Pilots" } });
  const owner = await createCitizenActor("owner", OWNER_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  const [grantee, excluded] = [
    await createCitizenActor("grantee", VIEWER_PERMISSIONS, [role.id]),
    await createCitizenActor("excluded", VIEWER_PERMISSIONS, [role.id]),
  ];
  const granteeId = grantee.citizen!.id;
  const excludedId = excluded.citizen!.id;
  for (const viewerId of [granteeId, excludedId])
    await createWatchLease(viewerId, [ownerId]);
  const { context, auditEvents, publishedRealtimeEvents } =
    createTestApplicationContext();
  const toRole = (...excludedCitizenIds: string[]) =>
    ({
      kind: GranteeKind.role,
      role_ids: [role.id],
      excluded_citizen_ids: excludedCitizenIds,
    }) satisfies CreateShareGrantInput["grantee"];
  const validity = {
    kind: ShareGrantValidityKind.Preset,
    preset: GrantValidityPreset.NoEnd,
  } as const;
  /** The path of the reads and of the action requests: one viewer, all owners */
  const listOwners = async (viewer: typeof grantee) =>
    summarizeOwners(
      await listOwnersOfViewer(context, viewer, {
        capabilityIds: [CapabilityId.PlayerStatus],
        actionCapabilityId: CapabilityId.GameActions,
      }),
    );
  /** The path of the delivery of the relay: one owner, all viewers */
  const findReaders = async () => {
    const access = await loadReadAccessToOwner(context, {
      ownerCitizenId: ownerId,
      viewersByCapabilityId: new Map([
        [
          CapabilityId.PlayerStatus,
          [granteeId, excludedId].map((citizenId) => ({
            citizenId,
            adminMode: false,
          })),
        ],
      ]),
    });
    return [...access.get(CapabilityId.PlayerStatus)!].flatMap(
      ([citizenId, { isGranted }]) => (isGranted ? [citizenId] : []),
    );
  };

  const liveInput = {
    grantee: toRole(excludedId, excludedId),
    capability_ids: [CapabilityId.PlayerStatus],
    operation: GrantOperation.Read,
    validity,
  } satisfies CreateShareGrantInput;
  const grant = await createShareGrant(context, owner, liveInput);
  await createShareGrant(context, owner, {
    grantee: toRole(excludedId),
    capability_ids: [CapabilityId.GameActions],
    action_names: ["mobiglas"],
    operation: GrantOperation.Request,
    validity,
  });

  expect(grant.grantee).toEqual({
    kind: GranteeKind.role,
    roles: [{ id: role.id, name: "Pilots" }],
    excludedCitizens: [{ id: excludedId, handle: "excluded" }],
  });
  await expect(listOwners(grantee)).resolves.toEqual([
    ["owner", [CapabilityId.PlayerStatus], ["mobiglas"]],
  ]);
  await expect(listOwners(excluded)).resolves.toEqual([]);
  await expect(findReaders()).resolves.toEqual([granteeId]);
  // The excluded citizen learns nothing about the grant
  expect(publishedRealtimeEvents).toEqual(toAccessChangedEvents([granteeId]));

  // A different grant still gives access
  const citizenGrant = await createShareGrantRow(
    ownerId,
    toCitizenGrantee(excludedId),
    undefined,
    [CapabilityId.PlayerStatus],
  );
  await expect(listOwners(excluded)).resolves.toEqual([
    ["owner", [CapabilityId.PlayerStatus], []],
  ]);
  await prisma.shareGrant.delete({ where: { id: citizenGrant.id } });

  // The exception moves to the other citizen, and both learn that their access changed
  publishedRealtimeEvents.length = 0;
  await updateShareGrant(context, owner, {
    ...liveInput,
    grant_id: grant.id,
    grantee: toRole(granteeId),
  });
  await expect(findReaders()).resolves.toEqual([excludedId]);
  expect(sortByCitizenId(publishedRealtimeEvents)).toEqual(
    toAccessChangedEvents([granteeId, excludedId]),
  );
  expect(auditEvents).toMatchObject([
    { data: { excludedCitizenIds: [excludedId] } },
    { data: { excludedCitizenIds: [excludedId] } },
    {
      data: {
        previousExcludedCitizenIds: [excludedId],
        excludedCitizenIds: [granteeId],
      },
    },
  ]);

  // Only an exception of the grant itself can be a deleted citizen
  await prisma.citizen.updateMany({
    where: { id: { in: [granteeId, excludedId] } },
    data: { deletedAt: TEST_NOW, userId: null },
  });
  await expect(
    updateShareGrant(context, owner, {
      ...liveInput,
      grant_id: grant.id,
      grantee: toRole(granteeId),
    }),
  ).resolves.toMatchObject({ grantee: { excludedCitizens: [] } });
  await expect(
    updateShareGrant(context, owner, {
      ...liveInput,
      grant_id: grant.id,
      grantee: toRole(excludedId),
    }),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.ExcludedCitizenNotFound),
  );
});

test("a change tells the watching grantees before and after it", async () => {
  const owner = await createCitizenActor("owner");
  const [previousGrantee, newGrantee, outsider] = await Promise.all(
    ["previousGrantee", "newGrantee", "outsider"].map((handle) =>
      createClearedCitizen(handle),
    ),
  );
  const grant = await createShareGrantRow(
    owner.citizen!.id,
    toCitizenGrantee(previousGrantee!.id),
    undefined,
    [CapabilityId.PlayerStatus],
  );
  for (const viewer of [previousGrantee!, newGrantee!, outsider!])
    await createWatchLease(viewer.id, [owner.citizen!.id]);
  const { context, publishedRealtimeEvents } = createTestApplicationContext();

  await updateShareGrant(context, owner, {
    grant_id: grant.id,
    grantee: { kind: GranteeKind.citizen, citizen_id: newGrantee!.id },
    // The grant gives no state any more
    capability_ids: [CapabilityId.LogEntries],
    operation: GrantOperation.Read,
    validity: { kind: ShareGrantValidityKind.Unchanged },
  });

  expect(sortByCitizenId(publishedRealtimeEvents)).toEqual(
    toAccessChangedEvents([previousGrantee!.id, newGrantee!.id]),
  );
});

test("revokes a grant only for its owner, tells the watching grantees, and a second revocation changes nothing", async () => {
  const pilotRole = await prisma.role.create({ data: { name: "Pilots" } });
  const owner = await createCitizenActor("owner");
  const otherCitizen = await createCitizenActor("otherCitizen");
  const [ownerWatcher, allOwnersWatcher, otherWatcher] = await Promise.all(
    ["ownerWatcher", "allOwnersWatcher", "otherWatcher"].map((handle) =>
      createClearedCitizen(handle, VIEWER_PERMISSIONS, [pilotRole.id]),
    ),
  );
  const notGranteeWatcher = await createClearedCitizen("notGranteeWatcher");
  const grant = await createShareGrantRow(
    owner.citizen!.id,
    { granteeKind: GranteeKind.role, granteeRoleIds: [pilotRole.id] },
    { startsAt: ONE_HOUR_AGO },
    [CapabilityId.PlayerStatus, CapabilityId.LogEntries],
  );
  await createWatchLease(ownerWatcher!.id, [owner.citizen!.id]);
  await createWatchLease(ownerWatcher!.id, []);
  await createWatchLease(allOwnersWatcher!.id, []);
  // The role of the grant does not name this viewer
  await createWatchLease(notGranteeWatcher.id, [owner.citizen!.id]);
  // A lease of a different owner, an expired lease, a lease of a capability without the grant, the lease of a feed consumer, and the own lease of the owner
  await createWatchLease(otherWatcher!.id, [otherCitizen.citizen!.id]);
  await createWatchLease(otherWatcher!.id, [owner.citizen!.id], {
    expiresAt: TEST_NOW,
  });
  await createWatchLease(otherWatcher!.id, [owner.citizen!.id], {
    capabilityId: CapabilityId.WalletBalance,
  });
  await createWatchLease(otherWatcher!.id, [owner.citizen!.id], {
    capabilityId: CapabilityId.LogEntries,
  });
  await createWatchLease(owner.citizen!.id, []);
  const { context, auditEvents, publishedRealtimeEvents } =
    createTestApplicationContext();

  await expect(
    revokeShareGrant(context, otherCitizen, { grant_id: grant.id }),
  ).rejects.toThrow(new NotFoundError(ShareGrantErrorMessage.GrantNotFound));

  await expect(
    revokeShareGrant(context, owner, { grant_id: grant.id }),
  ).resolves.toEqual({ id: grant.id, revokedAt: TEST_NOW, isChanged: true });
  await expect(
    revokeShareGrant(
      createTestApplicationContext({ now: IN_ONE_HOUR }).context,
      owner,
      { grant_id: grant.id },
    ),
  ).resolves.toEqual({ id: grant.id, revokedAt: TEST_NOW, isChanged: false });

  await expect(
    prisma.shareGrant.findUniqueOrThrow({
      where: { id: grant.id },
      select: { revokedAt: true, revokedById: true },
    }),
  ).resolves.toEqual({ revokedAt: TEST_NOW, revokedById: owner.citizen!.id });
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED,
      data: { grantId: grant.id, ownerCitizenId: owner.citizen!.id },
      createdById: owner.userId,
    },
  ]);
  expect(sortByCitizenId(publishedRealtimeEvents)).toEqual(
    toAccessChangedEvents([ownerWatcher!.id, allOwnersWatcher!.id]),
  );
});

test("tells only the citizen of a grant to a citizen, and only the members of the event of a grant to the event participants", async () => {
  const owner = await createCitizenActor("owner");
  const [grantee, member, outsider] = await Promise.all(
    ["grantee", "member", "outsider"].map((handle) =>
      createClearedCitizen(handle),
    ),
  );
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Operation",
      startTime: TEST_NOW,
      ...eventAccessData({ ownerId: owner.citizen!.id }),
      participants: {
        create: { source: EventSource.APP, citizenId: member!.id },
      },
    },
  });
  const createStateGrant = (grantee: ShareGrantRowGrantee) =>
    createShareGrantRow(owner.citizen!.id, grantee, undefined, [
      CapabilityId.PlayerStatus,
    ]);
  const citizenGrant = await createStateGrant(toCitizenGrantee(grantee!.id));
  const eventGrant = await createStateGrant({
    granteeKind: GranteeKind.event_participants,
    granteeEventId: event.id,
  });
  for (const viewer of [grantee!, member!, outsider!])
    await createWatchLease(viewer.id, [owner.citizen!.id]);
  const { context, publishedRealtimeEvents } = createTestApplicationContext();

  await createShareGrant(context, owner, {
    grantee: { kind: GranteeKind.citizen, citizen_id: grantee!.id },
    capability_ids: [CapabilityId.PlayerStatus],
    operation: GrantOperation.Read,
    validity: {
      kind: ShareGrantValidityKind.Preset,
      preset: GrantValidityPreset.OneHour,
    },
  });
  expect(publishedRealtimeEvents).toEqual(toAccessChangedEvents([grantee!.id]));

  publishedRealtimeEvents.length = 0;
  await revokeShareGrant(context, owner, { grant_id: citizenGrant.id });
  expect(publishedRealtimeEvents).toEqual(toAccessChangedEvents([grantee!.id]));

  publishedRealtimeEvents.length = 0;
  await revokeShareGrant(context, owner, { grant_id: eventGrant.id });
  expect(publishedRealtimeEvents).toEqual(toAccessChangedEvents([member!.id]));
});

test("revokes a grant when the event to the watching grantees fails", async () => {
  const owner = await createCitizenActor("owner");
  const viewer = await createClearedCitizen("viewer");
  const grant = await createShareGrantRow(
    owner.citizen!.id,
    EVERYONE_GRANTEE,
    undefined,
    [CapabilityId.PlayerStatus],
  );
  await createWatchLease(viewer.id, [owner.citizen!.id]);
  const logError = vi.fn();
  const { context, auditEvents } = createTestApplicationContext({
    realtime: {
      terminateUserConnections: async () => undefined,
      publishToCitizens: async () => {
        throw new Error("The realtime server is not available");
      },
    },
    log: { info: () => undefined, warn: () => undefined, error: logError },
  });

  await expect(
    revokeShareGrant(context, owner, { grant_id: grant.id }),
  ).resolves.toEqual({ id: grant.id, revokedAt: TEST_NOW, isChanged: true });
  expect(auditEvents).toHaveLength(1);
  expect(logError).toHaveBeenCalledWith(
    "Failed to signal the change of a grant",
    { error: new Error("The realtime server is not available") },
  );
});

test("lists the own grants that are not revoked and did not end, also without the permission", async () => {
  const owner = await createCitizenActor("owner");
  const otherOwner = await createCitizenActor("otherOwner");
  const validGrant = await createShareGrantRow(
    owner.citizen!.id,
    EVERYONE_GRANTEE,
    { startsAt: ONE_HOUR_AGO, endsAt: IN_ONE_HOUR },
  );
  const futureGrant = await createShareGrantRow(
    owner.citizen!.id,
    EVERYONE_GRANTEE,
    { startsAt: IN_ONE_HOUR },
  );
  await createShareGrantRow(owner.citizen!.id, EVERYONE_GRANTEE, {
    startsAt: TWO_HOURS_AGO,
    revokedAt: ONE_HOUR_AGO,
  });
  await createShareGrantRow(owner.citizen!.id, EVERYONE_GRANTEE, {
    startsAt: TWO_HOURS_AGO,
    endsAt: TEST_NOW,
  });
  await createShareGrantRow(otherOwner.citizen!.id, EVERYONE_GRANTEE);
  const { context } = createTestApplicationContext();
  // An owner who lost the permission can still see and end the own grants
  const ownerWithoutPermission = createTestActor({
    userId: owner.userId,
    citizen: owner.citizen,
    permissionStrings: ["login;manage"],
  });

  const { grants } = await listOwnShareGrants(context, ownerWithoutPermission);

  expect(grants.map((grant) => grant.id).toSorted()).toEqual(
    [validGrant.id, futureGrant.id].toSorted(),
  );
  // The grants are personal: an admin who assumes the owner does not see them
  await expect(
    listOwnShareGrants(
      context,
      createTestActor({
        userId: owner.userId,
        citizen: owner.citizen,
        permissionStrings: VIEWER_PERMISSIONS,
        assumedByAdminId: "admin-user",
      }),
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.AssumedUser),
  );
});

test("keeps a grant until its last role is deleted", async () => {
  const [pilotRole, medicRole] = await Promise.all(
    ["Pilots", "Medics"].map((name) => prisma.role.create({ data: { name } })),
  );
  const owner = await createCitizenActor("owner", OWNER_PERMISSIONS);
  const viewer = await createCitizenActor("viewer", VIEWER_PERMISSIONS, [
    medicRole!.id,
  ]);
  await createShareGrantRow(owner.citizen!.id, {
    granteeKind: GranteeKind.role,
    granteeRoleIds: [pilotRole!.id, medicRole!.id],
  });
  const { context } = createTestApplicationContext();
  const listOwners = async () =>
    (
      await listOwnersOfViewer(context, viewer, {
        capabilityIds: [CapabilityId.LogEntries],
      })
    ).owners.map(({ citizen }) => citizen.handle);

  await prisma.role.delete({ where: { id: pilotRole!.id } });
  await expect(listOwners()).resolves.toEqual(["owner"]);
  await expect(listOwnShareGrants(context, owner)).resolves.toMatchObject({
    grants: [
      {
        grantee: {
          kind: GranteeKind.role,
          roles: [{ id: medicRole!.id, name: "Medics" }],
        },
      },
    ],
  });

  await prisma.role.delete({ where: { id: medicRole!.id } });
  await expect(listOwners()).resolves.toEqual([]);
  await expect(listOwnShareGrants(context, owner)).resolves.toEqual({
    grants: [],
  });
});

/** The handle of each listed owner, with its capabilities and actions */
const summarizeOwners = ({ owners }: OwnersOfViewer) =>
  owners.map(({ citizen, grantsByCapabilityId, actionNames }) => [
    citizen.handle,
    [...grantsByCapabilityId.keys()],
    actionNames,
  ]);

test("lists the other owners that share with the viewer now, with the grants of each capability", async () => {
  const role = await prisma.role.create({ data: { name: "Pilots" } });
  const viewer = await createCitizenActor("viewer", VIEWER_PERMISSIONS, [
    role.id,
  ]);
  const [
    citizenOwner,
    roleOwner,
    everyoneOwner,
    historyOwner,
    revokedOwner,
    walletOwner,
  ] = await Promise.all(
    [
      "citizenOwner",
      "roleOwner",
      "everyoneOwner",
      "historyOwner",
      "revokedOwner",
      "walletOwner",
    ].map(async (handle) => (await createCitizenActor(handle)).citizen!.id),
  );
  const viewerGrantee = toCitizenGrantee(viewer.citizen!.id);
  await createShareGrantRow(citizenOwner!, viewerGrantee, {
    startsAt: TWO_HOURS_AGO,
  });
  await createShareGrantRow(
    citizenOwner!,
    viewerGrantee,
    { startsAt: TWO_HOURS_AGO },
    [CapabilityId.WalletBalance],
  );
  await createShareGrantRow(
    roleOwner!,
    { granteeKind: GranteeKind.role, granteeRoleIds: [role.id] },
    { startsAt: ONE_HOUR_AGO, endsAt: IN_ONE_HOUR },
  );
  await createShareGrantRow(everyoneOwner!, EVERYONE_GRANTEE);
  await createHistoryGrantRow(everyoneOwner!, EVERYONE_GRANTEE);
  await createHistoryGrantRow(historyOwner!, viewerGrantee);
  await createShareGrantRow(revokedOwner!, viewerGrantee, {
    startsAt: ONE_HOUR_AGO,
    revokedAt: TEST_NOW,
  });
  await createHistoryGrantRow(walletOwner!, viewerGrantee, undefined, [
    CapabilityId.WalletBalance,
  ]);
  const { context } = createTestApplicationContext();

  await expect(
    listOwnersOfViewer(context, viewer, {
      capabilityIds: [CapabilityId.LogEntries],
    }),
  ).resolves.toEqual({
    viewer: { id: viewer.citizen!.id, handle: "viewer" },
    owners: [
      {
        citizen: { id: citizenOwner, handle: "citizenOwner" },
        grantsByCapabilityId: new Map([
          [
            CapabilityId.LogEntries,
            {
              liveTimeRange: { start: TWO_HOURS_AGO, end: null },
              hasHistory: false,
            },
          ],
        ]),
        actionNames: [],
      },
      {
        citizen: { id: everyoneOwner, handle: "everyoneOwner" },
        grantsByCapabilityId: new Map([
          [
            CapabilityId.LogEntries,
            {
              liveTimeRange: { start: ONE_HOUR_AGO, end: null },
              hasHistory: true,
            },
          ],
        ]),
        actionNames: [],
      },
      {
        citizen: { id: historyOwner, handle: "historyOwner" },
        grantsByCapabilityId: new Map([
          [CapabilityId.LogEntries, { liveTimeRange: null, hasHistory: true }],
        ]),
        actionNames: [],
      },
      {
        citizen: { id: roleOwner, handle: "roleOwner" },
        grantsByCapabilityId: new Map([
          [
            CapabilityId.LogEntries,
            {
              liveTimeRange: { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
              hasHistory: false,
            },
          ],
        ]),
        actionNames: [],
      },
    ],
    hasMoreOwners: false,
  });
  // Only a live grant lists an owner, but the data has all grants
  await expect(
    listOwnersOfViewer(context, viewer, {
      capabilityIds: [CapabilityId.LogEntries, CapabilityId.WalletBalance],
      isLiveOnly: true,
    }).then(summarizeOwners),
  ).resolves.toEqual([
    ["citizenOwner", [CapabilityId.LogEntries, CapabilityId.WalletBalance], []],
    ["everyoneOwner", [CapabilityId.LogEntries], []],
    ["roleOwner", [CapabilityId.LogEntries], []],
  ]);
  // A grant on a capability that does not list an owner only adds to the data of a listed owner
  await expect(
    listOwnersOfViewer(context, viewer, {
      capabilityIds: [CapabilityId.WalletBalance, CapabilityId.LogEntries],
      listingCapabilityIds: [CapabilityId.WalletBalance],
    }).then(summarizeOwners),
  ).resolves.toEqual([
    ["citizenOwner", [CapabilityId.WalletBalance, CapabilityId.LogEntries], []],
    ["walletOwner", [CapabilityId.WalletBalance], []],
  ]);

  const withoutRemoteControlProgramUse = createTestActor({
    userId: viewer.userId,
    citizen: viewer.citizen,
    permissionStrings: ["login;manage", "logAnalyzer;read"],
    roleIds: [role.id],
  });
  await expect(
    listOwnersOfViewer(context, withoutRemoteControlProgramUse, {
      capabilityIds: [CapabilityId.LogEntries],
    }),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
});

test("lists the other owners whose actions the viewer can request now, with the actions of their grants", async () => {
  const role = await prisma.role.create({ data: { name: "Pilots" } });
  const viewer = await createCitizenActor("viewer", VIEWER_PERMISSIONS, [
    role.id,
  ]);
  const otherCitizen = await createCitizenActor("otherCitizen");
  const owners = await Promise.all(
    [
      "citizenOwner",
      "roleOwner",
      "everyoneOwner",
      "liveOwner",
      "otherGranteeOwner",
      "revokedOwner",
      "endedOwner",
      "futureOwner",
      "deletedOwner",
    ].map((handle) => createCitizenActor(handle)),
  );
  const [
    citizenOwner,
    roleOwner,
    everyoneOwner,
    liveOwner,
    otherGranteeOwner,
    revokedOwner,
    endedOwner,
    futureOwner,
    deletedOwner,
  ] = owners.map((owner) => owner.citizen!.id);
  const createRequestGrantRow = (
    ownerId: string,
    grantee: ShareGrantRowGrantee,
    validity: Parameters<typeof createShareGrantRow>[2] = {
      startsAt: ONE_HOUR_AGO,
    },
    actionNames?: Parameters<typeof createShareGrantRow>[5],
  ) =>
    createShareGrantRow(
      ownerId,
      grantee,
      validity,
      [CapabilityId.GameActions],
      GrantOperation.Request,
      actionNames,
    );

  // The two grants of one owner give their actions together
  await createRequestGrantRow(
    citizenOwner!,
    toCitizenGrantee(viewer.citizen!.id),
    { startsAt: TWO_HOURS_AGO, endsAt: IN_ONE_HOUR },
    ["v_self_destruct", "mobiglas"],
  );
  await createRequestGrantRow(
    citizenOwner!,
    { granteeKind: GranteeKind.role, granteeRoleIds: [role.id] },
    { startsAt: ONE_HOUR_AGO },
    ["v_lights_on", "mobiglas"],
  );
  await createRequestGrantRow(roleOwner!, {
    granteeKind: GranteeKind.role,
    granteeRoleIds: [role.id],
  });
  await createRequestGrantRow(everyoneOwner!, EVERYONE_GRANTEE);
  // A live grant gives the data, not the actions
  await createShareGrantRow(
    liveOwner!,
    toCitizenGrantee(viewer.citizen!.id),
    { startsAt: ONE_HOUR_AGO },
    [CapabilityId.PlayerStatus],
  );
  await createRequestGrantRow(
    otherGranteeOwner!,
    toCitizenGrantee(otherCitizen.citizen!.id),
  );
  await createRequestGrantRow(
    revokedOwner!,
    toCitizenGrantee(viewer.citizen!.id),
    { startsAt: ONE_HOUR_AGO, revokedAt: TEST_NOW },
  );
  await createRequestGrantRow(
    endedOwner!,
    toCitizenGrantee(viewer.citizen!.id),
    { startsAt: TWO_HOURS_AGO, endsAt: ONE_HOUR_AGO },
  );
  await createRequestGrantRow(
    futureOwner!,
    toCitizenGrantee(viewer.citizen!.id),
    { startsAt: IN_ONE_HOUR },
  );
  await createRequestGrantRow(
    deletedOwner!,
    toCitizenGrantee(viewer.citizen!.id),
  );
  // A deleted citizen keeps no login
  await prisma.citizen.update({
    where: { id: deletedOwner },
    data: { deletedAt: TEST_NOW, userId: null },
  });
  const { context } = createTestApplicationContext();
  const input = {
    capabilityIds: [CapabilityId.PlayerStatus],
    actionCapabilityId: CapabilityId.GameActions,
  } as const;

  await expect(
    listOwnersOfViewer(context, viewer, input).then(summarizeOwners),
  ).resolves.toEqual([
    // In the order of the game
    ["citizenOwner", [], ["v_lights_on", "mobiglas", "v_self_destruct"]],
    ["everyoneOwner", [], GAME_ACTION_NAMES],
    ["liveOwner", [CapabilityId.PlayerStatus], []],
    ["roleOwner", [], GAME_ACTION_NAMES],
  ]);
  // The grant to everyone also names the owner of the grant to a different citizen
  await expect(
    listOwnersOfViewer(context, otherCitizen, input).then(summarizeOwners),
  ).resolves.toEqual([
    ["everyoneOwner", [], GAME_ACTION_NAMES],
    ["otherGranteeOwner", [], GAME_ACTION_NAMES],
  ]);

  const withoutRemoteControlProgramUse = createTestActor({
    userId: viewer.userId,
    citizen: viewer.citizen,
    permissionStrings: ["login;manage"],
    roleIds: [role.id],
  });
  await expect(
    listOwnersOfViewer(context, withoutRemoteControlProgramUse, input),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
  // Admin mode replaces the permission, but not a grant (decision 4)
  await expect(
    listOwnersOfViewer(
      context,
      createTestActor({
        userId: otherCitizen.userId,
        citizen: otherCitizen.citizen,
        permissionStrings: ["login;manage"],
        adminMode: true,
      }),
      input,
    ).then(summarizeOwners),
  ).resolves.toEqual([
    ["everyoneOwner", [], GAME_ACTION_NAMES],
    ["otherGranteeOwner", [], GAME_ACTION_NAMES],
  ]);

  const { context: turnedOffContext } = createTestApplicationContext({
    isRemoteControlProgramTurnedOff: async () => true,
  });
  await expect(
    listOwnersOfViewer(turnedOffContext, viewer, input),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff),
  );
});

test("creates a live grant to the members of an own event until its end, and lists the events of the owner", async () => {
  const owner = await createCitizenActor("owner", [
    ...VIEWER_PERMISSIONS,
    "event;read",
  ]);
  const otherCitizen = await createCitizenActor("otherCitizen");
  const ownerId = owner.citizen!.id;
  const createEvent = (
    name: string,
    startTime: Date,
    endTime: Date | null,
    data: Partial<Prisma.EventUncheckedCreateInput> = {},
  ) =>
    prisma.event.create({
      data: {
        source: EventSource.APP,
        name,
        startTime,
        endTime,
        ...eventAccessData({ ownerId: otherCitizen.citizen!.id }),
        ...data,
      },
    });
  const participation = (cancelledAt: Date | null = null) => ({
    participants: {
      create: { source: EventSource.APP, citizenId: ownerId, cancelledAt },
    },
  });
  const tomorrow = getTimeAfterNow(DAY_MILLISECONDS);
  const organizedEvent = await createEvent(
    "Organized",
    tomorrow,
    getTimeAfterNow(DAY_MILLISECONDS + 2 * HOUR_MILLISECONDS),
    eventAccessData({ ownerId }),
  );
  // Without an end, the event ends 4 hours after its start
  const runningEvent = await createEvent(
    "Running",
    TWO_HOURS_AGO,
    null,
    participation(),
  );
  const managedEvent = await createEvent(
    "Managed",
    getTimeAfterNow(2 * DAY_MILLISECONDS),
    null,
    eventAccessData({
      ownerId: otherCitizen.citizen!.id,
      managerIds: [ownerId],
    }),
  );
  const endedEvent = await createEvent(
    "Ended",
    getTimeBeforeNow(5 * HOUR_MILLISECONDS),
    null,
    participation(),
  );
  const deletedEvent = await createEvent("Deleted", tomorrow, null, {
    ...eventAccessData({ ownerId }),
    deletedAt: TEST_NOW,
  });
  const otherEvent = await createEvent("Other", tomorrow, null);
  const cancelledEvent = await createEvent(
    "Cancelled",
    tomorrow,
    null,
    participation(ONE_HOUR_AGO),
  );
  // The owner takes part, but has none of the roles that can see the event
  const restrictedEvent = await createEvent("Restricted", tomorrow, null, {
    ...participation(),
    ...eventAccessData({ ownerId: otherCitizen.citizen!.id, isPublic: false }),
  });
  const { context, auditEvents } = createTestApplicationContext();
  const toEventInput = (
    eventId: string,
    preset = GrantValidityPreset.EventEnd,
  ): CreateShareGrantInput => ({
    grantee: {
      kind: GranteeKind.event_participants,
      event_id: eventId,
      excluded_citizen_ids: [],
    },
    capability_ids: [CapabilityId.PlayerStatus],
    operation: GrantOperation.Read,
    validity: { kind: ShareGrantValidityKind.Preset, preset },
  });

  await expect(listShareableEvents(context, owner)).resolves.toEqual({
    events: [runningEvent, organizedEvent, managedEvent].map(
      ({ id, name, startTime }) => ({ id, name, startTime }),
    ),
  });

  const grant = await createShareGrant(
    context,
    owner,
    toEventInput(organizedEvent.id),
  );
  expect(grant).toMatchObject({
    grantee: {
      kind: GranteeKind.event_participants,
      event: { id: organizedEvent.id, name: "Organized", startTime: tomorrow },
    },
    operation: GrantOperation.Read,
    startsAt: TEST_NOW,
    endsAt: organizedEvent.endTime,
  });
  await expect(
    createShareGrant(context, owner, toEventInput(runningEvent.id)),
  ).resolves.toMatchObject({
    startsAt: TEST_NOW,
    endsAt: getTimeAfterNow(2 * HOUR_MILLISECONDS),
  });
  await expect(
    createShareGrant(
      context,
      owner,
      toEventInput(managedEvent.id, GrantValidityPreset.OneHour),
    ),
  ).resolves.toMatchObject({ startsAt: TEST_NOW, endsAt: IN_ONE_HOUR });
  expect(auditEvents[0]).toEqual({
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5,
    data: {
      grantId: grant.id,
      ownerCitizenId: ownerId,
      granteeKind: GranteeKind.event_participants,
      granteeCitizenId: null,
      granteeRoleIds: [],
      granteeEventId: organizedEvent.id,
      excludedCitizenIds: [],
      capabilityIds: [CapabilityId.PlayerStatus],
      operations: [GrantOperation.Read],
      actionNames: [],
      startsAt: TEST_NOW,
      endsAt: organizedEvent.endTime,
    },
    createdById: owner.userId,
  });

  for (const event of [
    deletedEvent,
    otherEvent,
    cancelledEvent,
    restrictedEvent,
  ])
    await expect(
      createShareGrant(context, owner, toEventInput(event.id)),
    ).rejects.toThrow(
      new ValidationError(ShareGrantErrorMessage.GranteeEventNotFound),
    );
  await expect(
    createShareGrant(context, owner, toEventInput(endedEvent.id)),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.GranteeEventEnded),
  );
  // The members of an event change, and a history grant has no end
  await expect(
    createShareGrant(context, owner, {
      grantee: {
        kind: GranteeKind.event_participants,
        event_id: organizedEvent.id,
        excluded_citizen_ids: [],
      },
      capability_ids: [CapabilityId.PlayerStatus],
      operation: GrantOperation.ReadHistory,
    }),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.GranteeKindNeedsLiveGrant),
  );
  await expect(
    createShareGrant(context, owner, {
      ...toEventInput(organizedEvent.id),
      grantee: { kind: GranteeKind.everyone, excluded_citizen_ids: [] },
    }),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.ValidityPresetNeedsEvent),
  );
  // Without `event;read`, the owner can select no event
  const ownerWithoutEventRead = createTestActor({
    userId: owner.userId,
    citizen: owner.citizen,
    permissionStrings: VIEWER_PERMISSIONS,
  });
  await expect(
    listShareableEvents(context, ownerWithoutEventRead),
  ).resolves.toEqual({ events: [] });
  await expect(
    createShareGrant(
      context,
      ownerWithoutEventRead,
      toEventInput(managedEvent.id),
    ),
  ).rejects.toThrow(
    new ValidationError(ShareGrantErrorMessage.GranteeEventNotFound),
  );
  expect(auditEvents).toHaveLength(3);

  // A deleted event gives no access, thus its grant is not active
  await prisma.event.update({
    where: { id: organizedEvent.id },
    data: { deletedAt: TEST_NOW },
  });
  const { grants } = await listOwnShareGrants(context, owner);
  expect(grants.map(({ grantee }) => grantee)).toEqual(
    [managedEvent, runningEvent].map(({ id, name, startTime }) => ({
      kind: GranteeKind.event_participants,
      event: { id, name, startTime },
      excludedCitizens: [],
    })),
  );

  // The hard deletion of an event deletes its grants
  await prisma.event.delete({ where: { id: managedEvent.id } });
  await expect(
    prisma.shareGrant.count({ where: { granteeEventId: managedEvent.id } }),
  ).resolves.toBe(0);
});
