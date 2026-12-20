import { prisma } from "@sam-monorepo/database";
import {
  GRPC_CONNECTOR,
  packGrpcFrames,
  RawFrameFieldKind,
} from "@sam-monorepo/domain";
import { zstdCompressSync } from "node:zlib";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import { createTestRelayService } from "../../../test/relayService.js";
import {
  CHANGED_SETTINGS_FRAME,
  createCitizenActor,
  getTimeBeforeNow,
  GRPC_FRAME_FIXTURES,
  LIVE_4_10_3_GAME_VERSION,
  NOT_DECODABLE_FRAME_BYTES,
  ON_FOOT_FRAME,
  PILOT_FRAME,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { readOwnLatestRawFrame } from "./readOwnLatestRawFrame.js";

const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

beforeEach(async () => {
  await truncateAllTables();
});

/** A block with a frame of a different observation before the frame */
const createFrameBlock = (
  ownerId: string,
  runtimeId: string,
  frame: string,
  millisecondsAgo: number,
  gameVersion: string | null = GRPC_FRAME_FIXTURES.game_version,
) => {
  const offsetMilliseconds = 400;
  const endedAt = getTimeBeforeNow(millisecondsAgo);

  return prisma.remoteControlProgramFrameBlock.create({
    data: {
      ownerId,
      runtimeId,
      connectorVersion: GRPC_CONNECTOR.version,
      gameEnvironment: "PTU",
      gameBuild: "13459838",
      gameVersion,
      frameCount: 2,
      startedAt: new Date(endedAt.getTime() - offsetMilliseconds),
      endedAt,
      receivedAt: TEST_NOW,
      block: Uint8Array.from(
        zstdCompressSync(
          packGrpcFrames(
            [ON_FOOT_FRAME.frame, frame].map((bytes, index) => ({
              offsetMilliseconds: index * offsetMilliseconds,
              bytes: Uint8Array.from(Buffer.from(bytes, "base64")),
            })),
          ),
        ),
      ),
    },
  });
};

const readAs = (actor: Actor) =>
  readOwnLatestRawFrame(createTestApplicationContext().context, actor);

test("gives the newest own frame of all runtimes with its fields and the packed floats of the mapping", async () => {
  const [owner, otherOwner] = await Promise.all(
    ["owner", "other"].map((handle) =>
      createCitizenActor(handle, STATE_PERMISSIONS),
    ),
  );
  const ownerId = owner!.citizen!.id;

  await expect(readAs(owner!)).resolves.toEqual({ frame: null });

  await createFrameBlock(ownerId, RUNTIME_ID, PILOT_FRAME.frame, 3_000);
  await createFrameBlock(
    ownerId,
    OTHER_RUNTIME_ID,
    CHANGED_SETTINGS_FRAME.frame,
    2_000,
  );
  // The newer frame of a different owner stays private
  await createFrameBlock(
    otherOwner!.citizen!.id,
    RUNTIME_ID,
    PILOT_FRAME.frame,
    1_000,
  );

  const { frame } = await readAs(owner!);
  expect(frame).toMatchObject({
    runtimeId: OTHER_RUNTIME_ID,
    observedAt: getTimeBeforeNow(2_000),
    receivedAt: TEST_NOW,
    connectorVersion: GRPC_CONNECTOR.version,
    gameEnvironment: "PTU",
    gameBuild: "13459838",
    gameVersion: GRPC_FRAME_FIXTURES.game_version,
    mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
    decodeError: null,
  });
  expect(frame?.fields).toEqual(
    expect.arrayContaining([
      {
        path: "3.2.1",
        name: "vehicle.state.name",
        kind: RawFrameFieldKind.Text,
        value: "RSI Apollo Medivac",
      },
      {
        path: "3.2.10.2",
        name: "vehicle.state.shields.faces",
        kind: RawFrameFieldKind.PackedFloats,
        value:
          CHANGED_SETTINGS_FRAME.expected.player_status!.vehicle!.shields!
            .faces,
      },
      {
        path: "6.2.4",
        name: "actor.state.uec_balance",
        kind: RawFrameFieldKind.Varint,
        value: "123456",
      },
      {
        path: "4.4[0].1",
        name: "weapons.weapons[0].name",
        kind: RawFrameFieldKind.Text,
        value: "GATS_BallisticGatling_S3_100000000011",
      },
    ]),
  );
});

test("gives the fields without a mapping, and the reason of a frame that does not decode", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;

  // No mapping applies to LIVE 4.10.3: the packed floats stay bytes
  await createFrameBlock(
    ownerId,
    RUNTIME_ID,
    PILOT_FRAME.frame,
    2_000,
    LIVE_4_10_3_GAME_VERSION,
  );
  const { frame } = await readAs(owner);
  expect(frame).toMatchObject({ mappingVersion: null, decodeError: null });
  // Without a mapping, no field has a name
  expect(frame?.fields).toContainEqual({
    path: "3.2.10.2",
    name: null,
    kind: RawFrameFieldKind.Bytes,
    value: "AACAPw==",
  });

  await createFrameBlock(ownerId, RUNTIME_ID, NOT_DECODABLE_FRAME_BYTES, 1_000);
  await expect(readAs(owner)).resolves.toMatchObject({
    frame: {
      mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
      fields: [],
      decodeError: expect.any(String),
    },
  });
});

