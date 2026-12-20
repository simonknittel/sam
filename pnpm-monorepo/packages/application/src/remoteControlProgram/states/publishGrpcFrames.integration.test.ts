import { prisma } from "@sam-monorepo/database";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  CapabilityId,
  ConnectorId,
  GAME_SESSION_CAPABILITY,
  GameEventType,
  GRPC_CONNECTOR,
  hasStateFieldHistory,
  listStateFieldEntries,
  LOCATION_CAPABILITY,
  PLAYER_STATUS_CAPABILITY,
  StateFieldContentKind,
  UpMessageType,
  WALLET_BALANCE_CAPABILITY,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  CHANGED_SETTINGS_FRAME,
  createCitizenActor,
  createGrpcFrameBlock,
  createGrpcFramesContent,
  DOWNED_FRAME,
  findStoredGrpcFrames,
  getTimeAfterNow,
  getTimeBeforeNow,
  GRPC_ANNOUNCEMENT,
  GRPC_FRAME_FIXTURES,
  GRPC_STREAM_ID,
  LIVE_4_10_3_GAME_VERSION,
  LOG_FILE_ANNOUNCEMENT,
  MAIN_MENU_FRAME,
  MINUTE_MILLISECONDS,
  NOT_DECODABLE_FRAME_BYTES,
  ON_FOOT_FRAME,
  PILOT_FRAME,
  QUANTUM_FRAME,
  SPAWN_FRAME,
  toExpectedStateValues,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import type { ApplicationContext, LogArguments } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import type { GrpcFrameMessage } from "./grpcFrameUpload.js";
import {
  publishGrpcFrames,
  type PublishGrpcFramesInput,
  type PublishGrpcFramesOutput,
} from "./publishGrpcFrames.js";
import { StateUploadMemory } from "./stateUploadMemory.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const THIRD_RUNTIME_ID = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";
const FOURTH_RUNTIME_ID = "7e6d5c4b-3a2f-4e1d-9c0b-8a7f6e5d4c3b";
const OTHER_STREAM_ID = "6c5b4a39-2817-4f6e-8d5c-4b3a29180f7e";

const MAPPING_VERSION = GRPC_FRAME_FIXTURES.mapping_version;

beforeEach(async () => {
  await truncateAllTables();
});

const createOwner = () =>
  createCitizenActor("owner", ["login;manage", "remoteControlProgram;use"]);

const createInput = (
  message: GrpcFrameMessage,
  {
    runtimeId = RUNTIME_ID,
    announcement = GRPC_ANNOUNCEMENT,
  }: {
    readonly runtimeId?: string;
    readonly announcement?: PublishGrpcFramesInput["announcement"];
  } = {},
): PublishGrpcFramesInput => ({
  runtime_id: runtimeId,
  announcement,
  message,
});

const createBlockMessage = (
  ...parameters: Parameters<typeof createGrpcFrameBlock>
) => ({
  type: UpMessageType.GrpcFrameBlock as const,
  ...createGrpcFrameBlock(...parameters),
});

/** The context of the tests at a time after `TEST_NOW` */
const createContextAt = (
  millisecondsAfterNow: number,
  overrides: Partial<Omit<ApplicationContext, "now">> = {},
) =>
  createTestApplicationContext({
    now: getTimeAfterNow(millisecondsAfterNow),
    ...overrides,
  }).context;

/** Publishes blocks of one stream. The times are milliseconds after `TEST_NOW`. */
const createStream = (
  owner: Actor,
  overrides: Partial<Omit<ApplicationContext, "now">> = {},
) => {
  let nextSequence = 0;
  return {
    publish: (
      now: number,
      frames: readonly (readonly [frame: string, observedAt: number])[],
      {
        firstSequence = nextSequence,
        observedUntil,
        sentAt = now,
        streamId,
        runtimeId,
      }: {
        readonly firstSequence?: number;
        readonly observedUntil?: number;
        readonly sentAt?: number;
        readonly streamId?: string;
        readonly runtimeId?: string;
      } = {},
    ) => {
      nextSequence = firstSequence + frames.length;
      return publishGrpcFrames(
        createContextAt(now, overrides),
        owner,
        createInput(
          createBlockMessage(
            frames.map(([bytes, observedAt]) => ({
              bytes,
              observedAt: getTimeAfterNow(observedAt),
            })),
            {
              sentAt: getTimeAfterNow(sentAt),
              firstSequence,
              streamId,
              ...(observedUntil !== undefined && {
                observedUntil: getTimeAfterNow(observedUntil),
              }),
            },
          ),
          { runtimeId },
        ),
      );
    },
  };
};

const findCurrentStates = () =>
  prisma.remoteControlProgramCurrentState.findMany({
    orderBy: [{ capabilityId: "asc" }, { runtimeId: "asc" }],
    omit: {
      id: true,
      createdAt: true,
      updatedAt: true,
      historyRecordedAt: true,
    },
  });

const findPeriods = () =>
  prisma.remoteControlProgramObservationPeriod.findMany({
    orderBy: [{ startedAt: "asc" }],
  });

