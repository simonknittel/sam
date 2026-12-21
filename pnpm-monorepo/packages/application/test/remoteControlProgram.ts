import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  createLogEntryHash,
  GAME_ACTION_NAMES,
  GameAnnunciatorState,
  GameCrewRole,
  GameDeploymentState,
  GameDoorLockState,
  GameDoorOpenState,
  GameEventType,
  GameLocomotion,
  GameMasterMode,
  GameOperatorMode,
  GameQuantumTravelState,
  GameSessionState,
  GameVehicleType,
  GranteeKind,
  GrantOperation,
  IP_ADDRESS_MARKER,
  LOG_ENTRIES_CAPABILITY,
  LogAnalyzerEntryType,
  packGrpcFrames,
  unpackGrpcFrames,
  type AnnounceContent,
  type GameActionName,
  type GameSessionValue,
  type GrpcFrameBlockDescription,
  type GrpcLiveFramesDescription,
  type LocationValue,
  type PlayerStatusValue,
  type PlayerVitals,
  type StateCapabilityId,
  type StateFieldScalar,
  type StateValue,
  type TrackedContract,
  type VehicleStatus,
  type WalletBalanceValue,
  type WeaponsStatus,
} from "@sam-monorepo/domain";
import { readFileSync } from "node:fs";
import { zstdCompressSync, zstdDecompressSync } from "node:zlib";
import { createTestActor, TEST_NOW } from "./applicationContext.js";
import {
  CLEARED_USER,
  createCitizenWithPermissions,
} from "./citizensWithPermissions.js";

/** The shared test data of the integration tests of the Remote Control Program */

export const MINUTE_MILLISECONDS = 60 * 1000;
export const HOUR_MILLISECONDS = 60 * MINUTE_MILLISECONDS;
export const DAY_MILLISECONDS = 24 * HOUR_MILLISECONDS;

export const getTimeBeforeNow = (milliseconds: number) =>
  new Date(TEST_NOW.getTime() - milliseconds);

export const getTimeAfterNow = (milliseconds: number) =>
  new Date(TEST_NOW.getTime() + milliseconds);

export const ONE_HOUR_AGO = getTimeBeforeNow(HOUR_MILLISECONDS);
export const TWO_HOURS_AGO = getTimeBeforeNow(2 * HOUR_MILLISECONDS);
export const IN_ONE_HOUR = getTimeAfterNow(HOUR_MILLISECONDS);

/** The permissions of a viewer of the Log Analyzer, and of an owner */
export const VIEWER_PERMISSIONS = [
  "login;manage",
  "remoteControlProgram;use",
  "logAnalyzer;read",
];

/**
 * A citizen with a user who passes the clearance page. A role of its own
 * grants the permission strings.
 */
export const createClearedCitizen = (
  handle: string,
  permissionStrings: readonly string[] = VIEWER_PERMISSIONS,
  roleIds: readonly string[] = [],
) =>
  createCitizenWithPermissions(
    handle,
    permissionStrings,
    roleIds,
    CLEARED_USER,
  );

/** The actor of a new citizen of `createClearedCitizen()` */
export const createCitizenActor = async (
  handle: string,
  permissionStrings: readonly string[] = VIEWER_PERMISSIONS,
  roleIds: readonly string[] = [],
) => {
  const citizen = await createClearedCitizen(
    handle,
    permissionStrings,
    roleIds,
  );

  return createTestActor({
    userId: citizen.userId!,
    citizen,
    permissionStrings,
    roleIds,
  });
};

export type ShareGrantRowGrantee =
  | {
      readonly granteeKind: typeof GranteeKind.citizen;
      readonly granteeCitizenId: string;
    }
  | {
      readonly granteeKind: typeof GranteeKind.role;
      readonly granteeRoleIds: readonly string[];
    }
  | { readonly granteeKind: typeof GranteeKind.everyone }
  | {
      readonly granteeKind: typeof GranteeKind.event_participants;
      readonly granteeEventId: string;
    };

