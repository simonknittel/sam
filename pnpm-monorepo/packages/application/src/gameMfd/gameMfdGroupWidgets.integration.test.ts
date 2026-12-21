import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  GAME_SESSION_CAPABILITY,
  GameSessionState,
  GrantOperation,
  LIVE_UPDATE_INTERVALS,
  StateReadAccess,
  WatchLeaseRenewal,
  type StateValue,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { createTestRelayService } from "../../test/relayService.js";
import {
  createCitizenActor,
  createClearedCitizen,
  createCurrentStateRow,
  createHistoryGrantRow,
  createShareGrantRow,
  GAME_SESSION_VALUE,
  getTimeBeforeNow,
  MINUTE_MILLISECONDS,
  toCitizenGrantee,
} from "../../test/remoteControlProgram.js";
import { ForbiddenError } from "../errors.js";
import { RemoteControlProgramErrorMessage } from "../remoteControlProgram/index.js";
import { listGameMfdGroupCandidates } from "./listGameMfdGroupCandidates.js";
import {
  watchGameMfdGroupStates,
  watchGameMfdGroupStatesInputSchema,
} from "./watchGameMfdGroupStates.js";

/** The Game MFD has no permission of its own */
const USE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const VIEWER_SHARD = "pub_euw1b_10000000_001";

const createGameSession = (
  state: GameSessionState,
  shard: string,
): StateValue => ({
  capability_id: CapabilityId.GameSession,
  capability_version: GAME_SESSION_CAPABILITY.version,
  value: {
    ...GAME_SESSION_VALUE,
    state,
    debug: { ...GAME_SESSION_VALUE.debug!, shard },
  },
});

beforeEach(async () => {
  await truncateAllTables();
});

