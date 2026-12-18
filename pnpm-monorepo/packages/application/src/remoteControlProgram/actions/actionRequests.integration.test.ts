import { prisma } from "@sam-monorepo/database";
import { RemoteControlProgramRuntimeKind } from "@sam-monorepo/database/browser";
import {
  ActionRequesterKind,
  ActionResult,
  ActionResultReason,
  AuditEventType,
  CapabilityId,
  GAME_ACTIONS_CAPABILITY,
  GrantOperation,
  type AnnounceContent,
  type GameActionName,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { CLEARED_ADMIN_USER } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createTestRelayService,
  TEST_RELAY_RUNTIME_ID,
} from "../../../test/relayService.js";
import {
  createCitizenActor,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  GRPC_ACTIONS_ANNOUNCEMENT,
  GRPC_ANNOUNCEMENT,
  IN_ONE_HOUR,
  ONE_HOUR_AGO,
  toCitizenGrantee,
  TWO_HOURS_AGO,
} from "../../../test/remoteControlProgram.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../../errors.js";
import { ActionRequestErrorMessage } from "./actionRequestErrors.js";
import { listActionRequests } from "./listActionRequests.js";
import {
  ACTION_LOG_RATE_LIMIT,
  requestGameAction,
} from "./requestGameAction.js";

beforeEach(async () => {
  await truncateAllTables();
});

const LIGHTS_ON = {
  action_name: "v_lights_on",
  hold_milliseconds: null,
} as const;

const createRuntimeRow = (
  ownerId: string,
  announcement: AnnounceContent | null = GRPC_ACTIONS_ANNOUNCEMENT,
  leaseExpiresAt = IN_ONE_HOUR,
) =>
  prisma.remoteControlProgramRuntime.create({
    data: {
      runtimeId: crypto.randomUUID(),
      ownerId,
      kind: RemoteControlProgramRuntimeKind.desktop_companion,
      runtimeVersion: "1.0.0",
      announcement: announcement === null ? undefined : { ...announcement },
      connectedAt: ONE_HOUR_AGO,
      leaseExpiresAt,
    },
  });

/** By default for all actions */
const createActionGrantRow = (
  ownerId: string,
  granteeCitizenId: string,
  validity: { startsAt: Date; endsAt?: Date } = { startsAt: ONE_HOUR_AGO },
  actionNames?: readonly GameActionName[],
) =>
  createShareGrantRow(
    ownerId,
    toCitizenGrantee(granteeCitizenId),
    validity,
    [CapabilityId.GameActions],
    GrantOperation.Request,
    actionNames,
  );

test("sends the request of the owner and of a grantee through the relay service, and records each request in the action log and the audit log", async () => {
  const owner = await createCitizenActor("owner");
  const grantee = await createCitizenActor("grantee");
  await createRuntimeRow(owner.citizen!.id);
  await createActionGrantRow(owner.citizen!.id, grantee.citizen!.id);
  const { relay, actionRequests } = createTestRelayService();
  const { context, auditEvents } = createTestApplicationContext({ relay });

  const ownRequest = await requestGameAction(context, owner, {
    owner_citizen_id: owner.citizen!.id,
    ...LIGHTS_ON,
  });
  // A holdable action accepts a hold time
  const granteeRequest = await requestGameAction(
    context,
    grantee,
    {
      owner_citizen_id: owner.citizen!.id,
      action_name: "v_invoke_ping",
      hold_milliseconds: 500,
    },
    { requesterKind: ActionRequesterKind.AiAgent },
  );

  expect(ownRequest).toEqual({
    id: expect.any(String),
    requestId: expect.any(String),
    owner: { id: owner.citizen!.id, handle: "owner" },
    requester: { id: owner.citizen!.id, handle: "owner" },
    requesterKind: ActionRequesterKind.Person,
    runtimeId: TEST_RELAY_RUNTIME_ID,
    capabilityId: CapabilityId.GameActions,
    capabilityVersion: GAME_ACTIONS_CAPABILITY.version,
    actionName: "v_lights_on",
    holdMilliseconds: null,
    result: ActionResult.Applied,
    reason: null,
    requestedAt: TEST_NOW,
    completedAt: TEST_NOW,
  });
  expect(granteeRequest).toMatchObject({
    requester: { id: grantee.citizen!.id, handle: "grantee" },
    requesterKind: ActionRequesterKind.AiAgent,
    actionName: "v_invoke_ping",
    holdMilliseconds: 500,
    result: ActionResult.Applied,
  });
  expect(actionRequests).toEqual([
    {
      requestId: ownRequest.requestId,
      ownerCitizenId: owner.citizen!.id,
      requesterCitizenId: owner.citizen!.id,
      actionName: "v_lights_on",
      holdMilliseconds: null,
    },
    {
      requestId: granteeRequest.requestId,
      ownerCitizenId: owner.citizen!.id,
      requesterCitizenId: grantee.citizen!.id,
      actionName: "v_invoke_ping",
      holdMilliseconds: 500,
    },
  ]);
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED,
      data: {
        actionRequestId: ownRequest.id,
        requestId: ownRequest.requestId,
        ownerCitizenId: owner.citizen!.id,
        requesterCitizenId: owner.citizen!.id,
        requesterKind: ActionRequesterKind.Person,
        runtimeId: TEST_RELAY_RUNTIME_ID,
        capabilityId: CapabilityId.GameActions,
        capabilityVersion: GAME_ACTIONS_CAPABILITY.version,
        actionName: "v_lights_on",
        holdMilliseconds: null,
        result: ActionResult.Applied,
        reason: null,
        requestedAt: TEST_NOW,
        completedAt: TEST_NOW,
      },
      createdById: owner.userId,
    },
    expect.objectContaining({
      type: AuditEventType.REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED,
      data: expect.objectContaining({
        actionRequestId: granteeRequest.id,
        requesterCitizenId: grantee.citizen!.id,
        requesterKind: ActionRequesterKind.AiAgent,
      }),
      createdById: grantee.userId,
    }),
  ]);
});

