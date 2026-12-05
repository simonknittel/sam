import { prisma } from "@sam-monorepo/database";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  CapabilityId,
  ConnectorId,
  GRPC_CONNECTOR,
  PLAYER_STATUS_CAPABILITY,
  WALLET_BALANCE_CAPABILITY,
  type GrpcFramesContent,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  createGrpcFramesContent,
  getTimeAfterNow,
  getTimeBeforeNow,
  GRENADE_FRAME,
  GRPC_ANNOUNCEMENT,
  GRPC_FRAME_FIXTURES,
  LOG_FILE_ANNOUNCEMENT,
  NOT_DECODABLE_FRAME_BYTES,
  ON_FOOT_FRAME,
  PILOT_FRAME,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import type { ApplicationContext, LogArguments } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  publishGrpcFrames,
  type PublishGrpcFramesInput,
} from "./publishGrpcFrames.js";
import { IgnoredStateValueReason } from "./publishStateValues.js";
import { publishWaitingStateValues } from "./publishWaitingStateValues.js";
import { StateUploadMemory } from "./stateUploadMemory.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const THIRD_RUNTIME_ID = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";

const MAPPING_VERSION = GRPC_FRAME_FIXTURES.mapping_version;

beforeEach(async () => {
  await truncateAllTables();
});

const createOwner = () =>
  createCitizenActor("owner", ["login;manage", "remoteControlProgram;use"]);

const createInput = (
  content: GrpcFramesContent,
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
  content,
});

/** A batch with one frame of the shared test data */
const createFrameInput = (
  frame: string,
  observedAt: Date,
  options?: Parameters<typeof createInput>[1],
) =>
  createInput(createGrpcFramesContent([{ bytes: frame, observedAt }]), options);

const findCurrentStates = () =>
  prisma.remoteControlProgramCurrentState.findMany({
    orderBy: [{ capabilityId: "asc" }, { runtimeId: "asc" }],
    omit: { id: true, createdAt: true, updatedAt: true },
  });

const findRawFrames = () =>
  prisma.remoteControlProgramRawFrame.findMany({
    orderBy: [{ receivedAt: "asc" }],
    omit: { id: true },
  });

