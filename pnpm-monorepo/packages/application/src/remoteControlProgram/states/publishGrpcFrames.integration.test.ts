import { prisma } from "@sam-monorepo/database";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  CapabilityId,
  ConnectorId,
  GAME_SESSION_CAPABILITY,
  GameEventType,
  GRPC_CONNECTOR,
  LOCATION_CAPABILITY,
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
  CHANGED_SETTINGS_FRAME,
  countStateHistoryRows,
  createCitizenActor,
  createGrpcFramesContent,
  DOWNED_FRAME,
  getTimeAfterNow,
  getTimeBeforeNow,
  GRPC_ANNOUNCEMENT,
  GRPC_FRAME_FIXTURES,
  LIVE_4_10_3_GAME_VERSION,
  LOG_FILE_ANNOUNCEMENT,
  MAIN_MENU_FRAME,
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
import {
  publishGrpcFrames,
  type PublishGrpcFramesInput,
  type PublishGrpcFramesOutput,
} from "./publishGrpcFrames.js";
import { IgnoredStateValueReason } from "./publishStateValues.js";
import { StateUploadMemory } from "./stateUploadMemory.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const THIRD_RUNTIME_ID = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";
const FOURTH_RUNTIME_ID = "7e6d5c4b-3a2f-4e1d-9c0b-8a7f6e5d4c3b";

const MAPPING_VERSION = GRPC_FRAME_FIXTURES.mapping_version;

/** The states of a frame of the universe, in the order of the mapping */
const ALL_STATE_CAPABILITY_IDS = [
  CapabilityId.PlayerStatus,
  CapabilityId.WalletBalance,
  CapabilityId.Location,
  CapabilityId.GameSession,
];