test("refuses a request without the flag, the permission or a valid grant, and records the refusal without a call of the relay service", async () => {
  const owner = await createCitizenActor("owner");
  const otherOwner = await createCitizenActor("otherOwner");
  const withoutGrant = await createCitizenActor("withoutGrant");
  const withoutPermission = await createCitizenActor("withoutPermission", [
    "login;manage",
  ]);
  const endedGrantee = await createCitizenActor("endedGrantee");
  const futureGrantee = await createCitizenActor("futureGrantee");
  const liveGrantee = await createCitizenActor("liveGrantee");
  const otherOwnerGrantee = await createCitizenActor("otherOwnerGrantee");
  await createRuntimeRow(owner.citizen!.id);
  await createShareGrantRow(
    owner.citizen!.id,
    toCitizenGrantee(withoutPermission.citizen!.id),
    { startsAt: ONE_HOUR_AGO },
    [CapabilityId.GameActions],
    GrantOperation.Request,
  );
  await createActionGrantRow(owner.citizen!.id, endedGrantee.citizen!.id, {
    startsAt: TWO_HOURS_AGO,
    endsAt: ONE_HOUR_AGO,
  });
  await createActionGrantRow(owner.citizen!.id, futureGrantee.citizen!.id, {
    startsAt: IN_ONE_HOUR,
  });
  // A live grant on the action is no grant for actions
  await createShareGrantRow(
    owner.citizen!.id,
    toCitizenGrantee(liveGrantee.citizen!.id),
    { startsAt: ONE_HOUR_AGO },
    [CapabilityId.GameActions],
  );
  // A grant of a different owner
  await createActionGrantRow(
    otherOwner.citizen!.id,
    otherOwnerGrantee.citizen!.id,
  );
  // A grant for the states
  await createShareGrantRow(owner.citizen!.id, EVERYONE_GRANTEE);
  const { relay, actionRequests } = createTestRelayService();
  const { context, auditEvents } = createTestApplicationContext({ relay });
  const request = (actor: typeof owner) =>
    requestGameAction(context, actor, {
      owner_citizen_id: owner.citizen!.id,
      ...LIGHTS_ON,
    });
  const refused = (reason: ActionResultReason) => ({
    result: ActionResult.Refused,
    reason,
    runtimeId: null,
  });

  for (const requester of [
    withoutGrant,
    endedGrantee,
    futureGrantee,
    liveGrantee,
    otherOwnerGrantee,
  ])
    await expect(request(requester)).resolves.toMatchObject(
      refused(ActionResultReason.NoValidGrant),
    );
  await expect(request(withoutPermission)).resolves.toMatchObject(
    refused(ActionResultReason.PermissionMissing),
  );

  const { context: turnedOffContext } = createTestApplicationContext({
    relay,
    isRemoteControlProgramTurnedOff: async () => true,
  });
  await expect(
    requestGameAction(turnedOffContext, owner, {
      owner_citizen_id: owner.citizen!.id,
      ...LIGHTS_ON,
    }),
  ).resolves.toMatchObject(refused(ActionResultReason.ProgramTurnedOff));

  expect(actionRequests).toEqual([]);
  // The second context has the audit event of the request while the program is turned off
  expect(auditEvents).toHaveLength(6);
  await expect(
    prisma.remoteControlProgramActionRequest.count({
      where: { ownerId: owner.citizen!.id, result: ActionResult.Refused },
    }),
  ).resolves.toBe(7);
});