test("refuses the read without the permission, for an admin who assumes the user, and when the switch turned off the program", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);

  await expect(
    readAs(
      createTestActor({
        userId: owner.userId,
        citizen: owner.citizen,
        permissionStrings: ["login;manage"],
      }),
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
  await expect(
    readAs(
      createTestActor({
        userId: owner.userId,
        citizen: owner.citizen,
        permissionStrings: STATE_PERMISSIONS,
        assumedByAdminId: "admin",
      }),
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.AssumedUser),
  );
  await expect(
    readOwnLatestRawFrame(
      createTestApplicationContext({
        isRemoteControlProgramTurnedOff: async () => true,
      }).context,
      owner,
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff),
  );
});

test("gives the newest frame of the live lane without a read of the database, and the last stored frame without an answer of the relay service", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  await createFrameBlock(ownerId, RUNTIME_ID, PILOT_FRAME.frame, 15_000);
  const liveFrame = {
    bytes: Uint8Array.from(Buffer.from(CHANGED_SETTINGS_FRAME.frame, "base64")),
    runtimeId: OTHER_RUNTIME_ID,
    connectorVersion: GRPC_CONNECTOR.version,
    gameEnvironment: "LIVE",
    gameBuild: "13459838",
    gameVersion: GRPC_FRAME_FIXTURES.game_version,
    observedAt: getTimeBeforeNow(1_100),
    receivedAt: getTimeBeforeNow(1_000),
  };
  const readWithRelay = async (
    options: Parameters<typeof createTestRelayService>[0],
    overrides: Parameters<typeof createTestApplicationContext>[0] = {},
  ) =>
    (
      await readOwnLatestRawFrame(
        createTestApplicationContext({
          relay: createTestRelayService(options).relay,
          ...overrides,
        }).context,
        owner,
      )
    ).frame;
  const withoutDatabase = {
    prisma: {} as ReturnType<
      typeof createTestApplicationContext
    >["context"]["prisma"],
  };

  const { bytes, ...liveFrameContext } = liveFrame;
  await expect(
    readWithRelay({ liveFrames: { [ownerId]: liveFrame } }, withoutDatabase),
  ).resolves.toMatchObject({
    ...liveFrameContext,
    mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
    decodeError: null,
  });

  // The relay has only the frame of a different owner, an old frame, or it gives no answer
  const storedFrame = {
    runtimeId: RUNTIME_ID,
    observedAt: getTimeBeforeNow(15_000),
  };
  for (const options of [
    { liveFrames: { other: liveFrame } },
    {
      liveFrames: {
        [ownerId]: {
          ...liveFrame,
          observedAt: getTimeBeforeNow(20_000),
          receivedAt: getTimeBeforeNow(19_900),
        },
      },
    },
    { fails: true },
  ])
    await expect(readWithRelay(options)).resolves.toMatchObject(storedFrame);
});