const findFieldHistory = async (fieldPath?: string) => {
  const rows = await prisma.remoteControlProgramFieldHistory.findMany({
    where: { fieldPath },
    orderBy: [{ observedAt: "asc" }, { id: "asc" }],
  });

  return rows.map(
    ({ numberValue, textValue, booleanValue, observedAt, ...row }) => ({
      ...row,
      millisecondsAfterNow: observedAt.getTime() - TEST_NOW.getTime(),
      value: numberValue ?? textValue ?? booleanValue,
    }),
  );
};

/** The time and the value of each row of one field */
const findFieldValues = async (fieldPath: string) =>
  (await findFieldHistory(fieldPath)).map(({ millisecondsAfterNow, value }) => [
    millisecondsAfterNow,
    value,
  ]);

/** The fields with a history in the values of a frame */
const listExpectedFields = ({ expected }: typeof PILOT_FRAME) =>
  Object.entries(expected).flatMap(([capabilityId, value]) =>
    listStateFieldEntries(value).flatMap(({ path, content }) =>
      content.kind === StateFieldContentKind.Scalar &&
      hasStateFieldHistory(capabilityId as StateCapabilityId, path)
        ? [{ capabilityId, fieldPath: path, value: content.value }]
        : [],
    ),
  );

const createLog = () => {
  const warnings: { message: string; args?: LogArguments }[] = [];
  const log: ApplicationContext["log"] = {
    info: () => undefined,
    warn: (message, args) => {
      warnings.push({ message, args });
    },
    error: () => undefined,
  };
  return { log, warnings };
};

/** The value of `player_status` of an accepted message */
const findPlayerStatusValue = (output: PublishGrpcFramesOutput) =>
  output.result === AcknowledgementResult.Accepted
    ? output.states.find(
        (state) => state.capability_id === CapabilityId.PlayerStatus,
      )?.value
    : undefined;

/** The frame with a null character in the class name of the vehicle */
const withNullCharacter = (frame: typeof PILOT_FRAME) => {
  const bytes = Buffer.from(frame.frame, "base64");
  const className = frame.expected.player_status!.vehicle!.class_name;
  const index = bytes.indexOf(className);
  if (index < 0) throw new Error("The frame has no such class name");

  bytes[index] = 0;
  return bytes.toString("base64");
};

/** The frame with a heart rate above the range of the schema */
const withHeartRateOutOfRange = (frame: string, heartRate: number) => {
  const bytes = Buffer.from(frame, "base64");
  // Field 7 of the vitals with the wire type of a 32-bit float
  const heartRateField = Buffer.alloc(5, 0x3d);
  heartRateField.writeFloatLE(heartRate, 1);
  const index = bytes.indexOf(heartRateField);
  if (index < 0) throw new Error("The frame has no such heart rate");

  bytes.writeFloatLE(1_000_000, index + 1);
  return bytes.toString("base64");
};