test("refuses an action that no valid grant of the requester names, and lets the owner request each action", async () => {
  const owner = await createCitizenActor("owner");
  const grantee = await createCitizenActor("grantee");
  await createRuntimeRow(owner.citizen!.id);
  await createActionGrantRow(
    owner.citizen!.id,
    grantee.citizen!.id,
    { startsAt: ONE_HOUR_AGO },
    ["v_lights_off"],
  );
  await createActionGrantRow(
    owner.citizen!.id,
    grantee.citizen!.id,
    { startsAt: ONE_HOUR_AGO },
    ["mobiglas"],
  );
  // A grant that ended gives its actions no more
  await createActionGrantRow(
    owner.citizen!.id,
    grantee.citizen!.id,
    { startsAt: TWO_HOURS_AGO, endsAt: ONE_HOUR_AGO },
    ["v_self_destruct"],
  );
  const { relay, actionRequests } = createTestRelayService();
  const { context, auditEvents } = createTestApplicationContext({ relay });
  const request = (actor: typeof owner, actionName: GameActionName) =>
    requestGameAction(context, actor, {
      owner_citizen_id: owner.citizen!.id,
      action_name: actionName,
      hold_milliseconds: null,
    });

  for (const actionName of ["v_lights_on", "v_self_destruct"] as const)
    await expect(request(grantee, actionName)).resolves.toMatchObject({
      actionName,
      result: ActionResult.Refused,
      reason: ActionResultReason.NoValidGrant,
      runtimeId: null,
    });
  // The two valid grants give their actions together
  for (const actionName of ["v_lights_off", "mobiglas"] as const)
    await expect(request(grantee, actionName)).resolves.toMatchObject({
      actionName,
      result: ActionResult.Applied,
    });
  // The owner needs no grant
  await expect(request(owner, "v_self_destruct")).resolves.toMatchObject({
    result: ActionResult.Applied,
  });

  expect(actionRequests.map(({ actionName }) => actionName)).toEqual([
    "v_lights_off",
    "mobiglas",
    "v_self_destruct",
  ]);
  // Each request, also a refused one, is in the action log and the audit log
  expect(auditEvents).toHaveLength(5);
  await expect(
    prisma.remoteControlProgramActionRequest.count({
      where: { ownerId: owner.citizen!.id, result: ActionResult.Refused },
    }),
  ).resolves.toBe(2);
});

test("lets admin mode replace the permission, but never a grant", async () => {
  const owner = await createCitizenActor("owner");
  await createRuntimeRow(owner.citizen!.id);
  const admin = await prisma.citizen.create({
    data: { handle: "admin", ...CLEARED_ADMIN_USER },
  });
  const adminActor = createTestActor({
    userId: admin.userId!,
    citizen: admin,
    adminMode: true,
  });
  await createRuntimeRow(admin.id);
  const { relay, actionRequests } = createTestRelayService();
  const { context } = createTestApplicationContext({ relay });

  await expect(
    requestGameAction(context, adminActor, {
      owner_citizen_id: owner.citizen!.id,
      ...LIGHTS_ON,
    }),
  ).resolves.toMatchObject({
    result: ActionResult.Refused,
    reason: ActionResultReason.NoValidGrant,
  });
  // The own game of the admin
  await expect(
    requestGameAction(context, adminActor, {
      owner_citizen_id: admin.id,
      ...LIGHTS_ON,
    }),
  ).resolves.toMatchObject({ result: ActionResult.Applied });
  expect(actionRequests).toHaveLength(1);
});