const countHistoryRows = async () => ({
  playerStatus: await prisma.remoteControlProgramPlayerStatusHistory.count(),
  walletBalance: await prisma.remoteControlProgramWalletBalanceHistory.count(),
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

test("a batch of the shared test data gives the current states, the first history rows and the raw frame with their context", async () => {
  const owner = await createOwner();
  const ownerId = owner.citizen!.id;
  const { context } = createTestApplicationContext();
  const onFootObservedAt = getTimeBeforeNow(2_000);
  const pilotObservedAt = getTimeBeforeNow(1_000);

  const output = await publishGrpcFrames(
    context,
    owner,
    createInput(
      createGrpcFramesContent([
        { bytes: ON_FOOT_FRAME.frame, observedAt: onFootObservedAt },
        { bytes: PILOT_FRAME.frame, observedAt: pilotObservedAt },
      ]),
    ),
  );

  // The newest frame gives the values
  const { player_status: playerStatus, wallet_balance: walletBalance } =
    PILOT_FRAME.expected;
  const rowContext = {
    ownerId,
    connectorId: ConnectorId.Grpc,
    runtimeId: RUNTIME_ID,
    connectorVersion: GRPC_CONNECTOR.version,
    mappingVersion: MAPPING_VERSION,
    gameEnvironment: "LIVE",
    gameBuild: "13220821",
    observedAt: pilotObservedAt,
    receivedAt: TEST_NOW,
  };
  expect(await findCurrentStates()).toEqual([
    {
      ...rowContext,
      capabilityId: CapabilityId.PlayerStatus,
      capabilityVersion: PLAYER_STATUS_CAPABILITY.version,
      value: playerStatus,
      historyRecordedAt: TEST_NOW,
    },
    {
      ...rowContext,
      capabilityId: CapabilityId.WalletBalance,
      capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
      value: walletBalance,
      historyRecordedAt: TEST_NOW,
    },
  ]);

  // The history rows have the same context columns
  const historyContext = rowContext;
  const vitals = playerStatus.vitals!;
  const vehicle = playerStatus.vehicle!;
  expect(
    await prisma.remoteControlProgramPlayerStatusHistory.findMany({
      omit: { id: true },
    }),
  ).toEqual([
    {
      ...historyContext,
      capabilityVersion: PLAYER_STATUS_CAPABILITY.version,
      vitalsHealthCurrent: vitals.health.current,
      vitalsHealthMaximum: vitals.health.maximum,
      vitalsOxygenCurrent: vitals.oxygen.current,
      vitalsOxygenMaximum: vitals.oxygen.maximum,
      vitalsHungerCurrent: vitals.hunger.current,
      vitalsHungerMaximum: vitals.hunger.maximum,
      vitalsThirstCurrent: vitals.thirst.current,
      vitalsThirstMaximum: vitals.thirst.maximum,
      vitalsBodyTemperature: vitals.body_temperature,
      vitalsHeartRate: vitals.heart_rate,
      vitalsGravity: vitals.gravity,
      vitalsPressure: vitals.pressure,
      vitalsLocomotion: vitals.locomotion,
      vitalsCrewRole: vitals.crew_role,
      vitalsSeatName: vitals.seat_name,
      vitalsOutsideTemperature: vitals.outside_temperature,
      vitalsHasBreathableAir: vitals.has_breathable_air,
      vehicleName: vehicle.name,
      vehicleClassName: vehicle.class_name,
      vehicleSpeed: vehicle.speed,
      vehicleHydrogenFuel: vehicle.hydrogen_fuel,
      vehicleBoostCapacity: vehicle.boost_capacity,
      vehicleGLoad: vehicle.g_load,
      vehicleAltitudeAboveGround: vehicle.altitude_above_ground,
      vehicleCountermeasureDecoys: vehicle.countermeasures?.decoys ?? null,
      vehicleCountermeasureNoise: vehicle.countermeasures?.noise ?? null,
      vehiclePowerMain: vehicle.power.main,
      vehiclePowerThrusters: vehicle.power.thrusters,
      vehiclePowerWeapons: vehicle.power.weapons,
      vehiclePowerShields: vehicle.power.shields,
      vehicleHasLightsOn: vehicle.has_lights_on,
      vehicleIsDecoupled: vehicle.is_decoupled,
      vehicleMasterModeLamp: vehicle.master_mode_lamp,
    },
  ]);
  expect(
    await prisma.remoteControlProgramWalletBalanceHistory.findMany({
      omit: { id: true },
    }),
  ).toEqual([
    {
      ...historyContext,
      capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
      balance: BigInt(walletBalance.balance),
    },
  ]);

  // The newest frame of the batch, without a change
  expect(await findRawFrames()).toEqual([
    {
      ownerId,
      runtimeId: RUNTIME_ID,
      connectorVersion: GRPC_CONNECTOR.version,
      gameEnvironment: "LIVE",
      gameBuild: "13220821",
      gameVersion: GRPC_FRAME_FIXTURES.game_version,
      observedAt: pilotObservedAt,
      receivedAt: TEST_NOW,
      bytes: Uint8Array.from(Buffer.from(PILOT_FRAME.frame, "base64")),
    },
  ]);

  const currentStateContext = {
    owner_id: ownerId,
    connector_id: ConnectorId.Grpc,
    observed_at: pilotObservedAt.toISOString(),
    received_at: TEST_NOW.toISOString(),
    game_environment: "LIVE",
    game_build: "13220821",
  };
  expect(output).toEqual({
    result: AcknowledgementResult.Accepted,
    states: [
      {
        ...currentStateContext,
        capability_id: CapabilityId.PlayerStatus,
        capability_version: PLAYER_STATUS_CAPABILITY.version,
        value: playerStatus,
      },
      {
        ...currentStateContext,
        capability_id: CapabilityId.WalletBalance,
        capability_version: WALLET_BALANCE_CAPABILITY.version,
        value: walletBalance,
      },
    ],
    historyCapabilityIds: [
      CapabilityId.PlayerStatus,
      CapabilityId.WalletBalance,
    ],
    ignoredValues: [],
    nextWaitingValueDueAt: null,
    frames: {
      mappingVersion: MAPPING_VERSION,
      frameCount: 2,
      notDecodedFrameCount: 0,
      refusedFields: [],
      isRawFrameStored: true,
    },
  });
});

test("selects the mapping by the game version: a later build inherits it, and a batch without a mapping gives only the raw frame", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();
  const publish = (runtimeId: string, gameVersion: string | null) =>
    publishGrpcFrames(
      context,
      owner,
      createInput(
        createGrpcFramesContent(
          [{ bytes: PILOT_FRAME.frame, observedAt: TEST_NOW }],
          gameVersion,
        ),
        { runtimeId },
      ),
    );

  // The PTU of 5.0 uses mapping version 1 until a mapping of 5.0 exists
  await expect(publish(RUNTIME_ID, "5.0.202.10025")).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: [
      { value: PILOT_FRAME.expected.player_status },
      { value: PILOT_FRAME.expected.wallet_balance },
    ],
    frames: { mappingVersion: MAPPING_VERSION, isRawFrameStored: true },
  });

  // Without a game version, and below the start version of the first mapping
  for (const [runtimeId, gameVersion] of [
    [OTHER_RUNTIME_ID, null],
    [THIRD_RUNTIME_ID, "4.9.0"],
  ] as const)
    await expect(publish(runtimeId, gameVersion)).resolves.toEqual({
      result: AcknowledgementResult.Accepted,
      states: [],
      historyCapabilityIds: [],
      ignoredValues: [],
      nextWaitingValueDueAt: null,
      frames: {
        mappingVersion: null,
        frameCount: 1,
        notDecodedFrameCount: 0,
        refusedFields: [],
        isRawFrameStored: true,
      },
    });

  expect(await findCurrentStates()).toMatchObject([
    { runtimeId: RUNTIME_ID, mappingVersion: MAPPING_VERSION },
    { runtimeId: RUNTIME_ID, mappingVersion: MAPPING_VERSION },
  ]);
  expect(
    (await findRawFrames()).map(({ runtimeId, gameVersion }) => ({
      runtimeId,
      gameVersion,
    })),
  ).toEqual([
    { runtimeId: RUNTIME_ID, gameVersion: "5.0.202.10025" },
    { runtimeId: OTHER_RUNTIME_ID, gameVersion: null },
    { runtimeId: THIRD_RUNTIME_ID, gameVersion: "4.9.0" },
  ]);
});