test("a block gives the current states, the rows of all fields, the period and all its frames", async () => {
  const owner = await createOwner();
  const ownerId = owner.citizen!.id;

  const output = await createStream(owner).publish(0, [
    [ON_FOOT_FRAME.frame, -1_100],
    [PILOT_FRAME.frame, -100],
  ]);

  const currentStateContext = {
    ownerId,
    connectorId: ConnectorId.Grpc,
    runtimeId: RUNTIME_ID,
    connectorVersion: GRPC_CONNECTOR.version,
    mappingVersion: MAPPING_VERSION,
    gameEnvironment: "LIVE",
    gameBuild: "13220821",
    observedAt: getTimeBeforeNow(100),
    receivedAt: TEST_NOW,
  };
  // The newest frame gives the current states
  expect(await findCurrentStates()).toEqual([
    {
      ...currentStateContext,
      capabilityId: CapabilityId.GameSession,
      capabilityVersion: GAME_SESSION_CAPABILITY.version,
      value: PILOT_FRAME.expected.game_session,
    },
    {
      ...currentStateContext,
      capabilityId: CapabilityId.Location,
      capabilityVersion: LOCATION_CAPABILITY.version,
      value: PILOT_FRAME.expected.location,
    },
    {
      ...currentStateContext,
      capabilityId: CapabilityId.PlayerStatus,
      capabilityVersion: PLAYER_STATUS_CAPABILITY.version,
      value: PILOT_FRAME.expected.player_status,
    },
    {
      ...currentStateContext,
      capabilityId: CapabilityId.WalletBalance,
      capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
      value: PILOT_FRAME.expected.wallet_balance,
    },
  ]);

  const [period] = await findPeriods();
  expect(period).toMatchObject({
    ownerId,
    runtimeId: RUNTIME_ID,
    connectorId: ConnectorId.Grpc,
    connectorVersion: GRPC_CONNECTOR.version,
    mappingVersion: MAPPING_VERSION,
    gameEnvironment: "LIVE",
    gameBuild: "13220821",
    startedAt: getTimeBeforeNow(1_100),
    endedAt: getTimeBeforeNow(100),
  });

  const history = await findFieldHistory();
  const startRows = history.filter((row) => row.isPeriodStart);
  expect(
    startRows.map(({ capabilityId, fieldPath, value }) => ({
      capabilityId,
      fieldPath,
      value,
    })),
  ).toEqual(listExpectedFields(ON_FOOT_FRAME));
  expect(history.every(({ periodId }) => periodId === period!.id)).toBe(true);
  // The second frame, 1 second later: a change of a measurement, a new field, and the end of the contract
  expect(history.filter(({ isPeriodStart }) => !isPeriodStart)).toEqual(
    expect.arrayContaining(
      [
        {
          fieldPath: "vehicle.class_name",
          value: PILOT_FRAME.expected.player_status!.vehicle!.class_name,
        },
        { fieldPath: "tracked_contract.title", value: null },
      ].map((row) =>
        expect.objectContaining({
          ...row,
          capabilityId: CapabilityId.PlayerStatus,
          millisecondsAfterNow: -100,
        }),
      ),
    ),
  );

  expect(await findStoredGrpcFrames()).toEqual([
    {
      runtimeId: RUNTIME_ID,
      observedAt: getTimeBeforeNow(1_100),
      bytes: ON_FOOT_FRAME.frame,
    },
    {
      runtimeId: RUNTIME_ID,
      observedAt: getTimeBeforeNow(100),
      bytes: PILOT_FRAME.frame,
    },
  ]);
  expect(
    await prisma.remoteControlProgramFrameBlock.findMany({
      omit: { id: true, block: true },
    }),
  ).toEqual([
    {
      ownerId,
      runtimeId: RUNTIME_ID,
      connectorVersion: GRPC_CONNECTOR.version,
      gameEnvironment: "LIVE",
      gameBuild: "13220821",
      gameVersion: GRPC_FRAME_FIXTURES.game_version,
      streamId: GRPC_STREAM_ID,
      firstSequence: 0n,
      frameCount: 2,
      startedAt: getTimeBeforeNow(1_100),
      endedAt: getTimeBeforeNow(100),
      receivedAt: TEST_NOW,
      mergedAt: null,
    },
  ]);
  expect(output).toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: toExpectedStateValues(PILOT_FRAME),
    staleCapabilityIds: [],
    frames: {
      mappingVersion: MAPPING_VERSION,
      frameCount: 2,
      notDecodedFrameCount: 0,
      refusedFields: [],
    },
  });
});

test("the history gets a value that only one frame had, and one row for each change", async () => {
  const owner = await createOwner();
  const stream = createStream(owner, {
    stateUploadMemory: new StateUploadMemory(),
  });
  await stream.publish(0, [[CHANGED_SETTINGS_FRAME.frame, 0]]);
  await stream.publish(1_000, [
    [PILOT_FRAME.frame, 900],
    [CHANGED_SETTINGS_FRAME.frame, 950],
  ]);
  await stream.publish(2_000, [[CHANGED_SETTINGS_FRAME.frame, 1_900]]);

  expect(await findFieldValues("vehicle.has_lights_on")).toEqual([
    [0, true],
    [900, false],
    [950, true],
  ]);
  expect(await findPeriods()).toMatchObject([
    { startedAt: TEST_NOW, endedAt: getTimeAfterNow(1_900) },
  ]);
});

test("stores each frame of a stream once: after a resend, an overlap and a restart of the relay service", async () => {
  const owner = await createOwner();
  const first = [ON_FOOT_FRAME.frame, -200] as const;
  const second = [PILOT_FRAME.frame, -100] as const;
  const third = [CHANGED_SETTINGS_FRAME.frame, 900] as const;
  const memory = new StateUploadMemory();

  await createStream(owner, { stateUploadMemory: memory }).publish(0, [
    first,
    second,
  ]);
  // The same block again, with the memory and after a restart
  for (const stateUploadMemory of [memory, new StateUploadMemory()])
    await expect(
      createStream(owner, { stateUploadMemory }).publish(500, [first, second]),
    ).resolves.toMatchObject({ states: [], frames: { frameCount: 0 } });
  expect(await findPeriods()).toHaveLength(1);

  // The stored frames and one new frame
  await expect(
    createStream(owner, {
      stateUploadMemory: new StateUploadMemory(),
    }).publish(1_000, [first, second, third]),
  ).resolves.toMatchObject({
    states: toExpectedStateValues(CHANGED_SETTINGS_FRAME),
    frames: { frameCount: 1 },
  });

  expect(
    (await findStoredGrpcFrames()).map(({ observedAt }) => observedAt),
  ).toEqual([-200, -100, 900].map(getTimeAfterNow));
  expect(
    await prisma.remoteControlProgramFrameBlock.findMany({
      orderBy: { startedAt: "asc" },
      select: { firstSequence: true, frameCount: true },
    }),
  ).toEqual([
    { firstSequence: 0n, frameCount: 2 },
    { firstSequence: 2n, frameCount: 1 },
  ]);
});