/** The values of a frame of the universe that are older than the current states */
const OUTDATED_VALUES = ALL_STATE_CAPABILITY_IDS.map((capabilityId) => ({
  capabilityId,
  reason: IgnoredStateValueReason.Outdated,
}));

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
  const {
    player_status: playerStatus,
    wallet_balance: walletBalance,
    location,
    game_session: gameSession,
  } = PILOT_FRAME.expected;
  if (!playerStatus || !walletBalance || !location || !gameSession)
    throw new Error("The frame has no values of all states");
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
      capabilityId: CapabilityId.GameSession,
      capabilityVersion: GAME_SESSION_CAPABILITY.version,
      value: gameSession,
      historyRecordedAt: TEST_NOW,
    },
    {
      ...rowContext,
      capabilityId: CapabilityId.Location,
      capabilityVersion: LOCATION_CAPABILITY.version,
      value: location,
      historyRecordedAt: TEST_NOW,
    },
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
  const weapons = playerStatus.weapons!;
  const debug = gameSession.debug!;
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
      vitalsIntoxicationLevel: vitals.intoxication_level,
      vitalsLocomotion: vitals.locomotion,
      vitalsCrewRole: vitals.crew_role,
      vitalsSeatName: vitals.seat_name,
      vitalsOutsideTemperature: vitals.outside_temperature,
      vitalsHasBreathableAir: vitals.has_breathable_air,
      vitalsAmbientRadiationRate: vitals.ambient_radiation_rate,
      vitalsPlayerName: vitals.player_name,
      vitalsOperatorMode: vitals.operator_mode,
      vitalsCrimeStat: vitals.crime_stat,
      vehicleName: vehicle.name,
      vehicleClassName: vehicle.class_name,
      vehicleType: vehicle.type,
      vehicleSpeed: vehicle.speed,
      vehicleVerticalSpeed: vehicle.vertical_speed,
      vehicleHeading: vehicle.heading,
      vehicleHydrogenFuel: vehicle.hydrogen_fuel,
      vehicleQuantumFuel: vehicle.quantum_fuel,
      vehicleBoostIsEngaged: vehicle.boost.is_engaged,
      vehicleBoostOutput: vehicle.boost.output,
      vehicleBoostCapacity: vehicle.boost.reserves,
      vehicleBoostIsCritical: vehicle.boost.is_critical,
      vehicleGLoad: vehicle.g_load,
      vehicleGLoadPeak: vehicle.g_load_peak,
      vehicleAltitudeAboveGround: vehicle.altitude_above_ground,
      vehicleAltitudeAboveSeaLevel: vehicle.altitude_above_sea_level,
      vehicleAtmosphericDensity: vehicle.atmospheric_density,
      vehicleCountermeasureDecoys: vehicle.countermeasures?.decoys ?? null,
      vehicleCountermeasureNoise: vehicle.countermeasures?.noise ?? null,
      vehiclePowerMain: vehicle.power!.main,
      vehiclePowerThrusters: vehicle.power!.thrusters,
      vehiclePowerWeapons: vehicle.power!.weapons,
      vehiclePowerShields: vehicle.power!.shields,
      vehiclePowerCoolers: vehicle.power!.coolers,
      vehiclePowerLifeSupport: vehicle.power!.life_support,
      vehiclePowerGravityGenerators: vehicle.power!.gravity_generators,
      vehiclePowerSensors: vehicle.power!.sensors,
      vehicleHasLightsOn: vehicle.has_lights_on,
      vehicleIsDecoupled: null,
      vehicleMasterModeLamp: null,
      vehicleManufacturer: vehicle.manufacturer,
      vehicleIsLanded: vehicle.is_landed,
      vehicleLandingGear: vehicle.landing_gear,
      vehicleVtol: null,
      vehicleTransformation: null,
      vehicleDoors: vehicle.doors!.open_state,
      vehicleDoorsLockState: vehicle.doors!.lock_state,
      vehicleAnnunciators: vehicle.annunciators,
      vehicleMasterMode: vehicle.master_mode!.mode,
      vehicleMasterModeIsSpooled: vehicle.master_mode!.is_spooled,
      vehicleShieldsTotal: vehicle.shields!.total,
      vehicleShieldsFaces: vehicle.shields!.faces,
      vehicleHullHealth: vehicle.hull_health,
      vehicleFlightSettings: vehicle.flight_settings,
      vehicleFlightSettingsIsCoupled: null,
      vehicleFlightSettingsHasGravityCompensation: null,
      vehicleFlightSettingsHasGSafe: null,
      vehicleFlightSettingsHasStickyThrottle: null,
      vehicleFlightSettingsHasSpeedLimiter: null,
      vehicleFlightSettingsHasAdvancedHud: null,
      vehicleFlightSettingsHasWindCompensation: null,
      vehicleFlightSettingsHasLightAmplification: null,
      vehicleQuantumTravelState: vehicle.quantum_travel!.state,
      vehicleQuantumTravelSpool: vehicle.quantum_travel!.spool,
      vehicleQuantumTravelCalibration: vehicle.quantum_travel!.calibration,
      vehicleQuantumTravelDestinationId: null,
      vehicleQuantumTravelDestinationName: null,
      vehicleQuantumTravelTimeToArrivalSeconds: null,
      vehicleQuantumTravelDistanceMeters: null,
      weaponsSettingsIsGimbalLocked: weapons.settings.is_gimbal_locked,
      weaponsSettingsHasStaggeredFire: weapons.settings.has_staggered_fire,
      weaponsSettingsHasPipLag: weapons.settings.has_pip_lag,
      weaponsSettingsHasPipSingle: weapons.settings.has_pip_single,
      weaponsSettingsHasPipFade: weapons.settings.has_pip_fade,
      weaponsSettingsHasPrecisionLines: weapons.settings.has_precision_lines,
      weaponsSettingsHasUiScale: weapons.settings.has_magnified_ui,
      weaponsSettingsHasFallbackConvergenceDistance:
        weapons.settings.has_fallback_convergence_distance,
      weaponsPresetIndex: weapons.preset_index,
      weaponsPresetName: weapons.preset_name,
      weaponsWeapons: weapons.weapons,
      trackedContractId: null,
      trackedContractTitle: null,
      trackedContractGiver: null,
      trackedContractObjective: null,
      trackedContractObjectivesCompleted: null,
      trackedContractObjectivesTotal: null,
      trackedContractEndsAt: null,
      lastLifeEventType: null,
      lastLifeEventAt: null,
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
  expect(
    await prisma.remoteControlProgramLocationHistory.findMany({
      omit: { id: true },
    }),
  ).toEqual([
    {
      ...historyContext,
      capabilityVersion: LOCATION_CAPABILITY.version,
      locations: location.locations,
      jurisdictionId: location.jurisdiction?.id ?? null,
      jurisdictionName: location.jurisdiction?.name ?? null,
      isArmisticeZone: location.is_armistice_zone,
    },
  ]);
  expect(
    await prisma.remoteControlProgramGameSessionHistory.findMany({
      omit: { id: true },
    }),
  ).toEqual([
    {
      ...historyContext,
      capabilityVersion: GAME_SESSION_CAPABILITY.version,
      state: gameSession.state,
      gameMode: gameSession.game_mode,
      debugFramesPerSecond: debug.frames_per_second,
      debugFrameTimeMilliseconds: debug.frame_time_milliseconds,
      debugVideoMemoryUsed: debug.video_memory_used,
      debugVideoMemoryBudget: debug.video_memory_budget,
      debugPingMilliseconds: debug.ping_milliseconds,
      debugServerFramesPerSecond: debug.server_frames_per_second,
      debugUniverseTime: BigInt(debug.universe_time),
      debugShard: debug.shard,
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
      {
        ...currentStateContext,
        capability_id: CapabilityId.Location,
        capability_version: LOCATION_CAPABILITY.version,
        value: location,
      },
      {
        ...currentStateContext,
        capability_id: CapabilityId.GameSession,
        capability_version: GAME_SESSION_CAPABILITY.version,
        value: gameSession,
      },
    ],
    historyCapabilityIds: [
      CapabilityId.PlayerStatus,
      CapabilityId.WalletBalance,
      CapabilityId.Location,
      CapabilityId.GameSession,
    ],
    ignoredValues: [],
    frames: {
      mappingVersion: MAPPING_VERSION,
      frameCount: 2,
      notDecodedFrameCount: 0,
      refusedFields: [],
    },
  });
});

