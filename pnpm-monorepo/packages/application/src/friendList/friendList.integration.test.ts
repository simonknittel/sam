import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  GAME_SESSION_CAPABILITY,
  MAXIMUM_WATCHED_OWNERS,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  createCitizenActor,
  createHistoryGrantRow,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  GAME_SESSION_VALUE,
  getTimeBeforeNow,
  GRPC_FRAME_FIXTURES,
  MINUTE_MILLISECONDS,
  ONE_HOUR_AGO,
  toCitizenGrantee,
} from "../../test/remoteControlProgram.js";
import { ForbiddenError } from "../errors.js";
import { RemoteControlProgramErrorMessage } from "../remoteControlProgram/index.js";
import { listFriends } from "./listFriends.js";
import { watchFriendStatesInputSchema } from "./watchFriendStates.js";

/** The friend list has no permission of its own */
const FRIEND_LIST_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const createGameSessionRow = (ownerId: string, receivedAt: Date) =>
  prisma.remoteControlProgramCurrentState.create({
    data: {
      ownerId,
      capabilityId: CapabilityId.GameSession,
      connectorId: ConnectorId.Grpc,
      runtimeId: crypto.randomUUID(),
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilityVersion: GAME_SESSION_CAPABILITY.version,
      mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
      value: GAME_SESSION_VALUE,
      gameEnvironment: "LIVE",
      observedAt: receivedAt,
      receivedAt,
    },
  });

beforeEach(async () => {
  await truncateAllTables();
});

test("lists the viewer and the citizens who share a state of the friend list live, and who of them is active", async () => {
  const viewer = await createCitizenActor("viewer", FRIEND_LIST_PERMISSIONS);
  const handles = [
    "active",
    "hiddenSession",
    "historyOnly",
    "inactive",
    "notSharing",
    "walletOnly",
  ] as const;
  const owners = await Promise.all(
    handles.map((handle) =>
      createCitizenActor(handle, FRIEND_LIST_PERMISSIONS),
    ),
  );
  const getOwnerId = (handle: (typeof handles)[number]) =>
    owners[handles.indexOf(handle)]!.citizen!.id;
  const viewerGrantee = toCitizenGrantee(viewer.citizen!.id);
  const validity = { startsAt: ONE_HOUR_AGO };

  for (const handle of ["active", "inactive"] as const)
    await createShareGrantRow(getOwnerId(handle), viewerGrantee, validity, [
      CapabilityId.GameSession,
    ]);
  // The list does not tell that this citizen plays: the grant gives no session
  await createShareGrantRow(
    getOwnerId("hiddenSession"),
    viewerGrantee,
    validity,
    [CapabilityId.Location],
  );
  await createHistoryGrantRow(
    getOwnerId("historyOnly"),
    viewerGrantee,
    validity,
    [CapabilityId.GameSession],
  );
  await createShareGrantRow(getOwnerId("walletOnly"), viewerGrantee, validity, [
    CapabilityId.WalletBalance,
  ]);

  const { context } = createTestApplicationContext();
  for (const handle of handles)
    await createGameSessionRow(
      getOwnerId(handle),
      handle === "inactive"
        ? getTimeBeforeNow(MINUTE_MILLISECONDS)
        : context.now(),
    );
  // The own data needs no grant
  await createGameSessionRow(viewer.citizen!.id, context.now());

  await expect(listFriends(context, viewer)).resolves.toEqual({
    viewer: {
      citizen: { id: viewer.citizen!.id, handle: "viewer" },
      isActive: true,
    },
    friends: [
      {
        citizen: { id: getOwnerId("active"), handle: "active" },
        isActive: true,
      },
      {
        citizen: { id: getOwnerId("hiddenSession"), handle: "hiddenSession" },
        isActive: false,
      },
      {
        citizen: { id: getOwnerId("inactive"), handle: "inactive" },
        isActive: false,
      },
    ],
    hasMoreFriends: false,
  });

  await expect(
    listFriends(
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

test("the open friend list can watch the viewer and all listed friends", async () => {
  const viewer = await createCitizenActor("viewer", FRIEND_LIST_PERMISSIONS);
  const owners = await prisma.citizen.createManyAndReturn({
    data: Array.from({ length: MAXIMUM_WATCHED_OWNERS }, (_, index) => ({
      handle: `owner${index}`,
    })),
    select: { id: true },
  });
  await Promise.all(
    owners.map(({ id }) =>
      createShareGrantRow(id, EVERYONE_GRANTEE, undefined, [
        CapabilityId.GameSession,
      ]),
    ),
  );

  const { context } = createTestApplicationContext();
  const friendList = await listFriends(context, viewer);

  expect(friendList.viewer.isActive).toBe(false);
  expect(friendList.friends).toHaveLength(MAXIMUM_WATCHED_OWNERS - 1);
  expect(friendList.hasMoreFriends).toBe(true);
});

test("the friend list does not read the wallet balance", () => {
  const parseInput = (capabilityIds: CapabilityId[]) =>
    watchFriendStatesInputSchema.safeParse({
      consumer_id: crypto.randomUUID(),
      owner_citizen_ids: ["citizen1", "citizen2"],
      capability_ids: capabilityIds,
      renew_lease: true,
    });

  expect(
    parseInput([
      CapabilityId.PlayerStatus,
      CapabilityId.Location,
      CapabilityId.GameSession,
    ]).success,
  ).toBe(true);
  expect(parseInput([CapabilityId.WalletBalance]).success).toBe(false);
});