test("a block without frames keeps the values current and the period open, also after a restart of the relay service", async () => {
  const owner = await createOwner();
  let memory = new StateUploadMemory();
  const publishUnchanged = (now: number, firstSequence: number) =>
    createStream(owner, { stateUploadMemory: memory }).publish(now, [], {
      firstSequence,
      observedUntil: now - 100,
    });
  await createStream(owner, { stateUploadMemory: memory }).publish(0, [
    [PILOT_FRAME.frame, 0],
  ]);

  await expect(publishUnchanged(10_000, 1)).resolves.toMatchObject({
    states: toExpectedStateValues(PILOT_FRAME),
  });
  expect(await findPeriods()).toMatchObject([
    { endedAt: getTimeAfterNow(9_900) },
  ]);

  memory = new StateUploadMemory();
  await expect(publishUnchanged(20_000, 1)).resolves.toMatchObject({
    states: toExpectedStateValues(PILOT_FRAME),
  });
  // The relay service does not know the last rows of the fields any more
  expect(await findPeriods()).toMatchObject([
    { endedAt: getTimeAfterNow(9_900) },
    { startedAt: getTimeAfterNow(19_900) },
  ]);
  expect(await findCurrentStates()).toMatchObject(
    Array.from({ length: 4 }, () => ({ observedAt: getTimeAfterNow(19_900) })),
  );

  // The relay service does not have the frame before these blocks, thus it does not know the values
  for (const now of [30_000, 40_000])
    await expect(publishUnchanged(now, 5)).resolves.toMatchObject({
      result: AcknowledgementResult.Accepted,
      states: [],
    });
  expect(await findPeriods()).toHaveLength(2);
});

test("the frames from a time without a connection go into the history, and never become the current states", async () => {
  const owner = await createOwner();
  const stream = createStream(owner, {
    stateUploadMemory: new StateUploadMemory(),
  });
  await stream.publish(0, [[CHANGED_SETTINGS_FRAME.frame, 0]]);
  const reconnectAt = 9 * MINUTE_MILLISECONDS;

  await expect(
    stream.publish(reconnectAt, [[PILOT_FRAME.frame, 20_000]]),
  ).resolves.toMatchObject({
    states: [],
    staleCapabilityIds: [
      CapabilityId.PlayerStatus,
      CapabilityId.WalletBalance,
      CapabilityId.Location,
      CapabilityId.GameSession,
    ],
  });
  expect(await findCurrentStates()).toMatchObject(
    Array.from({ length: 4 }, () => ({ observedAt: TEST_NOW })),
  );

  // The end of the buffer is current
  await expect(
    stream.publish(reconnectAt + 1_000, [
      [CHANGED_SETTINGS_FRAME.frame, 40_000],
      [PILOT_FRAME.frame, reconnectAt],
    ]),
  ).resolves.toMatchObject({ states: toExpectedStateValues(PILOT_FRAME) });
  expect(await findFieldValues("vehicle.has_lights_on")).toEqual([
    [0, true],
    [20_000, false],
    [40_000, true],
    [reconnectAt, false],
  ]);
});

test("a gap, a new stream and missing frames start a period with all values", async () => {
  const owner = await createOwner();
  const stream = createStream(owner, {
    stateUploadMemory: new StateUploadMemory(),
  });
  await stream.publish(0, [[PILOT_FRAME.frame, 0]]);
  await stream.publish(30_000, [[PILOT_FRAME.frame, 30_000]]);
  expect(await findPeriods()).toHaveLength(1);

  await stream.publish(61_000, [[PILOT_FRAME.frame, 61_000]]);
  await stream.publish(62_000, [[PILOT_FRAME.frame, 62_000]], {
    firstSequence: 10,
  });
  await stream.publish(63_000, [[PILOT_FRAME.frame, 63_000]], {
    firstSequence: 0,
    streamId: OTHER_STREAM_ID,
  });

  expect(
    (await findPeriods()).map(({ startedAt, endedAt }) => [
      startedAt.getTime() - TEST_NOW.getTime(),
      endedAt.getTime() - TEST_NOW.getTime(),
    ]),
  ).toEqual([
    [0, 30_000],
    [61_000, 61_000],
    [62_000, 62_000],
    [63_000, 63_000],
  ]);
  expect(await findFieldHistory("vehicle.class_name")).toMatchObject(
    [0, 61_000, 62_000, 63_000].map((millisecondsAfterNow) => ({
      millisecondsAfterNow,
      isPeriodStart: true,
    })),
  );
});

