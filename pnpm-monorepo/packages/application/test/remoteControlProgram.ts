import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  createLogEntryHash,
  GameLocomotion,
  GameMasterModeLamp,
  GranteeKind,
  GrantOperation,
  IP_ADDRESS_MARKER,
  LOG_ENTRIES_CAPABILITY,
  LogAnalyzerEntryType,
  WALLET_BALANCE_CAPABILITY,
  type AnnounceContent,
  type GrpcFramesContent,
  type PlayerStatusValue,
  type PlayerVitals,
  type VehicleStatus,
  type WalletBalanceValue,
} from "@sam-monorepo/domain";
import { readFileSync } from "node:fs";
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
 * use case. A history grant has the operation `read_history` and no end.
 */
export const createShareGrantRow = (
  ownerId: string,
  grantee: ShareGrantRowGrantee,
  validity: ShareGrantRowValidity = { startsAt: ONE_HOUR_AGO },
  capabilityIds: readonly CapabilityId[] = [CapabilityId.LogEntries],
  operation: GrantOperation = GrantOperation.Read,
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
 * The `announce` of a desktop companion of protocol 6 with the gRPC
 * connector, and the switches of the frames and of the actions on
 */
export const GRPC_ACTIONS_ANNOUNCEMENT: AnnounceContent = {
  ...GRPC_ANNOUNCEMENT,
  local_access_layer: {
    ...GRPC_ANNOUNCEMENT.local_access_layer,
    action_rules: [{ capability_id: CapabilityId.GameActions, is_on: true }],
  },
};

/** The values of the recordings of LIVE 4.10.3: the pilot seat of a powered ship */
export const PLAYER_VITALS: PlayerVitals = {
  health: { current: 99.85, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 73.69, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: 72,
  gravity: 1,
  pressure: 1,
  locomotion: GameLocomotion.Seated,
  crew_role: 1,
  seat_name: "AEGS_Tiburon_SeatDashboard_Pilot_942389233278",
  outside_temperature: 21,
  has_breathable_air: true,
};

/** The pilot seat in space with the shields off: no altitude above the ground */
export const FLYING_VEHICLE: VehicleStatus = {
  name: "AEGS_Tiburon_942389233209",
  class_name: "AEGS_Tiburon",
  speed: 975,
  hydrogen_fuel: 0.94,
  boost_capacity: 0.5,
  g_load: 1.2,
  altitude_above_ground: null,
  countermeasures: { decoys: 38, noise: 18 },
  power: { main: true, thrusters: true, weapons: true, shields: false },
  has_lights_on: false,
  is_decoupled: true,
  master_mode_lamp: GameMasterModeLamp.Nav,
};

/** A turret seat in the hangar: the seat does not control the countermeasures */
export const TURRET_VEHICLE: VehicleStatus = {
  name: "AEGS_Tiburon_942389233209",
  class_name: "AEGS_Tiburon",
  speed: 0,
  hydrogen_fuel: 0,
  boost_capacity: 1,
  g_load: 0,
  altitude_above_ground: 8.45,
  countermeasures: null,
  power: { main: true, thrusters: false, weapons: true, shields: true },
  has_lights_on: true,
  is_decoupled: false,
  master_mode_lamp: GameMasterModeLamp.Scm,
};

/** The pilot of a ship in space */
export const PLAYER_STATUS_VALUE: PlayerStatusValue = {
  vitals: PLAYER_VITALS,
  vehicle: FLYING_VEHICLE,
};

/** Above the limit of a 32-bit integer */
export const WALLET_BALANCE_VALUE: WalletBalanceValue = {
  balance: 3_000_000_000,
};

/**
 * The shared test data of the gRPC frames
 * (`remote-control-program-fixtures/grpc-frames/cases.json`): frames of
 * LIVE 4.10.3 with the values that the mapping derives from them
 */
export const GRPC_FRAME_FIXTURES = JSON.parse(
  readFileSync(
    new URL(
      "../../../../remote-control-program-fixtures/grpc-frames/cases.json",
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
    readonly expected: {
      readonly player_status: PlayerStatusValue;
      readonly wallet_balance: WalletBalanceValue;
    };
  }[];
};

/** The case of the shared test data with the description */
export const findGrpcFrameFixture = (description: string) => {
  const fixture = GRPC_FRAME_FIXTURES.cases.find(
    (frameCase) => frameCase.description === description,
  );
  if (!fixture) throw new Error(`No gRPC frame case: ${description}`);

  return fixture;
};

/** The frames of the recordings that the tests use */
export const ON_FOOT_FRAME = findGrpcFrameFixture(
  "On foot in the hangar, without a vehicle",
);
export const PILOT_FRAME = findGrpcFrameFixture(
  "Seated as the pilot of a powered Aegis Tiburon, landed in the hangar",
);
export const GRENADE_FRAME = findGrpcFrameFixture(
  "After a grenade: the lowest health",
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

/** A frame batch of the gRPC connector of LIVE 4.10.3 */
export const createGrpcFramesContent = (
  frames: readonly GrpcFrame[],
  gameVersion: string | null = GRPC_FRAME_FIXTURES.game_version,
): GrpcFramesContent => ({
  connector_id: ConnectorId.Grpc,
  connector_version: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
  game_environment: "LIVE",
  game_build: "13220821",
  game_version: gameVersion,
  frames: frames.map(({ bytes, observedAt }) => ({
    observed_at: observedAt.toISOString(),
    bytes,
  })),
});

/** The history rows of the states of the owner */
export const countStateHistoryRows = async (ownerId: string) => ({
  playerStatus: await prisma.remoteControlProgramPlayerStatusHistory.count({
    where: { ownerId },
  }),
  walletBalance: await prisma.remoteControlProgramWalletBalanceHistory.count({
    where: { ownerId },
  }),
});

/** The runtime of the history rows of the tests. It needs no row. */
const HISTORY_RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

/** The columns of a history row of a state, without the value columns */
export const createStateHistoryRowContext = (
  ownerId: string,
  observedAt: Date,
  gameEnvironment: string | null = "LIVE",
) => ({
  ownerId,
  runtimeId: HISTORY_RUNTIME_ID,
  connectorId: ConnectorId.Grpc,
  connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
  mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
  gameEnvironment,
  gameBuild: null,
  observedAt,
  receivedAt: observedAt,
});

interface WalletBalanceHistoryRowOptions {
  readonly balance?: number;
  readonly gameEnvironment?: string | null;
}

/** The data of a history row of `wallet_balance`, also for `createMany()` */
export const createWalletBalanceHistoryRowData = (
  ownerId: string,
  observedAt: Date,
  {
    balance = WALLET_BALANCE_VALUE.balance,
    gameEnvironment = "LIVE",
  }: WalletBalanceHistoryRowOptions = {},
) => ({
  ...createStateHistoryRowContext(ownerId, observedAt, gameEnvironment),
  capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
  balance: BigInt(balance),
});

/** A history row of `wallet_balance`, without the use case */
export const createWalletBalanceHistoryRow = (
  ...parameters: Parameters<typeof createWalletBalanceHistoryRowData>
) =>
  prisma.remoteControlProgramWalletBalanceHistory.create({
    data: createWalletBalanceHistoryRowData(...parameters),
  });