test("selects the mapping by the game version: a later version inherits it, and a batch without a mapping gives only the raw frame", async () => {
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

  // A later version of the game uses mapping version 2 until a newer mapping exists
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
      historyCapabilityIds: [],
      ignoredValues: [],
      frames: {
        mappingVersion: null,
        frameCount: 1,
        notDecodedFrameCount: 0,
        refusedFields: [],
      },
    });

  expect(await findCurrentStates()).toMatchObject(
    Array.from({ length: 4 }, () => ({
      runtimeId: RUNTIME_ID,
      mappingVersion: MAPPING_VERSION,
    })),
  );
  expect(
    (await findRawFrames()).map(({ runtimeId, gameVersion }) => ({
      runtimeId,
      gameVersion,
    })),
  ).toEqual([
    { runtimeId: RUNTIME_ID, gameVersion: "5.1.0.1" },
    { runtimeId: OTHER_RUNTIME_ID, gameVersion: null },
    { runtimeId: THIRD_RUNTIME_ID, gameVersion: LIVE_4_10_3_GAME_VERSION },
    { runtimeId: FOURTH_RUNTIME_ID, gameVersion: "4.9.0" },
  ]);
});

test("a frame that does not decode gives no values, and a refused field gives empty history columns; the raw frames stay and the log gets no values", async () => {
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
    },
  });
  expect(await findCurrentStates()).toEqual([]);

  const heartRate = PILOT_FRAME.expected.player_status!.vitals!.heart_rate;
  const outOfRangeFrame = withHeartRateOutOfRange(PILOT_FRAME.frame, heartRate);
  await publishGrpcFrames(
    createContextAt(1_000, { log }),
    owner,
    createFrameInput(outOfRangeFrame, getTimeAfterNow(1_000)),
  );
  expect(await findRawFrames()).toMatchObject(
    [NOT_DECODABLE_FRAME_BYTES, outOfRangeFrame].map((frame) => ({
      bytes: Uint8Array.from(Buffer.from(frame, "base64")),
    })),
  );
  expect(
    await prisma.remoteControlProgramPlayerStatusHistory.findMany({
      select: { vitalsHeartRate: true, vehicleClassName: true },
    }),
  ).toEqual([
    { vitalsHeartRate: null, vehicleClassName: "RSI_Apollo_Medivac" },
  ]);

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
    createContextAt(1_000),
    owner,
    createFrameInput(CHANGED_SETTINGS_FRAME.frame, getTimeAfterNow(60_000), {
      runtimeId: OTHER_RUNTIME_ID,
    }),
  );

  expect(
    (await findCurrentStates()).map(({ runtimeId, observedAt }) => ({
      runtimeId,
      observedAt,
    })),
  ).toEqual(
    Array.from({ length: 4 }, () => [
      {
        runtimeId: RUNTIME_ID,
        observedAt: getTimeBeforeNow(staleAfterMilliseconds),
      },
      {
        runtimeId: OTHER_RUNTIME_ID,
        observedAt: getTimeAfterNow(1_000),
      },
    ]).flat(),
  );
  expect((await findRawFrames()).map(({ observedAt }) => observedAt)).toEqual([
    getTimeBeforeNow(staleAfterMilliseconds),
    getTimeAfterNow(1_000),
  ]);
});