test("the times of the frames count back from the arrival of the block, also after a wrong clock and a late delivery", async () => {
  const owner = await createOwner();
  const stream = createStream(owner, {
    stateUploadMemory: new StateUploadMemory(),
  });
  const hour = 60 * MINUTE_MILLISECONDS;
  /** The machine sends two frames, 900 and 400 ms after it received them */
  const publish = (now: number, sentAt: number) =>
    stream.publish(
      now,
      [
        [PILOT_FRAME.frame, sentAt - 900],
        [CHANGED_SETTINGS_FRAME.frame, sentAt - 400],
      ],
      { sentAt },
    );

  // The clock is one hour early, then correct
  await publish(10_000, hour + 10_000);
  await publish(12_000, hour + 12_000);
  await publish(14_000, 14_000);
  await publish(16_000, 16_000);
  // The network needs 40 seconds for the block, then it is fast again
  await publish(60_000, 20_000);
  await publish(61_000, 61_000);

  expect(
    (await findStoredGrpcFrames()).map(
      ({ observedAt }) => observedAt.getTime() - TEST_NOW.getTime(),
    ),
  ).toEqual([
    9_100, 9_600, 11_100, 11_600, 13_100, 13_600, 15_100, 15_600, 19_100,
    19_600, 60_100, 60_600,
  ]);
});

test("moves a frame that is older than the buffer of the desktop companion", async () => {
  const owner = await createOwner();
  await createStream(owner).publish(0, [
    [PILOT_FRAME.frame, -60 * MINUTE_MILLISECONDS],
  ]);

  expect(await findStoredGrpcFrames()).toMatchObject([
    { observedAt: getTimeBeforeNow(11 * MINUTE_MILLISECONDS) },
  ]);
});

test("a crafted block cannot fill the database, and the next block gets its history again", async () => {
  const owner = await createOwner();
  const { log, warnings } = createLog();
  const stream = createStream(owner, {
    log,
    stateUploadMemory: new StateUploadMemory(),
  });
  // Each frame changes all fields of the vehicle
  await expect(
    stream.publish(
      0,
      Array.from(
        { length: GRPC_CONNECTOR.maximumFramesPerBlock },
        (_, index) => [
          index % 2 === 0 ? ON_FOOT_FRAME.frame : PILOT_FRAME.frame,
          index - GRPC_CONNECTOR.maximumFramesPerBlock,
        ],
      ),
    ),
  ).resolves.toMatchObject({ states: toExpectedStateValues(PILOT_FRAME) });

  expect(await findStoredGrpcFrames()).toHaveLength(
    GRPC_CONNECTOR.maximumFramesPerBlock,
  );
  expect(await findPeriods()).toMatchObject([
    { startedAt: getTimeBeforeNow(1), endedAt: getTimeBeforeNow(1) },
  ]);
  expect(
    (await findFieldHistory()).map(({ capabilityId, fieldPath, value }) => ({
      capabilityId,
      fieldPath,
      value,
    })),
  ).toEqual(listExpectedFields(PILOT_FRAME));
  expect(warnings).toHaveLength(1);

  await stream.publish(1_000, [[CHANGED_SETTINGS_FRAME.frame, 900]]);
  expect(await findFieldValues("vehicle.has_lights_on")).toEqual([
    [-1, false],
    [900, true],
  ]);
  expect(await findPeriods()).toHaveLength(1);
});

test("a failed write stores nothing, and the resend stores the block with a new period", async () => {
  const owner = await createOwner();
  const memory = new StateUploadMemory();
  const stream = createStream(owner, { stateUploadMemory: memory });
  await stream.publish(0, [[ON_FOOT_FRAME.frame, 0]]);

  const failingDatabase = prisma.$extends({
    client: {
      $transaction: async () => {
        throw new Error("The database is not available");
      },
    },
  }) as unknown as typeof prisma;
  const quantumFrame = [[QUANTUM_FRAME.frame, 900]] as const;
  await expect(
    createStream(owner, {
      stateUploadMemory: memory,
      prisma: failingDatabase,
    }).publish(1_000, quantumFrame, { firstSequence: 1 }),
  ).rejects.toThrow("The database is not available");
  expect(await findStoredGrpcFrames()).toHaveLength(1);

  // The memory still has the details of the contract
  const output = await stream.publish(2_000, quantumFrame);
  expect(findPlayerStatusValue(output)).toMatchObject({
    tracked_contract: ON_FOOT_FRAME.expected.player_status!.tracked_contract,
  });
  expect(await findStoredGrpcFrames()).toHaveLength(2);
  expect(await findPeriods()).toHaveLength(2);
});

test("refuses a text that the database does not accept, and stores the frame", async () => {
  const owner = await createOwner();

  await expect(
    createStream(owner).publish(0, [[withNullCharacter(PILOT_FRAME), 0]]),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    frames: { frameCount: 1, refusedFields: [{}] },
  });
  expect(await findFieldValues("vehicle.class_name")).toEqual([]);
});

test("two uploads of one runtime at the same time give one period", async () => {
  const owner = await createOwner();
  const stream = createStream(owner, {
    stateUploadMemory: new StateUploadMemory(),
  });

  await Promise.all([
    stream.publish(0, [[PILOT_FRAME.frame, 0]]),
    stream.publish(100, [[CHANGED_SETTINGS_FRAME.frame, 100]]),
    stream.publish(200, [[PILOT_FRAME.frame, 200]]),
  ]);

  expect(await findPeriods()).toHaveLength(1);
  expect(await findFieldValues("vehicle.has_lights_on")).toEqual([
    [0, false],
    [100, true],
    [200, false],
  ]);
});