test("a frame that does not decode gives no values, and a refused field removes only its part; the raw frame stays and the log gets no values", async () => {
  const owner = await createOwner();
  const ownerId = owner.citizen!.id;
  const warnings: { message: string; args?: LogArguments }[] = [];
  const log: ApplicationContext["log"] = {
    info: () => undefined,
    warn: (message, args) => {
      warnings.push({ message, args });
    },
    error: () => undefined,
  };

  await expect(
    publishGrpcFrames(
      createContextAt(0, { log }),
      owner,
      createFrameInput(NOT_DECODABLE_FRAME_BYTES, TEST_NOW),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: [],
    frames: {
      mappingVersion: MAPPING_VERSION,
      frameCount: 1,
      notDecodedFrameCount: 1,
      refusedFields: [],
      isRawFrameStored: true,
    },
  });
  expect(await findCurrentStates()).toEqual([]);
  expect(await findRawFrames()).toMatchObject([
    {
      bytes: Uint8Array.from(Buffer.from(NOT_DECODABLE_FRAME_BYTES, "base64")),
    },
  ]);

  const heartRate = PILOT_FRAME.expected.player_status.vitals!.heart_rate;
  const outOfRangeFrame = withHeartRateOutOfRange(PILOT_FRAME.frame, heartRate);
  await expect(
    publishGrpcFrames(
      createContextAt(1_000, { log }),
      owner,
      createFrameInput(outOfRangeFrame, getTimeAfterNow(1_000)),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: [
      {
        capability_id: CapabilityId.PlayerStatus,
        value: {
          vitals: null,
          vehicle: PILOT_FRAME.expected.player_status.vehicle,
        },
      },
      { capability_id: CapabilityId.WalletBalance },
    ],
    frames: {
      notDecodedFrameCount: 0,
      refusedFields: [
        {
          capabilityId: CapabilityId.PlayerStatus,
          field: "value.vitals.heart_rate",
        },
      ],
    },
  });
  expect(await countHistoryRows()).toEqual({
    playerStatus: 1,
    walletBalance: 1,
  });
  expect(
    await prisma.remoteControlProgramPlayerStatusHistory.findMany({
      select: { vitalsHeartRate: true, vehicleClassName: true },
    }),
  ).toEqual([{ vitalsHeartRate: null, vehicleClassName: "AEGS_Tiburon" }]);

  // The reasons, the game version and the paths of the fields: no frame and no value
  const logContext = {
    ownerCitizenId: ownerId,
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

test("moves the time of a frame into the stale time, for its values and its raw frame", async () => {
  const owner = await createOwner();
  const staleAfterMilliseconds =
    PLAYER_STATUS_CAPABILITY.staleAfterMilliseconds;

  // The clock of the machine is late
  await publishGrpcFrames(
    createContextAt(0),
    owner,
    createFrameInput(
      ON_FOOT_FRAME.frame,
      getTimeBeforeNow(staleAfterMilliseconds + 60_000),
    ),
  );
  // The clock of the machine is early
  await publishGrpcFrames(
    createContextAt(GRPC_CONNECTOR.rawFrameIntervalMilliseconds),
    owner,
    createFrameInput(GRENADE_FRAME.frame, getTimeAfterNow(60_000), {
      runtimeId: OTHER_RUNTIME_ID,
    }),
  );

  expect(
    (await findCurrentStates()).map(({ runtimeId, observedAt }) => ({
      runtimeId,
      observedAt,
    })),
  ).toEqual([
    {
      runtimeId: RUNTIME_ID,
      observedAt: getTimeBeforeNow(staleAfterMilliseconds),
    },
    {
      runtimeId: OTHER_RUNTIME_ID,
      observedAt: getTimeAfterNow(GRPC_CONNECTOR.rawFrameIntervalMilliseconds),
    },
    {
      runtimeId: RUNTIME_ID,
      observedAt: getTimeBeforeNow(staleAfterMilliseconds),
    },
    {
      runtimeId: OTHER_RUNTIME_ID,
      observedAt: getTimeAfterNow(GRPC_CONNECTOR.rawFrameIntervalMilliseconds),
    },
  ]);
  expect((await findRawFrames()).map(({ observedAt }) => observedAt)).toEqual([
    getTimeBeforeNow(staleAfterMilliseconds),
    getTimeAfterNow(GRPC_CONNECTOR.rawFrameIntervalMilliseconds),
  ]);
});

test("accepts a changed value at most once in the minimum interval, and an unchanged value again after the maximum interval", async () => {
  const owner = await createOwner();
  const memory = new StateUploadMemory();
  const contextAt = (millisecondsAfterNow: number) =>
    createContextAt(millisecondsAfterNow, { stateUploadMemory: memory });
  const publishAt = (millisecondsAfterNow: number, frame: string) =>
    publishGrpcFrames(
      contextAt(millisecondsAfterNow),
      owner,
      createFrameInput(frame, getTimeAfterNow(millisecondsAfterNow)),
    );
  const ignoredBoth = (reason: IgnoredStateValueReason) => [
    { capabilityId: CapabilityId.PlayerStatus, reason },
    { capabilityId: CapabilityId.WalletBalance, reason },
  ];
  const { minimumValueIntervalMilliseconds, maximumValueIntervalMilliseconds } =
    PLAYER_STATUS_CAPABILITY;

  await expect(publishAt(0, ON_FOOT_FRAME.frame)).resolves.toMatchObject({
    states: [
      { value: ON_FOOT_FRAME.expected.player_status },
      { value: ON_FOOT_FRAME.expected.wallet_balance },
    ],
  });

  // A change within the minimum interval waits until its end
  await expect(publishAt(1_000, GRENADE_FRAME.frame)).resolves.toMatchObject({
    states: [],
    ignoredValues: ignoredBoth(IgnoredStateValueReason.Waiting),
    nextWaitingValueDueAt: getTimeAfterNow(minimumValueIntervalMilliseconds),
  });
  // The relay service calls it at the end of the interval, also without a new frame
  await expect(
    publishWaitingStateValues(
      contextAt(minimumValueIntervalMilliseconds),
      owner,
      { runtime_id: RUNTIME_ID },
    ),
  ).resolves.toEqual({
    states: [
      expect.objectContaining({
        value: GRENADE_FRAME.expected.player_status,
        observed_at: getTimeAfterNow(1_000).toISOString(),
        received_at: getTimeAfterNow(
          minimumValueIntervalMilliseconds,
        ).toISOString(),
      }),
      expect.objectContaining({ value: GRENADE_FRAME.expected.wallet_balance }),
    ],
    historyCapabilityIds: [],
    ignoredValues: [],
    nextWaitingValueDueAt: null,
  });

  // An unchanged value within the maximum interval changes nothing
  await expect(publishAt(3_000, GRENADE_FRAME.frame)).resolves.toMatchObject({
    states: [],
    ignoredValues: ignoredBoth(IgnoredStateValueReason.Unchanged),
    nextWaitingValueDueAt: null,
  });

  // A newer value replaces a waiting value: the change went back
  await expect(publishAt(3_500, ON_FOOT_FRAME.frame)).resolves.toMatchObject({
    ignoredValues: ignoredBoth(IgnoredStateValueReason.Waiting),
  });
  await expect(publishAt(3_800, GRENADE_FRAME.frame)).resolves.toMatchObject({
    ignoredValues: ignoredBoth(IgnoredStateValueReason.Unchanged),
    nextWaitingValueDueAt: null,
  });
  await expect(
    publishWaitingStateValues(contextAt(4_000), owner, {
      runtime_id: RUNTIME_ID,
    }),
  ).resolves.toMatchObject({ states: [] });

  // The keep-alive of an unchanged value
  const keepAliveAt =
    minimumValueIntervalMilliseconds + maximumValueIntervalMilliseconds;
  await expect(
    publishAt(keepAliveAt, GRENADE_FRAME.frame),
  ).resolves.toMatchObject({
    states: [
      { value: GRENADE_FRAME.expected.player_status },
      { value: GRENADE_FRAME.expected.wallet_balance },
    ],
    ignoredValues: [],
  });

  // A resend after a lost `ack` has the same observation
  await expect(
    publishGrpcFrames(
      contextAt(keepAliveAt + 500),
      owner,
      createFrameInput(GRENADE_FRAME.frame, getTimeAfterNow(keepAliveAt)),
    ),
  ).resolves.toMatchObject({
    states: [],
    ignoredValues: ignoredBoth(IgnoredStateValueReason.Outdated),
  });

  expect(await findCurrentStates()).toMatchObject([
    {
      value: GRENADE_FRAME.expected.player_status,
      observedAt: getTimeAfterNow(keepAliveAt),
      receivedAt: getTimeAfterNow(keepAliveAt),
      historyRecordedAt: TEST_NOW,
    },
    { value: GRENADE_FRAME.expected.wallet_balance },
  ]);
  expect(await countHistoryRows()).toEqual({
    playerStatus: 1,
    walletBalance: 1,
  });
});

/** The database of the tests, which counts the reads of the last uploads */
const createReadCountingDatabase = () => {
  const counter = { currentStateReadCount: 0, rawFrameReadCount: 0 };
  const countingPrisma = prisma.$extends({
    query: {
      remoteControlProgramCurrentState: {
        findMany: ({ args, query }) => {
          counter.currentStateReadCount += 1;
          return query(args);
        },
      },
      remoteControlProgramRawFrame: {
        findFirst: ({ args, query }) => {
          counter.rawFrameReadCount += 1;
          return query(args);
        },
      },
    },
  }) as unknown as typeof prisma;

  return { counter, countingPrisma };
};

test.each([
  {
    memoryKind: "without a memory",
    createMemory: () => null,
    // Each batch reads the last uploads and the last raw frame
    expectedReadCount: 7,
  },
  {
    memoryKind: "with the memory of the relay service",
    createMemory: () => new StateUploadMemory(),
    // The first batch of each runtime after each start of the relay service and after each close of its connection
    expectedReadCount: 4,
  },
])(
  "writes a history row of an owner only after the history interval, and a raw frame of a runtime only after the raw frame interval, $memoryKind",
  async ({ createMemory, expectedReadCount }) => {
    const owner = await createOwner();
    const { counter, countingPrisma } = createReadCountingDatabase();
    let memory = createMemory();
    const publishAt = (
      secondsAfterNow: number,
      frame: string,
      {
        observedSecondsAfterNow = secondsAfterNow,
        runtimeId = RUNTIME_ID,
      }: {
        readonly observedSecondsAfterNow?: number;
        readonly runtimeId?: string;
      } = {},
    ) =>
      publishGrpcFrames(
        createContextAt(secondsAfterNow * 1_000, {
          prisma: countingPrisma,
          stateUploadMemory: memory,
        }),
        owner,
        createFrameInput(
          frame,
          getTimeAfterNow(observedSecondsAfterNow * 1_000),
          { runtimeId },
        ),
      );

    await expect(publishAt(0, ON_FOOT_FRAME.frame)).resolves.toMatchObject({
      historyCapabilityIds: [
        CapabilityId.PlayerStatus,
        CapabilityId.WalletBalance,
      ],
      frames: { isRawFrameStored: true },
    });
    // Within the raw frame interval
    await expect(publishAt(0.5, GRENADE_FRAME.frame)).resolves.toMatchObject({
      frames: { isRawFrameStored: false },
    });
    await expect(publishAt(10, GRENADE_FRAME.frame)).resolves.toMatchObject({
      states: [{}, {}],
      historyCapabilityIds: [],
      frames: { isRawFrameStored: true },
    });

    // The interval of the history passed: 30 seconds
    await expect(publishAt(30, ON_FOOT_FRAME.frame)).resolves.toMatchObject({
      historyCapabilityIds: [
        CapabilityId.PlayerStatus,
        CapabilityId.WalletBalance,
      ],
    });

    // A restart of the relay service empties the memory
    memory = createMemory();

    // A second runtime of the owner: the history interval applies to both runtimes
    await expect(
      publishAt(45, GRENADE_FRAME.frame, { runtimeId: OTHER_RUNTIME_ID }),
    ).resolves.toMatchObject({
      states: [{}, {}],
      historyCapabilityIds: [],
    });

    // A late frame of the first runtime with an older observation gives no values, also after the close of its connection
    const lateOutput = {
      states: [],
      ignoredValues: [
        {
          capabilityId: CapabilityId.PlayerStatus,
          reason: IgnoredStateValueReason.Outdated,
        },
        {
          capabilityId: CapabilityId.WalletBalance,
          reason: IgnoredStateValueReason.Outdated,
        },
      ],
      frames: { isRawFrameStored: true },
    };
    await expect(
      publishAt(50, GRENADE_FRAME.frame, { observedSecondsAfterNow: 25 }),
    ).resolves.toMatchObject(lateOutput);
    memory?.forgetRuntime(owner.citizen!.id, RUNTIME_ID);
    await expect(
      publishAt(55, GRENADE_FRAME.frame, { observedSecondsAfterNow: 26 }),
    ).resolves.toMatchObject(lateOutput);
    expect(counter).toEqual({
      currentStateReadCount: expectedReadCount,
      rawFrameReadCount: expectedReadCount,
    });

    expect(await findCurrentStates()).toMatchObject([
      {
        capabilityId: CapabilityId.PlayerStatus,
        runtimeId: RUNTIME_ID,
        value: ON_FOOT_FRAME.expected.player_status,
        observedAt: getTimeAfterNow(30_000),
        historyRecordedAt: getTimeAfterNow(30_000),
      },
      {
        capabilityId: CapabilityId.PlayerStatus,
        runtimeId: OTHER_RUNTIME_ID,
        value: GRENADE_FRAME.expected.player_status,
        historyRecordedAt: null,
      },
      { capabilityId: CapabilityId.WalletBalance, runtimeId: RUNTIME_ID },
      { capabilityId: CapabilityId.WalletBalance, runtimeId: OTHER_RUNTIME_ID },
    ]);
    expect(
      await prisma.remoteControlProgramPlayerStatusHistory.findMany({
        orderBy: { observedAt: "asc" },
        select: { runtimeId: true, vitalsHealthCurrent: true },
      }),
    ).toEqual([
      {
        runtimeId: RUNTIME_ID,
        vitalsHealthCurrent:
          ON_FOOT_FRAME.expected.player_status.vitals!.health.current,
      },
      {
        runtimeId: RUNTIME_ID,
        vitalsHealthCurrent:
          ON_FOOT_FRAME.expected.player_status.vitals!.health.current,
      },
    ]);
    expect(
      (await findRawFrames()).map(({ runtimeId, receivedAt }) => ({
        runtimeId,
        receivedAt,
      })),
    ).toEqual(
      [
        [RUNTIME_ID, 0],
        [RUNTIME_ID, 10],
        [RUNTIME_ID, 30],
        [OTHER_RUNTIME_ID, 45],
        [RUNTIME_ID, 50],
        [RUNTIME_ID, 55],
      ].map(([runtimeId, secondsAfterNow]) => ({
        runtimeId,
        receivedAt: getTimeAfterNow(Number(secondsAfterNow) * 1_000),
      })),
    );
  },
);

test("refuses a content that the protocol does not accept and a connector that the runtime did not announce", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();
  const input = createFrameInput(PILOT_FRAME.frame, TEST_NOW);

  const refusals: {
    readonly input: PublishGrpcFramesInput;
    readonly errorCode: AcknowledgementErrorCode;
  }[] = [
    {
      input: { ...input, content: { ...input.content, frames: [] } },
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      // A newer version of the connector than the catalog knows
      input: {
        ...input,
        content: {
          ...input.content,
          connector_version: GRPC_CONNECTOR.version + 1,
        },
      },
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      // No `announce` before the upload
      input: { ...input, announcement: null },
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    },
    {
      input: { ...input, announcement: LOG_FILE_ANNOUNCEMENT },
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    },
    {
      // A desktop companion of an older release announces version 2
      input: {
        ...input,
        announcement: {
          ...GRPC_ANNOUNCEMENT,
          connectors: [
            {
              id: ConnectorId.Grpc,
              version: 2,
              capabilities: [
                { id: CapabilityId.PlayerVitals, version: 2 },
                { id: CapabilityId.ShipStatus, version: 2 },
              ],
            },
          ],
        },
      },
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    },
  ];

  for (const refusal of refusals)
    expect(await publishGrpcFrames(context, owner, refusal.input)).toEqual({
      result: AcknowledgementResult.Refused,
      errorCode: refusal.errorCode,
    });

  expect(await findCurrentStates()).toEqual([]);
  expect(await findRawFrames()).toEqual([]);
  expect(await countHistoryRows()).toEqual({
    playerStatus: 0,
    walletBalance: 0,
  });
});

test("refuses the upload when the switch turned off the program, and without the permission", async () => {
  const owner = await createOwner();
  const input = createFrameInput(PILOT_FRAME.frame, TEST_NOW);
  const expectRefusal = (
    actor: Actor,
    context: ApplicationContext,
    message: RemoteControlProgramErrorMessage,
  ) =>
    Promise.all([
      expect(publishGrpcFrames(context, actor, input)).rejects.toThrow(
        new ForbiddenError(message),
      ),
      expect(
        publishWaitingStateValues(context, actor, { runtime_id: RUNTIME_ID }),
      ).rejects.toThrow(new ForbiddenError(message)),
    ]);

  await expectRefusal(
    owner,
    createTestApplicationContext({
      isRemoteControlProgramTurnedOff: async () => true,
    }).context,
    RemoteControlProgramErrorMessage.ProgramTurnedOff,
  );
  await expectRefusal(
    await createCitizenActor("other", ["login;manage"]),
    createTestApplicationContext().context,
    RemoteControlProgramErrorMessage.PermissionMissing,
  );

  expect(await findCurrentStates()).toEqual([]);
  expect(await findRawFrames()).toEqual([]);
});