test("each newer value replaces the current state, and a resend of a batch gives outdated values and no second raw frame", async () => {
  const owner = await createOwner();
  const memory = new StateUploadMemory();
  const publishAt = (
    millisecondsAfterNow: number,
    frame: string,
    observedMillisecondsAfterNow = millisecondsAfterNow,
  ) =>
    publishGrpcFrames(
      createContextAt(millisecondsAfterNow, { stateUploadMemory: memory }),
      owner,
      createFrameInput(frame, getTimeAfterNow(observedMillisecondsAfterNow)),
    );

  await publishAt(0, ON_FOOT_FRAME.frame);
  // A changed value, then the same value with a newer observation
  for (const millisecondsAfterNow of [500, 1_000])
    await expect(
      publishAt(millisecondsAfterNow, CHANGED_SETTINGS_FRAME.frame),
    ).resolves.toMatchObject({
      states: toExpectedStateValues(CHANGED_SETTINGS_FRAME),
      ignoredValues: [],
    });

  // A resend after a lost `ack` has the same observation
  await expect(
    publishAt(1_500, CHANGED_SETTINGS_FRAME.frame, 1_000),
  ).resolves.toMatchObject({
    states: [],
    ignoredValues: OUTDATED_VALUES,
  });

  expect(await findCurrentStates()).toMatchObject([
    { value: CHANGED_SETTINGS_FRAME.expected.game_session },
    { value: CHANGED_SETTINGS_FRAME.expected.location },
    {
      value: CHANGED_SETTINGS_FRAME.expected.player_status,
      observedAt: getTimeAfterNow(1_000),
      receivedAt: getTimeAfterNow(1_000),
      historyRecordedAt: TEST_NOW,
    },
    { value: CHANGED_SETTINGS_FRAME.expected.wallet_balance },
  ]);
  expect((await findRawFrames()).map(({ receivedAt }) => receivedAt)).toEqual(
    [0, 500, 1_000].map(getTimeAfterNow),
  );
});

