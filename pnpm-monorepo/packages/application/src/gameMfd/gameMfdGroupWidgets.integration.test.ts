import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  GAME_SESSION_CAPABILITY,
  GameSessionState,
  GrantOperation,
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