test("protocol 6: stores all frames, skips a resend, and accepts a clock that goes back", async () => {
  const owner = await createOwner();
  const memory = new StateUploadMemory();
  const publish = (
    now: number,
    frames: readonly (readonly [frame: string, observedAt: number])[],
  ) =>
    publishGrpcFrames(
      createContextAt(now, { stateUploadMemory: memory }),
      owner,
      createInput({
        type: UpMessageType.GrpcFrames,
        content: createGrpcFramesContent(
          frames.map(([bytes, observedAt]) => ({
            bytes,
            observedAt: getTimeAfterNow(observedAt),
          })),
        ),
      }),
    );
  const firstFrames = [
    [PILOT_FRAME.frame, -100],
    [CHANGED_SETTINGS_FRAME.frame, -50],
  ] as const;

  await publish(0, firstFrames);
  await expect(publish(500, firstFrames)).resolves.toMatchObject({
    states: [],
    frames: { frameCount: 0 },
  });
  await publish(1_000, [[PILOT_FRAME.frame, 900]]);
  // Older than the stale time: the clock of the machine went back
  await publish(40_000, [
    [CHANGED_SETTINGS_FRAME.frame, -60 * MINUTE_MILLISECONDS],
  ]);
  // The clock went back between two frames of one message
  await publish(41_000, [
    [PILOT_FRAME.frame, 40_900],
    [CHANGED_SETTINGS_FRAME.frame, 20_000],
  ]);

  expect(
    (await findStoredGrpcFrames()).map(
      ({ observedAt }) => observedAt.getTime() - TEST_NOW.getTime(),
    ),
  ).toEqual([-100, -50, 900, 10_000, 40_900, 40_900]);
  expect(await findFieldValues("vehicle.has_lights_on")).toEqual([
    [-100, false],
    [-50, true],
    [900, false],
    [10_000, true],
    [40_900, false],
    [40_900, true],
  ]);
});

test("selects the mapping by the game version: a later version inherits it, and a block without a mapping gives only its frames", async () => {
  const owner = await createOwner();
  const publish = (runtimeId: string, gameVersion: string | null) =>
    publishGrpcFrames(
      createContextAt(0),
      owner,
      createInput(
        createBlockMessage(
          [{ bytes: PILOT_FRAME.frame, observedAt: TEST_NOW }],
          { sentAt: TEST_NOW, firstSequence: 0, gameVersion },
        ),
        { runtimeId },
      ),
    );

  // A later version of the game uses the newest mapping until a newer mapping exists
  await expect(publish(RUNTIME_ID, "5.1.0.1")).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: toExpectedStateValues(PILOT_FRAME),
    frames: { mappingVersion: MAPPING_VERSION },
  });

  // Without a game version, LIVE 4.10.3 (the retired mapping version 1), and below the start version of the first mapping
  for (const [runtimeId, gameVersion] of [
    [OTHER_RUNTIME_ID, null],
    [THIRD_RUNTIME_ID, LIVE_4_10_3_GAME_VERSION],
    [FOURTH_RUNTIME_ID, "4.9.0"],
  ] as const)
    await expect(publish(runtimeId, gameVersion)).resolves.toEqual({
      result: AcknowledgementResult.Accepted,
      states: [],
      staleCapabilityIds: [],
      historyRowCounts: new Map(),
      frames: {
        mappingVersion: null,
        frameCount: 1,
        notDecodedFrameCount: 0,
        refusedFields: [],
      },
    });

  for (const rows of [await findCurrentStates(), await findPeriods()] as const)
    expect(new Set(rows.map(({ runtimeId }) => runtimeId))).toEqual(
      new Set([RUNTIME_ID]),
    );
  expect(
    await prisma.remoteControlProgramFrameBlock.findMany({
      orderBy: { gameVersion: "asc" },
      select: { runtimeId: true, gameVersion: true },
    }),
  ).toEqual([
    { runtimeId: THIRD_RUNTIME_ID, gameVersion: LIVE_4_10_3_GAME_VERSION },
    { runtimeId: FOURTH_RUNTIME_ID, gameVersion: "4.9.0" },
    { runtimeId: RUNTIME_ID, gameVersion: "5.1.0.1" },
    { runtimeId: OTHER_RUNTIME_ID, gameVersion: null },
  ]);
});