interface ShareGrantRowValidity {
  readonly startsAt: Date;
  readonly endsAt?: Date;
  readonly revokedAt?: Date;
}

export const toCitizenGrantee = (
  granteeCitizenId: string,
): ShareGrantRowGrantee => ({
  granteeKind: GranteeKind.citizen,
  granteeCitizenId,
});

export const EVERYONE_GRANTEE: ShareGrantRowGrantee = {
  granteeKind: GranteeKind.everyone,
};

/**
 * A live grant on the capabilities (by default `log_entries`), without the
 * use case. A history grant has the operation `read_history` and no end. A
 * grant for actions (the operation `request`) gives by default all actions.
 */
export const createShareGrantRow = (
  ownerId: string,
  grantee: ShareGrantRowGrantee,
  validity: ShareGrantRowValidity = { startsAt: ONE_HOUR_AGO },
  capabilityIds: readonly CapabilityId[] = [CapabilityId.LogEntries],
  operation: GrantOperation = GrantOperation.Read,
  actionNames: readonly GameActionName[] = operation === GrantOperation.Request
    ? GAME_ACTION_NAMES
    : [],
) => {
  const granteeRoleIds =
    grantee.granteeKind === GranteeKind.role ? grantee.granteeRoleIds : [];

  return prisma.shareGrant.create({
    data: {
      ownerId,
      granteeKind: grantee.granteeKind,
      granteeCitizenId:
        grantee.granteeKind === GranteeKind.citizen
          ? grantee.granteeCitizenId
          : null,
      granteeRoles: { create: granteeRoleIds.map((roleId) => ({ roleId })) },
      granteeEventId:
        grantee.granteeKind === GranteeKind.event_participants
          ? grantee.granteeEventId
          : null,
      capabilityIds: [...capabilityIds],
      operations: [operation],
      actionNames: [...actionNames],
      ...validity,
    },
  });
};

/** A history grant on the capabilities (by default `log_entries`), without the use case */
export const createHistoryGrantRow = (
  ownerId: string,
  grantee: ShareGrantRowGrantee,
  validity: Omit<ShareGrantRowValidity, "endsAt"> = { startsAt: ONE_HOUR_AGO },
  capabilityIds: readonly CapabilityId[] = [CapabilityId.LogEntries],
) =>
  createShareGrantRow(
    ownerId,
    grantee,
    validity,
    capabilityIds,
    GrantOperation.ReadHistory,
  );

/** A line of the pattern `JoinPu` at the time, with the IP marker */
export const createJoinPuLine = (time: Date, address = IP_ADDRESS_MARKER) =>
  `<${time.toISOString()}> [Notice] <Join PU> address[${address}] port[64336] shard[pub_euw1b_10512345_100] locationId[-281470681677823] [Team_GameServices][GIM][Matchmaking]`;

/** The row of a `JoinPu` entry of the owner that the relay stored at `createdAt` */
export const createLogEntryRowData = async (
  ownerId: string,
  eventAt: Date,
  createdAt = TEST_NOW,
) => {
  const rawLine = createJoinPuLine(eventAt);

  return {
    type: LogAnalyzerEntryType.JoinPu,
    rawLine,
    eventAt,
    lineNumber: 1,
    hash: await createLogEntryHash(LogAnalyzerEntryType.JoinPu, rawLine),
    createdById: ownerId,
    createdAt,
  };
};

export const createLogEntryRow = async (
  ownerId: string,
  eventAt: Date,
  createdAt?: Date,
) =>
  prisma.logAnalyzerEntry.create({
    data: await createLogEntryRowData(ownerId, eventAt, createdAt),
  });

/** The `announce` of a browser runtime with the log file connector */
export const LOG_FILE_ANNOUNCEMENT: AnnounceContent = {
  connectors: [
    {
      id: ConnectorId.LogFile,
      version: CONNECTOR_CATALOG[ConnectorId.LogFile].version,
      capabilities: [
        {
          id: CapabilityId.LogEntries,
          version: LOG_ENTRIES_CAPABILITY.version,
        },
      ],
    },
  ],
  local_access_layer: {
    capability_rules: [
      {
        capability_id: CapabilityId.LogEntries,
        is_on: true,
        is_filtered: true,
      },
    ],
    connector_rules: [],
    action_rules: [],
  },
};