test("answers unavailable without a relay service, without a runtime with the action rule on, and when the relay service fails", async () => {
  const owner = await createCitizenActor("owner");
  const ownerWithoutRule = await createCitizenActor("ownerWithoutRule");
  const ownerWithExpiredLease = await createCitizenActor(
    "ownerWithExpiredLease",
  );
  const ownerWithoutAnnouncement = await createCitizenActor(
    "ownerWithoutAnnouncement",
  );
  await createRuntimeRow(owner.citizen!.id);
  // A desktop companion of protocol 5, or with the switch of the actions off
  await createRuntimeRow(ownerWithoutRule.citizen!.id, GRPC_ANNOUNCEMENT);
  await createRuntimeRow(
    ownerWithExpiredLease.citizen!.id,
    GRPC_ACTIONS_ANNOUNCEMENT,
    ONE_HOUR_AGO,
  );
  await createRuntimeRow(ownerWithoutAnnouncement.citizen!.id, null);
  const request = (
    context: ReturnType<typeof createTestApplicationContext>["context"],
    actor: typeof owner,
  ) =>
    requestGameAction(context, actor, {
      owner_citizen_id: actor.citizen!.id,
      ...LIGHTS_ON,
    });
  const unavailable = (reason: ActionResultReason) => ({
    result: ActionResult.Unavailable,
    reason,
    runtimeId: null,
  });

  const { context: withoutRelay } = createTestApplicationContext();
  await expect(request(withoutRelay, owner)).resolves.toMatchObject(
    unavailable(ActionResultReason.RelayUnavailable),
  );

  const { relay, actionRequests } = createTestRelayService();
  const { context } = createTestApplicationContext({ relay });
  for (const actor of [
    ownerWithoutRule,
    ownerWithExpiredLease,
    ownerWithoutAnnouncement,
  ])
    await expect(request(context, actor)).resolves.toMatchObject(
      unavailable(ActionResultReason.NoRuntime),
    );
  expect(actionRequests).toEqual([]);

  const { relay: failingRelay } = createTestRelayService({ fails: true });
  const { context: failingContext } = createTestApplicationContext({
    relay: failingRelay,
  });
  await expect(request(failingContext, owner)).resolves.toMatchObject(
    unavailable(ActionResultReason.RelayUnavailable),
  );
});

test("records the result and the reason of the relay service, and the reason of a runtime that is not known", async () => {
  const owner = await createCitizenActor("owner");
  await createRuntimeRow(owner.citizen!.id);

  for (const answer of [
    {
      result: ActionResult.Expired,
      reason: ActionResultReason.NoResult,
      runtimeId: TEST_RELAY_RUNTIME_ID,
    },
    {
      result: ActionResult.Failed,
      reason: "status_42",
      runtimeId: TEST_RELAY_RUNTIME_ID,
    },
    {
      result: ActionResult.Refused,
      reason: ActionResultReason.TooManyRequests,
      runtimeId: null,
    },
  ]) {
    const { relay } = createTestRelayService({ actionAnswer: answer });
    const { context } = createTestApplicationContext({ relay });

    await expect(
      requestGameAction(context, owner, {
        owner_citizen_id: owner.citizen!.id,
        ...LIGHTS_ON,
      }),
    ).resolves.toMatchObject(answer);
  }
});

test("refuses a hold time of an action that is not holdable, an unknown owner, and an actor without a citizen or an assumed actor", async () => {
  const owner = await createCitizenActor("owner");
  // A deleted citizen has no login
  const deletedOwner = await prisma.citizen.create({
    data: { handle: "deletedOwner", deletedAt: TEST_NOW },
  });
  const { relay } = createTestRelayService();
  const { context, auditEvents } = createTestApplicationContext({ relay });

  await expect(
    requestGameAction(context, owner, {
      owner_citizen_id: owner.citizen!.id,
      action_name: "v_lights_on",
      hold_milliseconds: 500,
    }),
  ).rejects.toThrow(
    new ValidationError(ActionRequestErrorMessage.HoldTimeNotAllowed),
  );
  for (const ownerCitizenId of [deletedOwner.id, "doesnotexist"])
    await expect(
      requestGameAction(context, owner, {
        owner_citizen_id: ownerCitizenId,
        ...LIGHTS_ON,
      }),
    ).rejects.toThrow(
      new NotFoundError(ActionRequestErrorMessage.OwnerNotFound),
    );
  await expect(
    requestGameAction(context, createTestActor({ userId: owner.userId }), {
      owner_citizen_id: owner.citizen!.id,
      ...LIGHTS_ON,
    }),
  ).rejects.toThrow(ForbiddenError);
  await expect(
    requestGameAction(
      context,
      createTestActor({
        userId: owner.userId,
        citizen: owner.citizen,
        permissionStrings: ["login;manage", "remoteControlProgram;use"],
        assumedByAdminId: "admin",
      }),
      { owner_citizen_id: owner.citizen!.id, ...LIGHTS_ON },
    ),
  ).rejects.toThrow(ForbiddenError);

  expect(auditEvents).toEqual([]);
  await expect(prisma.remoteControlProgramActionRequest.count()).resolves.toBe(
    0,
  );
});