test("a frame that does not decode gives no values, and a refused field gives no row; the frames stay and the log gets no values", async () => {
  const owner = await createOwner();
  const { log, warnings } = createLog();
  const stream = createStream(owner, {
    log,
    stateUploadMemory: new StateUploadMemory(),
  });

  await expect(
    stream.publish(0, [[NOT_DECODABLE_FRAME_BYTES, 0]]),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: [],
    frames: {
      mappingVersion: MAPPING_VERSION,
      frameCount: 1,
      notDecodedFrameCount: 1,
      refusedFields: [],
    },
  });
  expect(await findCurrentStates()).toEqual([]);
  expect(await findPeriods()).toEqual([]);

  const outOfRangeFrame = withHeartRateOutOfRange(
    PILOT_FRAME.frame,
    PILOT_FRAME.expected.player_status!.vitals!.heart_rate,
  );
  await stream.publish(1_000, [[outOfRangeFrame, 1_000]]);
  expect((await findStoredGrpcFrames()).map(({ bytes }) => bytes)).toEqual([
    NOT_DECODABLE_FRAME_BYTES,
    outOfRangeFrame,
  ]);
  expect(await findFieldHistory("vitals.heart_rate")).toEqual([]);
  expect(await findFieldValues("vehicle.class_name")).toEqual([
    [1_000, "RSI_Apollo_Medivac"],
  ]);

  // The reasons, the game version and the paths of the fields: no frame and no value
  const logContext = {
    ownerCitizenId: owner.citizen!.id,
    runtimeId: RUNTIME_ID,
    gameVersion: GRPC_FRAME_FIXTURES.game_version,
    mappingVersion: MAPPING_VERSION,
  };
  expect(warnings).toEqual([
    {
      message: "Frames of an upload did not decode",
      args: {
        ...logContext,
        notDecodedFrameCount: 1,
        frameCount: 1,
        reasons: ["illegal tag: field no 0 wire type 0"],
      },
    },
    {
      message: "The schemas refused fields of the frames of an upload",
      args: {
        ...logContext,
        refusedFields: [
          {
            capabilityId: CapabilityId.PlayerStatus,
            field: "value.vitals.heart_rate",
          },
        ],
      },
    },
  ]);
});

test("a frame of a tracked contract without details gets the last details of the runtime, until a frame without a tracked contract or a gap", async () => {
  const owner = await createOwner();
  const stream = createStream(owner, {
    stateUploadMemory: new StateUploadMemory(),
  });
  const trackedContract =
    ON_FOOT_FRAME.expected.player_status!.tracked_contract;
  const withoutDetails = QUANTUM_FRAME.expected.player_status!;
  const withDetails = { ...withoutDetails, tracked_contract: trackedContract };
  expect(trackedContract).not.toBeNull();
  expect(withoutDetails.tracked_contract).toBeNull();
  const publish = async (...parameters: Parameters<typeof stream.publish>) =>
    findPlayerStatusValue(await stream.publish(...parameters));

  // The details in an earlier frame of the same block, then in an earlier block
  await expect(
    publish(0, [
      [ON_FOOT_FRAME.frame, 0],
      [QUANTUM_FRAME.frame, 50],
    ]),
  ).resolves.toEqual(withDetails);
  await expect(publish(1_000, [[QUANTUM_FRAME.frame, 1_000]])).resolves.toEqual(
    withDetails,
  );
  expect(await findFieldValues("tracked_contract.title")).toEqual([
    [0, trackedContract!.title],
  ]);

  // A frame without a tracked contract, the main menu, missing frames and a gap
  for (const [startedAt, forgetfulFrame, options] of [
    [10_000, CHANGED_SETTINGS_FRAME, {}],
    [20_000, MAIN_MENU_FRAME, {}],
    [30_000, null, { firstSequence: 100 }],
    [40_000, null, { timeAfterGap: 35_000 }],
  ] as const) {
    await expect(
      publish(startedAt, [[ON_FOOT_FRAME.frame, startedAt]]),
    ).resolves.toMatchObject({ tracked_contract: trackedContract });
    if (forgetfulFrame)
      await publish(startedAt + 500, [[forgetfulFrame.frame, startedAt + 500]]);
    const { timeAfterGap = 1_000, ...blockOptions } = {
      timeAfterGap: undefined,
      ...options,
    };
    const observedAt = startedAt + timeAfterGap;
    await expect(
      publish(observedAt, [[QUANTUM_FRAME.frame, observedAt]], blockOptions),
    ).resolves.toEqual(withoutDetails);
  }
});