/**
 * The `announce` of a desktop companion with the gRPC connector and its
 * switch on. The connector uploads the frames, thus it announces no
 * capabilities: the catalog gives them. Its switch is a rule of the
 * connector.
 */
export const GRPC_ANNOUNCEMENT: AnnounceContent = {
  connectors: [
    {
      id: ConnectorId.Grpc,
      version: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilities: [],
    },
  ],
  local_access_layer: {
    capability_rules: [],
    connector_rules: [{ connector_id: ConnectorId.Grpc, is_on: true }],
    action_rules: [],
  },
};

/**
 * The `announce` of a desktop companion with the gRPC connector, and the
 * switches of the frames and of the actions on
 */
export const GRPC_ACTIONS_ANNOUNCEMENT: AnnounceContent = {
  ...GRPC_ANNOUNCEMENT,
  local_access_layer: {
    ...GRPC_ANNOUNCEMENT.local_access_layer,
    action_rules: [{ capability_id: CapabilityId.GameActions, is_on: true }],
  },
};

/**
 * The values of the PTU 5.0: the pilot seat of a powered ship. The values
 * are made up, like the shared test data of the gRPC frames.
 */
export const PLAYER_VITALS: PlayerVitals = {
  health: { current: 99.85, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 73.69, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: 72,
  gravity: 1,
  pressure: 1,
  intoxication_level: 0,
  locomotion: GameLocomotion.Seated,
  crew_role: GameCrewRole.Pilot,
  seat_name: "RSI_Apollo_SCItem_SeatDashboard_Pilot_100000000002",
  outside_temperature: 21,
  has_breathable_air: true,
  ambient_radiation_rate: 0,
  player_name: "TestPilot",
  operator_mode: GameOperatorMode.QuantumNavigation,
  crime_stat: 0,
};

const FLIGHT_SETTING_ON = { is_enabled: true, is_active: true };
const FLIGHT_SETTING_OFF = { is_enabled: false, is_active: false };

/** The flight settings of a pilot in coupled mode */
const FLIGHT_SETTINGS: VehicleStatus["flight_settings"] = {
  coupled: FLIGHT_SETTING_ON,
  esp: FLIGHT_SETTING_ON,
  gravity_compensation: FLIGHT_SETTING_ON,
  g_safe: FLIGHT_SETTING_ON,
  cruise_control: FLIGHT_SETTING_OFF,
  speed_limiter: FLIGHT_SETTING_ON,
  proximity_assist: FLIGHT_SETTING_OFF,
  landing_proximity_assist: { is_enabled: true, is_active: false },
  stability_assist: FLIGHT_SETTING_ON,
  ifcs_core: FLIGHT_SETTING_ON,
  wind_compensation: FLIGHT_SETTING_ON,
  command_behaviour: FLIGHT_SETTING_ON,
  has_spacebrake_boost: true,
  has_g_safe_off_while_boosting: true,
  has_advanced_hud_scm: true,
  has_advanced_hud_nav: false,
  has_advanced_hud_labels: false,
  has_course_prediction: true,
  has_light_amplification: false,
};

const ANNUNCIATORS: VehicleStatus["annunciators"] = {
  power: GameAnnunciatorState.Nominal,
  weapons: GameAnnunciatorState.Nominal,
  thrusters: GameAnnunciatorState.Nominal,
  shields: GameAnnunciatorState.MinorOn,
  coolers: GameAnnunciatorState.Off,
  quantum_drive: GameAnnunciatorState.Nominal,
  radar: GameAnnunciatorState.Nominal,
  proximity: GameAnnunciatorState.Nominal,
  hit: GameAnnunciatorState.Nominal,
  missile: GameAnnunciatorState.Nominal,
};

/**
 * The pilot seat during a quantum jump in space with the shields off: no
 * altitude, and decoupled
 */
export const FLYING_VEHICLE: VehicleStatus = {
  name: "RSI Apollo Medivac",
  class_name: "RSI_Apollo_Medivac",
  manufacturer: "Roberts Space Industries",
  type: GameVehicleType.Spaceship,
  speed: 975,
  vertical_speed: -1.5,
  heading: 271.25,
  hydrogen_fuel: 0.94,
  quantum_fuel: 0.62,
  boost: { is_engaged: false, output: 0, reserves: 0.5, is_critical: false },
  g_load: 1.2,
  g_load_peak: 3.75,
  altitude_above_ground: null,
  altitude_above_sea_level: null,
  atmospheric_density: 0,
  countermeasures: { decoys: 38, noise: 18 },
  power: {
    main: true,
    thrusters: true,
    weapons: true,
    shields: false,
    coolers: true,
    life_support: true,
    gravity_generators: true,
    sensors: true,
  },
  has_lights_on: false,
  is_landed: false,
  landing_gear: GameDeploymentState.Retracted,
  vtol: null,
  transformation: null,
  doors: {
    open_state: GameDoorOpenState.Closed,
    lock_state: GameDoorLockState.Unlocked,
  },
  annunciators: ANNUNCIATORS,
  master_mode: { mode: GameMasterMode.Navigation, is_spooled: true },
  shields: { total: 0, faces: [0] },
  hull_health: 1,
  flight_settings: { ...FLIGHT_SETTINGS, coupled: FLIGHT_SETTING_OFF },
  quantum_travel: {
    state: GameQuantumTravelState.Traveling,
    spool: 1,
    calibration: 1,
    destination: { id: "RestStop_Nyx_Example_001", name: "Example Rest Stop" },
    time_to_arrival_seconds: 287.5,
    distance_meters: 62_000_123_456.25,
  },
};

/**
 * A turret seat in the hangar: the seat does not control the
 * countermeasures, and the game gives no doors, no annunciators and no
 * quantum drive
 */
export const TURRET_VEHICLE: VehicleStatus = {
  name: "RSI Apollo Medivac",
  class_name: "RSI_Apollo_Medivac",
  manufacturer: null,
  type: GameVehicleType.Spaceship,
  speed: 0,
  vertical_speed: null,
  heading: 0,
  hydrogen_fuel: null,
  quantum_fuel: null,
  boost: { is_engaged: false, output: 0, reserves: 1, is_critical: false },
  g_load: 0,
  g_load_peak: null,
  altitude_above_ground: 8.45,
  altitude_above_sea_level: 2_140.5,
  atmospheric_density: 1.2,
  countermeasures: null,
  power: {
    main: true,
    thrusters: false,
    weapons: true,
    shields: true,
    coolers: true,
    life_support: true,
    gravity_generators: false,
    sensors: true,
  },
  has_lights_on: true,
  is_landed: true,
  landing_gear: GameDeploymentState.Deployed,
  vtol: null,
  transformation: null,
  doors: null,
  annunciators: null,
  master_mode: { mode: GameMasterMode.Scm, is_spooled: false },
  shields: { total: 1, faces: [1, 0.5] },
  hull_health: 0.875,
  flight_settings: FLIGHT_SETTINGS,
  quantum_travel: null,
};

export const WEAPONS_STATUS: WeaponsStatus = {
  settings: {
    is_gimbal_locked: true,
    has_staggered_fire: false,
    has_pip_lag: false,
    has_pip_single: false,
    has_pip_fade: false,
    has_precision_lines: false,
    has_magnified_ui: false,
    has_fallback_convergence_distance: false,
  },
  preset_index: 0,
  preset_name: null,
  weapons: [
    {
      name: "KLWE_LaserRepeater_S4_100000000013",
      is_powered: true,
      is_ready: true,
      is_in_preset: true,
    },
    {
      name: "KLWE_LaserRepeater_S4_100000000014",
      is_powered: true,
      is_ready: false,
      is_in_preset: true,
    },
  ],
};

export const TRACKED_CONTRACT: TrackedContract = {
  id: "6f1c2b8e-3d4a-4e5f-9a0b-1c2d3e4f5a6b",
  title: "Example Delivery Contract",
  giver: "Example Shipping Company",
  objective: "Go to Example Station",
  objectives_completed: 0,
  objectives_total: 1,
  ends_at: null,
};

/** The pilot of a ship in space with a tracked contract, after the spawn */
export const PLAYER_STATUS_VALUE: PlayerStatusValue = {
  vitals: PLAYER_VITALS,
  vehicle: FLYING_VEHICLE,
  weapons: WEAPONS_STATUS,
  tracked_contract: TRACKED_CONTRACT,
  last_life_event: {
    type: GameEventType.ActorSpawn,
    occurred_at: "2026-12-18T19:00:00.000Z",
  },
};

/** Above the limit of a 32-bit integer */
export const WALLET_BALANCE_VALUE: WalletBalanceValue = {
  balance: 3_000_000_000,
};

export const LOCATION_VALUE: LocationValue = {
  locations: [
    { id: "NyxSolarSystem", name: "Nyx System" },
    { id: "NyxStar", name: "Nyx" },
    { id: "Nyx_Levski", name: "Levski" },
  ],
  jurisdiction: { id: "PeoplesAlliance", name: "People's Alliance" },
  is_armistice_zone: true,
};

/** With the debug info. The universe time is above the 32-bit limit. */
export const GAME_SESSION_VALUE: GameSessionValue = {
  state: GameSessionState.InGame,
  game_mode: "SC_Default",
  debug: {
    frames_per_second: 50.25,
    frame_time_milliseconds: 19.9,
    video_memory_used: 10_000,
    video_memory_budget: 24_000,
    ping_milliseconds: 98.5,
    server_frames_per_second: 12.5,
    universe_time: 32_000_000_000_000,
    shard: "ptu_use1b_10000000_001",
  },
};

/** The values of the states of a frame of the shared test data */
export interface GrpcFrameExpectedValues {
  readonly player_status?: PlayerStatusValue;
  readonly wallet_balance?: WalletBalanceValue;
  readonly location?: LocationValue;
  readonly game_session?: GameSessionValue;
}

/**
 * The shared test data of the gRPC frames of 5.0
 * (`remote-control-program-fixtures/grpc-frames/cases-5.0.json`): synthetic
 * frames with the values that mapping version 3 derives from them
 */
export const GRPC_FRAME_FIXTURES = JSON.parse(
  readFileSync(
    new URL(
      "../../../../remote-control-program-fixtures/grpc-frames/cases-5.0.json",
      import.meta.url,
    ),
    { encoding: "utf8" },
  ),
) as {
  readonly game_version: string;
  readonly mapping_version: number;
  readonly cases: readonly {
    readonly description: string;
    /** In Base64 */
    readonly frame: string;
    readonly expected: GrpcFrameExpectedValues;
  }[];
};

/** A current state without the use case of the upload */
export const createCurrentStateRow = (
  ownerId: string,
  stateValue: StateValue,
  observedAt: Date,
  runtimeId: string = crypto.randomUUID(),
) =>
  prisma.remoteControlProgramCurrentState.create({
    data: {
      ownerId,
      capabilityId: stateValue.capability_id,
      connectorId: ConnectorId.Grpc,
      runtimeId,
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilityVersion: stateValue.capability_version,
      mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
      value: stateValue.value,
      gameEnvironment: "LIVE",
      gameBuild: null,
      observedAt,
      receivedAt: observedAt,
    },
  });

/**
 * The game version of the frames of LIVE 4.10.3
 * (`remote-control-program-fixtures/grpc-frames/cases.json`). Mapping
 * version 1 of these frames is retired: no mapping applies.
 */
export const LIVE_4_10_3_GAME_VERSION = "4.10.201.48085";

/** The case of the shared test data with the description */
export const findGrpcFrameFixture = (description: string) => {
  const fixture = GRPC_FRAME_FIXTURES.cases.find(
    (frameCase) => frameCase.description === description,
  );
  if (!fixture) throw new Error(`No gRPC frame case: ${description}`);

  return fixture;
};

/** The values of the states of a frame in the order of the catalog */
export const toExpectedStateValues = ({
  expected,
}: {
  readonly expected: GrpcFrameExpectedValues;
}) =>
  Object.entries(expected).map(([capabilityId, value]) => ({
    capability_id: capabilityId as CapabilityId,
    value,
  }));

/** The frames of the shared test data that the tests use */
export const PILOT_FRAME = findGrpcFrameFixture(
  "Seated as the pilot of a powered RSI Apollo Medivac, landed in a hangar of Levski in SCM, guns mode, with the debug info",
);
/** The one frame with the details of the tracked contract */
export const ON_FOOT_FRAME = findGrpcFrameFixture(
  "On foot in Levski without the debug info, in the one frame with the details of the contract that the player tracked",
);
/** A tracked contract without its details */
export const QUANTUM_FRAME = findGrpcFrameFixture(
  "Seated in NAV mode during a quantum jump in space, with a tracked contract without its details",
);
/** No tracked contract, and different values than `PILOT_FRAME` */
export const CHANGED_SETTINGS_FRAME = findGrpcFrameFixture(
  "Pilot seat with changed settings: lights on, decoupled, cruise mode, light amplification, the landing gear retracting, several shield faces, and the weapon settings on in the scanning mode",
);
/** The downed event */
export const DOWNED_FRAME = findGrpcFrameFixture(
  "Downed on foot in Levski: the frame with the downed event",
);
/** The spawn event, without the balance and the location */
export const SPAWN_FRAME = findGrpcFrameFixture(
  "On foot after the spawn: the frame with the spawn event, and the game does not know the balance and the location yet",
);
/** Only the game session */
export const MAIN_MENU_FRAME = findGrpcFrameFixture(
  "The main menu: only the game session",
);

/** Bytes that do not decode as a protobuf message: a field number 0 */
export const NOT_DECODABLE_FRAME_BYTES = Buffer.from([0x00, 0x01]).toString(
  "base64",
);

interface GrpcFrame {
  /** In Base64 */
  readonly bytes: string;
  readonly observedAt: Date;
}

/** The stream of the blocks of the tests */
export const GRPC_STREAM_ID = "0b9c2f4e-6d1a-4c3b-9e8f-7a6b5c4d3e21";

interface GrpcFrameBlockOptions {
  /** The time of the upload on the clock of the machine */
  readonly sentAt: Date;
  readonly firstSequence: number;
  /** Default: the time of the last frame, or `sentAt` without frames */
  readonly observedUntil?: Date;
  readonly streamId?: string;
  readonly gameVersion?: string | null;
}

/** The compressed frames of a block or of a live message */
const compressGrpcFrames = (frames: readonly GrpcFrame[]) => {
  const startedAt = frames[0]?.observedAt;
  if (!startedAt) return new Uint8Array();

  return Uint8Array.from(
    zstdCompressSync(
      packGrpcFrames(
        frames.map(({ bytes, observedAt }) => ({
          offsetMilliseconds: observedAt.getTime() - startedAt.getTime(),
          bytes: Uint8Array.from(Buffer.from(bytes, "base64")),
        })),
      ),
    ),
  );
};

const createGrpcFrameContext = (gameVersion: string | null) => ({
  connector_id: ConnectorId.Grpc as const,
  connector_version: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
  game_environment: "LIVE",
  game_build: "13220821",
  game_version: gameVersion,
});

/** A block of frames of the gRPC connector of 5.0 */
export const createGrpcFrameBlock = (
  frames: readonly GrpcFrame[],
  {
    sentAt,
    firstSequence,
    observedUntil = frames.at(-1)?.observedAt ?? sentAt,
    streamId = GRPC_STREAM_ID,
    gameVersion = GRPC_FRAME_FIXTURES.game_version,
  }: GrpcFrameBlockOptions,
): {
  readonly content: GrpcFrameBlockDescription;
  readonly frames: Uint8Array<ArrayBuffer>;
} => ({
  content: {
    ...createGrpcFrameContext(gameVersion),
    stream_id: streamId,
    first_sequence: firstSequence,
    frame_count: frames.length,
    started_at: (frames[0]?.observedAt ?? observedUntil).toISOString(),
    observed_until: observedUntil.toISOString(),
    sent_at: sentAt.toISOString(),
  },
  frames: compressGrpcFrames(frames),
});

/** A live message with frames of the gRPC connector of 5.0 */
export const createGrpcLiveFrames = (
  frames: readonly GrpcFrame[],
  {
    sentAt,
    gameVersion = GRPC_FRAME_FIXTURES.game_version,
  }: Pick<GrpcFrameBlockOptions, "sentAt" | "gameVersion">,
): {
  readonly content: GrpcLiveFramesDescription;
  readonly frames: Uint8Array<ArrayBuffer>;
} => ({
  content: {
    ...createGrpcFrameContext(gameVersion),
    frame_count: frames.length,
    started_at: (frames[0]?.observedAt ?? sentAt).toISOString(),
    sent_at: sentAt.toISOString(),
  },
  frames: compressGrpcFrames(frames),
});

/** The stored frames of the owners, in the order of their blocks */
export const findStoredGrpcFrames = async () => {
  const blocks = await prisma.remoteControlProgramFrameBlock.findMany({
    orderBy: [{ receivedAt: "asc" }, { startedAt: "asc" }],
  });

  return blocks.flatMap(({ runtimeId, startedAt, frameCount, block }) =>
    unpackGrpcFrames(zstdDecompressSync(block), frameCount).map(
      ({ bytes, offsetMilliseconds }) => ({
        runtimeId,
        observedAt: new Date(startedAt.getTime() + offsetMilliseconds),
        bytes: Buffer.from(bytes).toString("base64"),
      }),
    ),
  );
};

/** The runtime of the periods of the tests. It needs no row. */
const HISTORY_RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

interface FieldHistoryPeriodOptions {
  readonly capabilityId?: StateCapabilityId;
  readonly fieldPath?: string;
  readonly gameEnvironment?: string | null;
  /** Default: the time of the first row */
  readonly startedAt?: Date;
  /** Default: the time of the last row */
  readonly endedAt?: Date;
}

/**
 * A period with the history of one field, without the use case. The default
 * field is the wallet balance. The oldest row first.
 */
export const createFieldHistoryPeriod = async (
  ownerId: string,
  rows: readonly (readonly [
    observedAt: Date,
    value: StateFieldScalar | null,
  ])[],
  {
    capabilityId = CapabilityId.WalletBalance,
    fieldPath = "balance",
    gameEnvironment = "LIVE",
    startedAt = rows[0]?.[0],
    endedAt = rows.at(-1)?.[0],
  }: FieldHistoryPeriodOptions = {},
) => {
  if (!startedAt || !endedAt) throw new Error("The period has no time");

  const { id: periodId } =
    await prisma.remoteControlProgramObservationPeriod.create({
      data: {
        ownerId,
        runtimeId: HISTORY_RUNTIME_ID,
        connectorId: ConnectorId.Grpc,
        connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
        mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
        gameEnvironment,
        gameBuild: null,
        startedAt,
        endedAt,
      },
      select: { id: true },
    });
  await prisma.remoteControlProgramFieldHistory.createMany({
    data: rows.map(([observedAt, value]) => ({
      periodId,
      ownerId,
      capabilityId,
      fieldPath,
      observedAt,
      isPeriodStart: observedAt.getTime() === startedAt.getTime(),
      numberValue: typeof value === "number" ? value : null,
      textValue: typeof value === "string" ? value : null,
      booleanValue: typeof value === "boolean" ? value : null,
    })),
  });
};