test("the candidates are the citizens who share a state of the friend list live, with the actions of their grants and the flags of their stored states", async () => {
  const viewer = await createCitizenActor("viewer", USE_PERMISSIONS);
  const handles = [
    "actionsOnly",
    "historyOnly",
    "mainMenu",
    "offline",
    "otherShard",
    "sameShard",
  ] as const;
  const owners = await Promise.all(
    handles.map((handle) => createClearedCitizen(handle, USE_PERMISSIONS)),
  );
  const getOwner = (handle: (typeof handles)[number]) => {
    const { id } = owners[handles.indexOf(handle)]!;
    return { id, handle };
  };
  const viewerGrantee = toCitizenGrantee(viewer.citizen!.id);

  for (const handle of [
    "mainMenu",
    "offline",
    "otherShard",
    "sameShard",
  ] as const)
    await createShareGrantRow(getOwner(handle).id, viewerGrantee, undefined, [
      CapabilityId.GameSession,
    ]);
  await createHistoryGrantRow(
    getOwner("historyOnly").id,
    viewerGrantee,
    undefined,
    [CapabilityId.GameSession],
  );
  // A grant for actions alone does not list a citizen
  for (const handle of ["actionsOnly", "sameShard"] as const)
    await createShareGrantRow(
      getOwner(handle).id,
      viewerGrantee,
      undefined,
      [CapabilityId.GameActions],
      GrantOperation.Request,
      ["v_lights", "v_lights_on"],
    );

  const { InGame, FrontEnd, Loading } = GameSessionState;
  for (const [citizenId, gameSession, receivedAt] of [
    [viewer.citizen!.id, createGameSession(InGame, VIEWER_SHARD), TEST_NOW],
    [
      getOwner("sameShard").id,
      createGameSession(InGame, VIEWER_SHARD),
      TEST_NOW,
    ],
    [
      getOwner("otherShard").id,
      createGameSession(InGame, "pub_use1b_10000000_002"),
      TEST_NOW,
    ],
    // The last shard of the main menu is no longer correct
    [
      getOwner("mainMenu").id,
      createGameSession(FrontEnd, VIEWER_SHARD),
      TEST_NOW,
    ],
    [
      getOwner("offline").id,
      createGameSession(InGame, VIEWER_SHARD),
      getTimeBeforeNow(MINUTE_MILLISECONDS),
    ],
    [
      getOwner("historyOnly").id,
      createGameSession(InGame, VIEWER_SHARD),
      TEST_NOW,
    ],
  ] as const)
    await createCurrentStateRow(citizenId, gameSession, receivedAt);
  // A lease would start the live lane of each candidate
  const { context } = createTestApplicationContext({
    relay: createTestRelayService().relay,
  });

  await expect(listGameMfdGroupCandidates(context, viewer)).resolves.toEqual({
    candidates: [
      {
        citizen: getOwner("mainMenu"),
        actionNames: [],
        isOnline: true,
        isOnSameShard: false,
      },
      {
        citizen: getOwner("offline"),
        actionNames: [],
        isOnline: false,
        isOnSameShard: false,
      },
      {
        citizen: getOwner("otherShard"),
        actionNames: [],
        isOnline: true,
        isOnSameShard: false,
      },
      {
        citizen: getOwner("sameShard"),
        actionNames: ["v_lights", "v_lights_on"],
        isOnline: true,
        isOnSameShard: true,
      },
    ],
    hasMoreCandidates: false,
    hasViewerShard: true,
  });
  await expect(prisma.remoteControlProgramWatchLease.count()).resolves.toBe(0);

  await prisma.remoteControlProgramCurrentState.updateMany({
    where: { ownerId: viewer.citizen!.id },
    data: { value: createGameSession(Loading, VIEWER_SHARD).value },
  });
  const withoutViewerShard = await listGameMfdGroupCandidates(context, viewer);
  expect(withoutViewerShard.hasViewerShard).toBe(false);
  expect(
    withoutViewerShard.candidates.filter(({ isOnSameShard }) => isOnSameShard),
  ).toEqual([]);

  await expect(
    listGameMfdGroupCandidates(
      context,
      createTestActor({
        userId: viewer.userId,
        citizen: viewer.citizen,
        permissionStrings: ["login;manage"],
      }),
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
});

test("the group watch gives no state of an owner without a grant, and its leases have the fast interval", async () => {
  const viewer = await createCitizenActor("viewer", USE_PERMISSIONS);
  const [sharing, notSharing] = await Promise.all(
    ["sharing", "notSharing"].map((handle) =>
      createClearedCitizen(handle, USE_PERMISSIONS),
    ),
  );
  const ownerCitizenIds = [sharing!.id, notSharing!.id];
  await createShareGrantRow(
    sharing!.id,
    toCitizenGrantee(viewer.citizen!.id),
    undefined,
    [CapabilityId.GameSession],
  );
  for (const ownerCitizenId of ownerCitizenIds)
    await createCurrentStateRow(
      ownerCitizenId,
      createGameSession(GameSessionState.InGame, VIEWER_SHARD),
      TEST_NOW,
    );
  const capabilityIds = [CapabilityId.GameSession, CapabilityId.PlayerStatus];
  const { context } = createTestApplicationContext({
    relay: createTestRelayService().relay,
  });

  const { renewal, states } = await watchGameMfdGroupStates(
    context,
    viewer,
    watchGameMfdGroupStatesInputSchema.parse({
      consumer_id: crypto.randomUUID(),
      owner_citizen_ids: ownerCitizenIds,
      capability_ids: capabilityIds,
      renew_lease: true,
    }),
  );

  expect(renewal.status).toBe(WatchLeaseRenewal.Renewed);
  expect(
    states.map(({ ownerId, capabilityId, access, state }) => ({
      ownerId,
      capabilityId,
      access,
      hasState: state !== null,
    })),
  ).toEqual([
    {
      ownerId: sharing!.id,
      capabilityId: CapabilityId.GameSession,
      access: StateReadAccess.Granted,
      hasState: true,
    },
    {
      ownerId: sharing!.id,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.NotShared,
      hasState: false,
    },
    ...capabilityIds.map((capabilityId) => ({
      ownerId: notSharing!.id,
      capabilityId,
      access: StateReadAccess.NotShared,
      hasState: false,
    })),
  ]);
  await expect(
    prisma.remoteControlProgramWatchLease.findMany({
      select: { capabilityId: true, updateIntervalMilliseconds: true },
      orderBy: { capabilityId: "asc" },
    }),
  ).resolves.toEqual(
    capabilityIds.map((capabilityId) => ({
      capabilityId,
      updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.fastMilliseconds,
    })),
  );
});