test("the last life event stays in player_status until the next life event, the main menu or a long pause", async () => {
  const owner = await createOwner();
  let memory = new StateUploadMemory();
  let nextSequence = 0;
  const publishAt = async (now: number, frames: readonly string[]) => {
    const output = await createStream(owner, {
      stateUploadMemory: memory,
    }).publish(
      now,
      frames.map((frame, index) => [frame, now - frames.length + index]),
      { firstSequence: nextSequence },
    );
    nextSequence += frames.length;
    return findPlayerStatusValue(output);
  };
  const downed = {
    type: GameEventType.ActorDowned,
    occurred_at: getTimeBeforeNow(2).toISOString(),
  };

  // The frame after the event in the same block, and the next block
  await expect(
    publishAt(0, [DOWNED_FRAME.frame, ON_FOOT_FRAME.frame]),
  ).resolves.toMatchObject({ last_life_event: downed });
  await expect(publishAt(1_000, [QUANTUM_FRAME.frame])).resolves.toMatchObject({
    last_life_event: downed,
  });

  // After a restart of the relay service, from the current state
  memory = new StateUploadMemory();
  await expect(publishAt(2_000, [QUANTUM_FRAME.frame])).resolves.toMatchObject({
    last_life_event: downed,
  });

  // The next life event replaces it, also when it has the same type
  await publishAt(3_000, [DOWNED_FRAME.frame]);
  await expect(publishAt(4_000, [SPAWN_FRAME.frame])).resolves.toMatchObject({
    last_life_event: {
      type: GameEventType.ActorSpawn,
      occurred_at: getTimeAfterNow(3_999).toISOString(),
    },
  });
  expect(await findFieldValues("last_life_event.type")).toEqual([
    [-2, GameEventType.ActorDowned],
    // The start of the period after the restart
    [1_999, GameEventType.ActorDowned],
    [2_999, GameEventType.ActorDowned],
    [3_999, GameEventType.ActorSpawn],
  ]);

  // The player leaves to the main menu and joins again: the game gives no
  // spawn event
  await publishAt(5_000, [DOWNED_FRAME.frame]);
  await expect(
    publishAt(6_000, [MAIN_MENU_FRAME.frame, ON_FOOT_FRAME.frame]),
  ).resolves.toMatchObject({ last_life_event: null });

  // The next session of the game, without a frame of the main menu
  await publishAt(7_000, [DOWNED_FRAME.frame]);
  const nextSessionAt = 20 * MINUTE_MILLISECONDS;
  memory.removeIdle(getTimeAfterNow(nextSessionAt));
  await expect(
    publishAt(nextSessionAt, [ON_FOOT_FRAME.frame]),
  ).resolves.toMatchObject({ last_life_event: null });
});

test("refuses a content that is not valid and a connector that the runtime did not announce", async () => {
  const owner = await createOwner();
  const message = createBlockMessage(
    [{ bytes: PILOT_FRAME.frame, observedAt: TEST_NOW }],
    { sentAt: TEST_NOW, firstSequence: 0 },
  );
  const withChanges = ({
    frames = message.frames,
    ...changes
  }: Partial<typeof message.content & Pick<typeof message, "frames">>) =>
    createInput({
      ...message,
      content: { ...message.content, ...changes },
      frames,
    });

  const refusals: readonly {
    readonly input: PublishGrpcFramesInput;
    readonly errorCode: AcknowledgementErrorCode;
  }[] = [
    ...[
      // The block has a different number of frames
      { frames: new Uint8Array() },
      { frame_count: 0 },
      { frame_count: 2 },
      // Not a block
      { frames: Uint8Array.from(Buffer.from("not a block")) },
      { frames: new Uint8Array(GRPC_CONNECTOR.maximumBlockBytes + 1) },
      // A version of the connector that the catalog does not have
      { connector_version: GRPC_CONNECTOR.version - 1 },
      { connector_version: GRPC_CONNECTOR.version + 1 },
    ].map((changes) => ({
      input: withChanges(changes),
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    })),
    ...[
      // No `announce` before the upload
      null,
      LOG_FILE_ANNOUNCEMENT,
      // The runtime announced a different version of the connector
      {
        ...GRPC_ANNOUNCEMENT,
        connectors: [
          {
            id: ConnectorId.Grpc,
            version: GRPC_CONNECTOR.version - 1,
            capabilities: [],
          },
        ],
      },
    ].map((announcement) => ({
      input: createInput(message, { announcement }),
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    })),
  ];

  for (const refusal of refusals)
    expect(
      await publishGrpcFrames(createContextAt(0), owner, refusal.input),
    ).toEqual({
      result: AcknowledgementResult.Refused,
      errorCode: refusal.errorCode,
    });

  expect(await findCurrentStates()).toEqual([]);
  expect(await findStoredGrpcFrames()).toEqual([]);
  expect(await findFieldHistory()).toEqual([]);
});

test("refuses the upload when the switch turned off the program, and without the permission", async () => {
  const input = createInput(
    createBlockMessage([{ bytes: PILOT_FRAME.frame, observedAt: TEST_NOW }], {
      sentAt: TEST_NOW,
      firstSequence: 0,
    }),
  );
  const expectRefusal = (
    actor: Actor,
    context: ApplicationContext,
    message: RemoteControlProgramErrorMessage,
  ) =>
    expect(publishGrpcFrames(context, actor, input)).rejects.toThrow(
      new ForbiddenError(message),
    );

  await expectRefusal(
    await createOwner(),
    createContextAt(0, { isRemoteControlProgramTurnedOff: async () => true }),
    RemoteControlProgramErrorMessage.ProgramTurnedOff,
  );
  await expectRefusal(
    await createCitizenActor("other", ["login;manage"]),
    createContextAt(0),
    RemoteControlProgramErrorMessage.PermissionMissing,
  );

  expect(await findCurrentStates()).toEqual([]);
  expect(await findStoredGrpcFrames()).toEqual([]);
});
