import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  GRPC_CONNECTOR,
  RawFrameFieldKind,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  CHANGED_SETTINGS_FRAME,
  createCitizenActor,
  getTimeBeforeNow,
  GRPC_FRAME_FIXTURES,
  LIVE_4_10_3_GAME_VERSION,
  NOT_DECODABLE_FRAME_BYTES,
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

const createRawFrameRow = (
  ownerId: string,
  runtimeId: string,
  frame: string,
  millisecondsAgo: number,
  gameVersion: string | null = GRPC_FRAME_FIXTURES.game_version,
) =>
  prisma.remoteControlProgramRawFrame.create({
    data: {
      ownerId,
      runtimeId,
      connectorVersion: GRPC_CONNECTOR.version,
      gameEnvironment: "PTU",
      gameBuild: "13459838",
      gameVersion,
      observedAt: getTimeBeforeNow(millisecondsAgo),
      receivedAt: TEST_NOW,
      bytes: Uint8Array.from(Buffer.from(frame, "base64")),
    },
  });

const readAs = (actor: Actor) =>
  readOwnLatestRawFrame(createTestApplicationContext().context, actor);

test("gives the newest own raw frame of all runtimes with its fields and the packed floats of the mapping", async () => {
  const [owner, otherOwner] = await Promise.all(
    ["owner", "other"].map((handle) =>
      createCitizenActor(handle, STATE_PERMISSIONS),
    ),
  );
  const ownerId = owner!.citizen!.id;

  await expect(readAs(owner!)).resolves.toEqual({ frame: null });

  await createRawFrameRow(ownerId, RUNTIME_ID, PILOT_FRAME.frame, 3_000);
  await createRawFrameRow(
    ownerId,
    OTHER_RUNTIME_ID,
    CHANGED_SETTINGS_FRAME.frame,
    2_000,
  );
  // The newer frame of a different owner stays private
  await createRawFrameRow(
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
        label: {
          capabilityId: CapabilityId.PlayerStatus,
          path: "vehicle.name",
        },
      },
      {
        path: "3.2.10.2",
        name: "vehicle.state.shields.faces",
        kind: RawFrameFieldKind.PackedFloats,
        value:
          CHANGED_SETTINGS_FRAME.expected.player_status!.vehicle!.shields!
            .faces,
        label: {
          capabilityId: CapabilityId.PlayerStatus,
          path: "vehicle.shields.faces",
        },
      },
      {
        path: "6.2.4",
        name: "actor.state.uec_balance",
        kind: RawFrameFieldKind.Varint,
        value: "123456",
        label: { capabilityId: CapabilityId.WalletBalance, path: "balance" },
      },
      {
        path: "4.4[0].1",
        name: "weapons.weapons[0].name",
        kind: RawFrameFieldKind.Text,
        value: "GATS_BallisticGatling_S3_100000000011",
        label: {
          capabilityId: CapabilityId.PlayerStatus,
          path: "weapons.weapons[0].name",
        },
      },
    ]),
  );
});

test("gives the fields without a mapping, and the reason of a frame that does not decode", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;

  // No mapping applies to LIVE 4.10.3: the packed floats stay bytes
  await createRawFrameRow(
    ownerId,
    RUNTIME_ID,
    PILOT_FRAME.frame,
    2_000,
    LIVE_4_10_3_GAME_VERSION,
  );
  const { frame } = await readAs(owner);
  expect(frame).toMatchObject({ mappingVersion: null, decodeError: null });
  // Without a mapping, no field has a name or a label
  expect(frame?.fields).toContainEqual({
    path: "3.2.10.2",
    name: null,
    kind: RawFrameFieldKind.Bytes,
    value: "AACAPw==",
    label: null,
  });

  await createRawFrameRow(
    ownerId,
    RUNTIME_ID,
    NOT_DECODABLE_FRAME_BYTES,
    1_000,
  );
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