test("lists all requests to the own runtimes for the owner, and only the own requests for a requester, the newest first in pages", async () => {
  const owner = await createCitizenActor("owner");
  const grantee = await createCitizenActor("grantee");
  const stranger = await createCitizenActor("stranger");
  await createRuntimeRow(owner.citizen!.id);
  await createActionGrantRow(owner.citizen!.id, grantee.citizen!.id);
  const { relay } = createTestRelayService();
  const request = (actor: typeof owner, minutes: number) =>
    requestGameAction(
      createTestApplicationContext({
        relay,
        now: new Date(TEST_NOW.getTime() + minutes * 60_000),
      }).context,
      actor,
      { owner_citizen_id: owner.citizen!.id, ...LIGHTS_ON },
    );
  const first = await request(owner, 1);
  const second = await request(grantee, 2);
  // Refused: also in the action log of the owner and the stranger
  const third = await request(stranger, 3);
  const { context } = createTestApplicationContext();
  const list = (actor: typeof owner, cursor?: string, limit = 25) =>
    listActionRequests(context, actor, {
      owner_citizen_id: owner.citizen!.id,
      limit,
      cursor,
    });

  await expect(list(owner)).resolves.toEqual({
    requests: [third, second, first],
    nextCursor: null,
  });
  await expect(list(grantee)).resolves.toEqual({
    requests: [second],
    nextCursor: null,
  });
  await expect(list(stranger)).resolves.toEqual({
    requests: [third],
    nextCursor: null,
  });

  const firstPage = await list(owner, undefined, 2);
  expect(firstPage).toEqual({
    requests: [third, second],
    nextCursor: expect.any(String),
  });
  await expect(list(owner, firstPage.nextCursor!, 2)).resolves.toEqual({
    requests: [first],
    nextCursor: null,
  });
  await expect(list(owner, "doesnotexist")).rejects.toThrow(ValidationError);

  // The deletion of the requester keeps the request in the action log of the owner
  await prisma.citizen.delete({ where: { id: grantee.citizen!.id } });
  await expect(list(owner)).resolves.toMatchObject({
    requests: [
      { id: third.id },
      { id: second.id, requester: null },
      { id: first.id },
    ],
  });
});

test("refuses a request over the limit of the action log with an error and without a row", async () => {
  const owner = await createCitizenActor("owner");
  const withoutGrant = await createCitizenActor("withoutGrant");
  const otherRequester = await createCitizenActor("otherRequester");
  const { relay } = createTestRelayService();
  const { context, auditEvents } = createTestApplicationContext({ relay });
  const request = (
    actor: typeof owner,
    requestContext: typeof context = context,
  ) =>
    requestGameAction(requestContext, actor, {
      owner_citizen_id: owner.citizen!.id,
      ...LIGHTS_ON,
    });

  // The app refuses these requests itself: the relay service never sees them
  for (let index = 0; index < ACTION_LOG_RATE_LIMIT.maximumRequests; index++)
    await expect(request(withoutGrant)).resolves.toMatchObject({
      result: ActionResult.Refused,
      reason: ActionResultReason.NoValidGrant,
    });
  await expect(request(withoutGrant)).rejects.toEqual(
    new ConflictError(ActionRequestErrorMessage.TooManyRequests),
  );
  expect(auditEvents).toHaveLength(ACTION_LOG_RATE_LIMIT.maximumRequests);
  await expect(
    prisma.remoteControlProgramActionRequest.count({
      where: { requesterId: withoutGrant.citizen!.id },
    }),
  ).resolves.toBe(ACTION_LOG_RATE_LIMIT.maximumRequests);

  // The limit is for each requester and owner
  await expect(request(otherRequester)).resolves.toMatchObject({
    result: ActionResult.Refused,
  });

  // After the window
  const { context: laterContext } = createTestApplicationContext({
    relay,
    now: new Date(
      TEST_NOW.getTime() + ACTION_LOG_RATE_LIMIT.windowMilliseconds + 1,
    ),
  });
  await expect(request(withoutGrant, laterContext)).resolves.toMatchObject({
    result: ActionResult.Refused,
  });
});