/** The database of the tests, which counts the reads of the current states */
const createReadCountingDatabase = () => {
  const counter = { currentStateReadCount: 0 };
  const countingPrisma = prisma.$extends({
    query: {
      remoteControlProgramCurrentState: {
        findMany: ({ args, query }) => {
          counter.currentStateReadCount += 1;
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
    // Each batch reads the times of the current states
    expectedReadCount: 6,
  },
  {
    memoryKind: "with the memory of the relay service",
    createMemory: () => new StateUploadMemory(),
    // The first batch of each runtime after each start of the relay service and after each close of its connection
    expectedReadCount: 4,
  },
])(
  "writes a history row of an owner only after the history interval, $memoryKind",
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
      historyCapabilityIds: ALL_STATE_CAPABILITY_IDS,
    });
    await expect(
      publishAt(10, CHANGED_SETTINGS_FRAME.frame),
    ).resolves.toMatchObject({
      states: [{}, {}, {}, {}],
      historyCapabilityIds: [],
    });

    // The interval of the history passed: 30 seconds
    await expect(publishAt(30, ON_FOOT_FRAME.frame)).resolves.toMatchObject({
      historyCapabilityIds: ALL_STATE_CAPABILITY_IDS,
    });

    // A restart of the relay service empties the memory
    memory = createMemory();

    // A second runtime of the owner: the history interval applies to both runtimes
    await expect(
      publishAt(45, CHANGED_SETTINGS_FRAME.frame, {
        runtimeId: OTHER_RUNTIME_ID,
      }),
    ).resolves.toMatchObject({
      states: [{}, {}, {}, {}],
      historyCapabilityIds: [],
    });

    // A late frame of the first runtime with an older observation gives no values, also after the close of its connection. Its raw frame is stored.
    const lateOutput = {
      states: [],
      ignoredValues: OUTDATED_VALUES,
    };
    await expect(
      publishAt(50, CHANGED_SETTINGS_FRAME.frame, {
        observedSecondsAfterNow: 25,
      }),
    ).resolves.toMatchObject(lateOutput);
    memory?.forgetRuntime(owner.citizen!.id, RUNTIME_ID);
    await expect(
      publishAt(55, CHANGED_SETTINGS_FRAME.frame, {
        observedSecondsAfterNow: 26,
      }),
    ).resolves.toMatchObject(lateOutput);
    expect(counter).toEqual({ currentStateReadCount: expectedReadCount });

    expect(await findCurrentStates()).toMatchObject([
      { capabilityId: CapabilityId.GameSession, runtimeId: RUNTIME_ID },
      { capabilityId: CapabilityId.GameSession, runtimeId: OTHER_RUNTIME_ID },
      { capabilityId: CapabilityId.Location, runtimeId: RUNTIME_ID },
      { capabilityId: CapabilityId.Location, runtimeId: OTHER_RUNTIME_ID },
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
        value: CHANGED_SETTINGS_FRAME.expected.player_status,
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
          ON_FOOT_FRAME.expected.player_status!.vitals!.health.current,
      },
      {
        runtimeId: RUNTIME_ID,
        vitalsHealthCurrent:
          ON_FOOT_FRAME.expected.player_status!.vitals!.health.current,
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

/** The value of `player_status` of an accepted batch */
const findPlayerStatusValue = (output: PublishGrpcFramesOutput) =>
  output.result === AcknowledgementResult.Accepted
    ? output.states.find(
        (state) => state.capability_id === CapabilityId.PlayerStatus,
      )?.value
    : undefined;

test("a frame of a tracked contract without details gets the last details of the runtime from the memory, until a frame without a tracked contract or the close of the connection", async () => {
  const owner = await createOwner();
  const ownerId = owner.citizen!.id;
  const memory = new StateUploadMemory();
  const publishAt = async (
    secondsAfterNow: number,
    frames: readonly string[],
    runtimeId = RUNTIME_ID,
  ) =>
    findPlayerStatusValue(
      await publishGrpcFrames(
        createContextAt(secondsAfterNow * 1_000, { stateUploadMemory: memory }),
        owner,
        createInput(
          createGrpcFramesContent(
            frames.map((frame, index) => ({
              bytes: frame,
              observedAt: getTimeAfterNow(
                secondsAfterNow * 1_000 - (frames.length - 1 - index),
              ),
            })),
          ),
          { runtimeId },
        ),
      ),
    );
  const trackedContract =
    ON_FOOT_FRAME.expected.player_status!.tracked_contract;
  const withoutDetails = QUANTUM_FRAME.expected.player_status!;
  const withDetails = { ...withoutDetails, tracked_contract: trackedContract };
  expect(trackedContract).not.toBeNull();
  expect(withoutDetails.tracked_contract).toBeNull();

  // The details in an earlier frame of the same batch, then in an earlier batch
  await expect(
    publishAt(0, [ON_FOOT_FRAME.frame, QUANTUM_FRAME.frame]),
  ).resolves.toEqual(withDetails);
  await expect(publishAt(1, [QUANTUM_FRAME.frame])).resolves.toEqual(
    withDetails,
  );
  expect(
    await prisma.remoteControlProgramPlayerStatusHistory.findMany({
      where: { ownerId },
      select: {
        trackedContractId: true,
        trackedContractTitle: true,
        trackedContractGiver: true,
        trackedContractObjective: true,
      },
    }),
  ).toEqual([
    {
      trackedContractId: trackedContract!.id,
      trackedContractTitle: trackedContract!.title,
      trackedContractGiver: trackedContract!.giver,
      trackedContractObjective: trackedContract!.objective,
    },
  ]);

  // A different runtime of the owner has no details
  await expect(
    publishAt(2, [QUANTUM_FRAME.frame], OTHER_RUNTIME_ID),
  ).resolves.toEqual(withoutDetails);

  // A frame without a tracked contract, the main menu and the close of the connection forget the details
  for (const [secondsAfterNow, forget] of [
    [3, () => publishAt(3.5, [CHANGED_SETTINGS_FRAME.frame])],
    [5, () => publishAt(5.5, [MAIN_MENU_FRAME.frame])],
    [7, () => memory.forgetRuntime(ownerId, RUNTIME_ID)],
  ] as const) {
    await expect(
      publishAt(secondsAfterNow, [ON_FOOT_FRAME.frame]),
    ).resolves.toMatchObject({ tracked_contract: trackedContract });
    await forget();
    await expect(
      publishAt(secondsAfterNow + 1, [QUANTUM_FRAME.frame]),
    ).resolves.toEqual(withoutDetails);
  }
});

test("without the memory of the relay service, only the frames of the same batch get the details of the tracked contract", async () => {
  const owner = await createOwner();
  const publish = async (frames: readonly string[], secondsAfterNow: number) =>
    findPlayerStatusValue(
      await publishGrpcFrames(
        createContextAt(secondsAfterNow * 1_000),
        owner,
        createInput(
          createGrpcFramesContent(
            frames.map((frame, index) => ({
              bytes: frame,
              observedAt: getTimeAfterNow(secondsAfterNow * 1_000 + index),
            })),
          ),
        ),
      ),
    );
  const withoutDetails = QUANTUM_FRAME.expected.player_status!;

  await expect(
    publish([ON_FOOT_FRAME.frame, QUANTUM_FRAME.frame], 0),
  ).resolves.toEqual({
    ...withoutDetails,
    tracked_contract: ON_FOOT_FRAME.expected.player_status!.tracked_contract,
  });
  await expect(publish([QUANTUM_FRAME.frame], 1)).resolves.toEqual(
    withoutDetails,
  );
});

test("the last life event of the runtime stays in player_status until the next life event, also after a new connection", async () => {
  const owner = await createOwner();
  const ownerId = owner.citizen!.id;
  const memory = new StateUploadMemory();
  const publishAt = async (
    secondsAfterNow: number,
    frames: readonly string[],
    runtimeId = RUNTIME_ID,
  ) =>
    findPlayerStatusValue(
      await publishGrpcFrames(
        createContextAt(secondsAfterNow * 1_000, { stateUploadMemory: memory }),
        owner,
        createInput(
          createGrpcFramesContent(
            frames.map((frame, index) => ({
              bytes: frame,
              observedAt: getTimeAfterNow(secondsAfterNow * 1_000 + index),
            })),
          ),
          { runtimeId },
        ),
      ),
    );
  const downed = {
    type: GameEventType.ActorDowned,
    occurred_at: getTimeAfterNow(0).toISOString(),
  };

  // The frame after the event in the same batch, and the next batch
  await expect(
    publishAt(0, [DOWNED_FRAME.frame, ON_FOOT_FRAME.frame]),
  ).resolves.toMatchObject({ last_life_event: downed });
  await expect(publishAt(1, [QUANTUM_FRAME.frame])).resolves.toMatchObject({
    last_life_event: downed,
  });
  expect(
    await prisma.remoteControlProgramPlayerStatusHistory.findMany({
      where: { ownerId },
      select: { lastLifeEventType: true, lastLifeEventAt: true },
    }),
  ).toEqual([
    {
      lastLifeEventType: GameEventType.ActorDowned,
      lastLifeEventAt: new Date(downed.occurred_at),
    },
  ]);

  // A new connection reads it from the current state of the runtime
  memory.forgetRuntime(ownerId, RUNTIME_ID);
  await expect(publishAt(2, [QUANTUM_FRAME.frame])).resolves.toMatchObject({
    last_life_event: downed,
  });

  // A different runtime of the owner has no life event
  await expect(
    publishAt(3, [QUANTUM_FRAME.frame], OTHER_RUNTIME_ID),
  ).resolves.toMatchObject({ last_life_event: null });

  // The next life event replaces it
  await expect(publishAt(4, [SPAWN_FRAME.frame])).resolves.toMatchObject({
    last_life_event: {
      type: GameEventType.ActorSpawn,
      occurred_at: getTimeAfterNow(4_000).toISOString(),
    },
  });
});

test("the last life event does not apply to the next session of the game", async () => {
  const owner = await createOwner();
  const ownerId = owner.citizen!.id;
  const memory = new StateUploadMemory();
  const publishAt = async (
    secondsAfterNow: number,
    frames: readonly string[],
  ) =>
    findPlayerStatusValue(
      await publishGrpcFrames(
        createContextAt(secondsAfterNow * 1_000, { stateUploadMemory: memory }),
        owner,
        createInput(
          createGrpcFramesContent(
            frames.map((frame, index) => ({
              bytes: frame,
              observedAt: getTimeAfterNow(secondsAfterNow * 1_000 + index),
            })),
          ),
        ),
      ),
    );

  // The player leaves to the main menu and joins again: the game gives no
  // spawn event
  await expect(publishAt(0, [DOWNED_FRAME.frame])).resolves.toMatchObject({
    last_life_event: { type: GameEventType.ActorDowned },
  });
  await expect(
    publishAt(1, [MAIN_MENU_FRAME.frame, ON_FOOT_FRAME.frame]),
  ).resolves.toMatchObject({ last_life_event: null });

  // A new connection after a long time, without a frame of the main menu
  await expect(publishAt(2, [DOWNED_FRAME.frame])).resolves.toMatchObject({
    last_life_event: { type: GameEventType.ActorDowned },
  });
  memory.forgetRuntime(ownerId, RUNTIME_ID);
  await expect(
    publishAt(11 * 60, [ON_FOOT_FRAME.frame]),
  ).resolves.toMatchObject({ last_life_event: null });
});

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
    // A version of the connector that the catalog does not have
    ...[GRPC_CONNECTOR.version - 1, GRPC_CONNECTOR.version + 1].map(
      (connectorVersion) => ({
        input: {
          ...input,
          content: { ...input.content, connector_version: connectorVersion },
        },
        errorCode: AcknowledgementErrorCode.MessageNotValid,
      }),
    ),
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
      // The runtime announced a different version of the connector
      input: {
        ...input,
        announcement: {
          ...GRPC_ANNOUNCEMENT,
          connectors: [
            {
              id: ConnectorId.Grpc,
              version: GRPC_CONNECTOR.version - 1,
              capabilities: [],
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
  expect(await countStateHistoryRows(owner.citizen!.id)).toEqual({
    playerStatus: 0,
    walletBalance: 0,
    location: 0,
    gameSession: 0,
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
    expect(publishGrpcFrames(context, actor, input)).rejects.toThrow(
      new ForbiddenError(message),
    );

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
