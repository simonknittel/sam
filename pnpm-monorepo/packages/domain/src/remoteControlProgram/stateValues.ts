import * as z from "zod";
import {
  CapabilityId,
  ConnectorId,
  GAME_SESSION_CAPABILITY,
  LOCATION_CAPABILITY,
  PLAYER_STATUS_CAPABILITY,
  type StateCapabilityId,
  WALLET_BALANCE_CAPABILITY,
} from "./catalog.js";
import { gameBuildSchema, gameEnvironmentSchema } from "./logFileHeader.js";

/**
 * The values of the states (see "Capabilities" of
 * `docs/architecture/remote-control-program/README.md`). The relay derives them from the
 * frames of the gRPC interface with the mapping of the game version (see
 * `grpcFrameMappings.ts` and the field map in
 * `docs/architecture/remote-control-program/grpc-interface.md`). The interface omits a
 * field with its default value, thus a mapping gives 0 or false for an absent
 * number or flag.
 *
 * The ranges refuse implausible values. They are far above the values of the
 * recordings. A field outside of the ranges empties only its part of the
 * value (see `grpcFrameMappingV2.ts`), or gives no value when the value has
 * no parts.
 */

const MAXIMUM_STAT_VALUE = 100_000;

/** A text of the game, for example a class name. The recordings have a maximum of 51 characters. */
const MAXIMUM_GAME_TEXT_LENGTH = 128;

/**
 * A sentence of the game, for example the title or the objective of a
 * contract. The recordings have a maximum of 37 characters, but a translation
 * or a long name of a location can make it much longer.
 */
const MAXIMUM_GAME_SENTENCE_LENGTH = 512;

/** A value with its maximum, for example the health (99.85 of 100) */
const statSchema = z.object({
  current: z.number().min(0).max(MAXIMUM_STAT_VALUE),
  maximum: z.number().min(0).max(MAXIMUM_STAT_VALUE),
});

export type StatValue = z.infer<typeof statSchema>;

/** A raw enum value of the game. The meaning of most values is not known yet. */
const gameEnumSchema = z.int32().min(0).max(1_000);

const gameTextSchema = z.string().min(1).max(MAXIMUM_GAME_TEXT_LENGTH);

const gameSentenceSchema = z.string().min(1).max(MAXIMUM_GAME_SENTENCE_LENGTH);

/** A ratio from 0 to 1, for example of the hydrogen fuel */
const ratioSchema = z.number().min(0).max(1);

/** An id of the game with its name, for example `Nyx_Levski` and `Levski` */
export const gameNamedIdSchema = z.object({
  id: gameTextSchema,
  name: gameTextSchema,
});

export type GameNamedId = z.infer<typeof gameNamedIdSchema>;

/**
 * The values of the gRPC interface for the locomotion of the player. The
 * recordings show only these values. The schema accepts each value.
 */
export enum GameLocomotion {
  OnFoot = 1,
  Eva = 2,
  Seated = 3,
}

/**
 * The values of the operator mode of the seat (6.2.5). The recordings show
 * only these values. The schema accepts each value.
 */
export enum GameOperatorMode {
  Guns = 3,
  Missiles = 4,
  Scanning = 6,
  /** In NAV mode */
  Quantum = 8,
}

/**
 * The values of the master mode of the vehicle (3.2.12.1). The recordings
 * show only these values. The schema accepts each value.
 */
export enum GameMasterMode {
  Nav = 1,
  Scm = 2,
}

/**
 * The values of the landing gear (3.2.8.1.2). The recordings show only these
 * values. The schema accepts each value.
 */
export enum GameLandingGear {
  Up = 1,
  Down = 3,
  /** While it moves up or down */
  Moving = 4,
}

/**
 * The values of the doors of the vehicle (3.2.6.1). The recordings show only
 * these values. The schema accepts each value.
 */
export enum GameDoors {
  Open = 1,
  Closed = 2,
}

/**
 * The values of the quantum travel (3.2.13.1). The recordings show only
 * these values. The schema accepts each value.
 */
export enum GameQuantumTravelState {
  /** The quantum drive has no power */
  Off = 1,
  Idle = 2,
  Aligning = 3,
  Traveling = 4,
  Cooldown = 5,
}

/**
 * The values of the game state (9.1). The recordings show only these values.
 * The schema accepts each value.
 */
export enum GameSessionState {
  MainMenu = 1,
  Loading = 2,
  /** In the universe */
  Universe = 3,
}

/** The number of countermeasures that are left. The recordings show 50 decoys and 24 noise. */
const countermeasureCountSchema = z.int32().min(0).max(10_000);

/** The vitals, the seat and the surroundings of the player */
export const playerVitalsSchema = z.object({
  health: statSchema,
  /** The oxygen of the suit, a ratio of the maximum 1 */
  oxygen: statSchema,
  /** 100 is full */
  hunger: statSchema,
  /** 100 is full */
  thirst: statSchema,
  /** In °C */
  body_temperature: z.number().min(-1_000).max(1_000),
  /** In beats each minute */
  heart_rate: z.number().min(0).max(1_000),
  /** In g */
  gravity: z.number().min(0).max(1_000),
  /** A ratio of the normal pressure */
  pressure: z.number().min(0).max(1_000),
  /** A raw value (see `GameLocomotion`) */
  locomotion: gameEnumSchema,
  /** A raw value. 1 in the pilot seat of a powered ship. */
  crew_role: gameEnumSchema,
  /**
   * The seat as the gRPC interface gives it, with the entity id of the game,
   * for example `RSI_Apollo_SCItem_SeatDashboard_Pilot_100000000002`. Null
   * without a seat.
   */
  seat_name: gameTextSchema.nullable(),
  /** In °C */
  outside_temperature: z.number().min(-1_000).max(100_000),
  has_breathable_air: z.boolean(),
  /** The handle of the player in the game. Null when the game gives none. */
  player_name: gameTextSchema.nullable(),
  /**
   * A raw value (see `GameOperatorMode`). Null when the game gives none, for
   * example on foot.
   */
  operator_mode: gameEnumSchema.nullable(),
});

export type PlayerVitals = z.infer<typeof playerVitalsSchema>;

/** The most shield faces of a vehicle. The recordings show one face. */
export const MAXIMUM_SHIELD_FACES = 16;

/** The powered vehicle in which the player sits */
export const vehicleStatusSchema = z.object({
  /**
   * The display name of the vehicle as the gRPC interface gives it, for
   * example `RSI Apollo Medivac`. It has no entity id of the game.
   */
  name: gameTextSchema,
  /** As the gRPC interface gives it, for example `RSI_Apollo_Medivac` */
  class_name: gameTextSchema,
  /**
   * For example `Roberts Space Industries`. Null when the game gives none.
   */
  manufacturer: gameTextSchema.nullable(),
  /** In m/s */
  speed: z.number().min(0).max(1_000_000_000),
  hydrogen_fuel: ratioSchema,
  boost_capacity: ratioSchema,
  /** In g */
  g_load: z.number().min(0).max(100_000),
  /** In m. Null in space, where the game gives no ground. */
  altitude_above_ground: z.number().min(0).max(1_000_000_000).nullable(),
  /**
   * The countermeasures that are left. Null when the seat of the player
   * does not control them: the gRPC interface gives no count in such a
   * seat (for example a turret), which is the same as 0.
   */
  countermeasures: z
    .object({
      decoys: countermeasureCountSchema,
      noise: countermeasureCountSchema,
    })
    .nullable(),
  /** The power of the vehicle and of its systems */
  power: z.object({
    main: z.boolean(),
    thrusters: z.boolean(),
    weapons: z.boolean(),
    shields: z.boolean(),
  }),
  has_lights_on: z.boolean(),
  is_landed: z.boolean(),
  /** A raw value (see `GameLandingGear`) */
  landing_gear: gameEnumSchema,
  /** A raw value (see `GameDoors`) */
  doors: gameEnumSchema,
  /** A raw value (see `GameMasterMode`) */
  master_mode: gameEnumSchema,
  shields: z.object({
    /** The ratio of all shields */
    total: ratioSchema,
    /** The ratio of each shield face */
    faces: z.array(ratioSchema).max(MAXIMUM_SHIELD_FACES),
  }),
  /** A ratio */
  hull_health: ratioSchema,
  /** The settings of the flight */
  flight_settings: z.object({
    /** False in decoupled mode */
    is_coupled: z.boolean(),
    has_gravity_compensation: z.boolean(),
    has_g_safe: z.boolean(),
    /** False with the normal throttle */
    has_sticky_throttle: z.boolean(),
    has_speed_limiter: z.boolean(),
    has_advanced_hud: z.boolean(),
    has_wind_compensation: z.boolean(),
    has_light_amplification: z.boolean(),
  }),
  quantum_travel: z.object({
    /** A raw value (see `GameQuantumTravelState`) */
    state: gameEnumSchema,
    /** The spool of the quantum drive, a ratio. Only in NAV mode. */
    spool: ratioSchema,
    /** A ratio. From the selection of a destination. */
    calibration: ratioSchema,
    /**
     * For example `AsteroidClusterBase_Nyx_Social_Keeger_004` and
     * `People's Service Station Lambda`. Null without a destination.
     */
    destination: gameNamedIdSchema.nullable(),
    /** Null when the game gives none */
    time_to_arrival_seconds: z.number().min(0).max(1_000_000_000).nullable(),
    /** Null when the game gives none */
    distance_meters: z.number().min(0).max(1e18).nullable(),
  }),
});

export type VehicleStatus = z.infer<typeof vehicleStatusSchema>;

/** The most weapons of a seat. The recordings show six in the pilot seat of a Hornet. */
export const MAXIMUM_WEAPONS = 64;

/** The weapons of the seat of the player */
export const weaponsStatusSchema = z.object({
  /** The settings of the weapons of the seat */
  settings: z.object({
    is_gimbal_locked: z.boolean(),
    has_staggered_fire: z.boolean(),
    /** False: the PIP mode "lead" */
    has_pip_lag: z.boolean(),
    /** False: the PIP of the combined weapon group */
    has_pip_single: z.boolean(),
    has_pip_fade: z.boolean(),
    has_precision_lines: z.boolean(),
    has_ui_scale: z.boolean(),
  }),
  weapons: z
    .array(
      z.object({
        /**
         * With the entity id of the game, as the gRPC interface gives it, for
         * example `KLWE_LaserRepeater_S4_100000000013`
         */
        name: gameTextSchema,
        is_powered: z.boolean(),
        /** False in the operator mode "scanning" */
        is_ready: z.boolean(),
      }),
    )
    .max(MAXIMUM_WEAPONS),
});

export type WeaponsStatus = z.infer<typeof weaponsStatusSchema>;

/** The contract that the player tracks in the mobiGlas */
export const trackedContractSchema = z.object({
  /** A UUID of the game */
  id: gameTextSchema,
  title: gameSentenceSchema,
  /** The contract giver, for example `Bounty Hunters Guild` */
  giver: gameSentenceSchema,
  /** The current objective. Null when the game gives none. */
  objective: gameSentenceSchema.nullable(),
});

export type TrackedContract = z.infer<typeof trackedContractSchema>;

export const playerStatusValueSchema = z.object({
  /**
   * Null when the game gives no vitals: the frame has no vitals, or a
   * maximum health of 0
   */
  vitals: playerVitalsSchema.nullable(),
  /** Null when the player sits in no vehicle, or the vehicle has no power */
  vehicle: vehicleStatusSchema.nullable(),
  /** Null when the game gives no weapons, for example on foot */
  weapons: weaponsStatusSchema.nullable(),
  /**
   * Null when the player tracks no contract, or when the relay has no
   * details of it (see `TrackedContractInFrame`)
   */
  tracked_contract: trackedContractSchema.nullable(),
});

export type PlayerStatusValue = z.infer<typeof playerStatusValueSchema>;

export const walletBalanceValueSchema = z.object({
  /** In aUEC */
  balance: z.int().min(0),
});

export type WalletBalanceValue = z.infer<typeof walletBalanceValueSchema>;

/** The most levels of a location. The recordings show three. */
export const MAXIMUM_LOCATION_LEVELS = 16;

/** Where the player is in the universe */
export const locationValueSchema = z.object({
  /**
   * From the system down to the area, for example `Nyx System`, `Nyx` and
   * `Levski`. In space only the system.
   */
  locations: z.array(gameNamedIdSchema).min(1).max(MAXIMUM_LOCATION_LEVELS),
  /**
   * For example `PeoplesAlliance` and `People's Alliance`. Null when the
   * game gives none.
   */
  jurisdiction: gameNamedIdSchema.nullable(),
  is_armistice_zone: z.boolean(),
});

export type LocationValue = z.infer<typeof locationValueSchema>;

/**
 * The debug info of the game (the setting "Game Telemetry Debug Info"). The
 * game gives it approximately once each second.
 */
export const gameDebugInfoSchema = z.object({
  frames_per_second: z.number().min(0).max(100_000),
  frame_time_milliseconds: z.number().min(0).max(1_000_000),
  /** Probably in MB */
  video_memory_used: z.int().min(0).max(100_000_000),
  /** Probably in MB */
  video_memory_budget: z.int().min(0).max(100_000_000),
  ping_milliseconds: z.number().min(0).max(1_000_000),
  server_frames_per_second: z.number().min(0).max(100_000),
  /**
   * The universe time of the game as it gives it. It increases approximately
   * 5,500 each second. The unit is not known.
   */
  universe_time: z.int().min(0),
  /** For example `ptu_use1b_13459838_010`. Null when the game gives none. */
  shard: gameTextSchema.nullable(),
});

export type GameDebugInfo = z.infer<typeof gameDebugInfoSchema>;

/** The state of the game client */
export const gameSessionValueSchema = z.object({
  /** A raw value (see `GameSessionState`) */
  state: gameEnumSchema,
  /**
   * For example `SC_Default` in the universe and `SC_Frontend` in the main
   * menu. Null when the game gives none, for example while it loads.
   */
  game_mode: gameTextSchema.nullable(),
  /** Null without the debug info */
  debug: gameDebugInfoSchema.nullable(),
});

export type GameSessionValue = z.infer<typeof gameSessionValueSchema>;

const createStateValueSchema = <
  Id extends CapabilityId,
  Version extends number,
  Value extends z.ZodType,
>(
  capability: { readonly id: Id; readonly version: Version },
  value: Value,
) =>
  z.object({
    capability_id: z.literal(capability.id),
    capability_version: z.literal(capability.version),
    value,
  });

/**
 * One value of one state with its capability and version. A new version of
 * a capability is a new option in an inner discriminated union on
 * `capability_version`.
 */
const PLAYER_STATUS_VALUE = createStateValueSchema(
  PLAYER_STATUS_CAPABILITY,
  playerStatusValueSchema,
);
const WALLET_BALANCE_VALUE = createStateValueSchema(
  WALLET_BALANCE_CAPABILITY,
  walletBalanceValueSchema,
);
const LOCATION_VALUE = createStateValueSchema(
  LOCATION_CAPABILITY,
  locationValueSchema,
);
const GAME_SESSION_VALUE = createStateValueSchema(
  GAME_SESSION_CAPABILITY,
  gameSessionValueSchema,
);

export const stateValueSchema = z.discriminatedUnion("capability_id", [
  PLAYER_STATUS_VALUE,
  WALLET_BALANCE_VALUE,
  LOCATION_VALUE,
  GAME_SESSION_VALUE,
]);

export type StateValue = z.infer<typeof stateValueSchema>;

/** A `cuid()` or `cuid(2)` id has a maximum of 32 characters */
const MAXIMUM_ID_LENGTH = 64;

/** The context of a current value (principle 13) */
const CURRENT_STATE_CONTEXT = {
  /**
   * The time when the runtime received the frame of the value. The gRPC
   * frames contain no time.
   */
  observed_at: z.iso.datetime(),
  /** For example `LIVE`. Null when the runtime does not know it. */
  game_environment: gameEnvironmentSchema.nullable(),
  /** For example `13220821`. Null when the runtime does not know it. */
  game_build: gameBuildSchema.nullable(),
  owner_id: z.string().min(1).max(MAXIMUM_ID_LENGTH),
  connector_id: z.enum(ConnectorId),
  /** The time of the arrival at the relay */
  received_at: z.iso.datetime(),
};

/**
 * The current value of one state of one owner, as a consumer gets it: in
 * the snapshot of the app and in `STATE_DELIVERY_EVENT_NAME`
 */
export const currentStateSchema = z.discriminatedUnion("capability_id", [
  PLAYER_STATUS_VALUE.extend(CURRENT_STATE_CONTEXT),
  WALLET_BALANCE_VALUE.extend(CURRENT_STATE_CONTEXT),
  LOCATION_VALUE.extend(CURRENT_STATE_CONTEXT),
  GAME_SESSION_VALUE.extend(CURRENT_STATE_CONTEXT),
]);

export type CurrentState = z.infer<typeof currentStateSchema>;

/**
 * The realtime event with the changed states for one viewer (see "Delivery
 * to the consumers" of `docs/architecture/remote-control-program/README.md`). The relay
 * service sends it to the private Remote Control Program channel of the
 * viewer, like `FEED_DELIVERY_EVENT_NAME`.
 */
export const STATE_DELIVERY_EVENT_NAME = "remote_control_program_states";

/**
 * Above the states of 100 owners with all 4 states. One state is a few
 * hundred bytes of JSON (`player_status` with a vehicle and weapons up to a
 * few kilobytes), thus the size limit of the realtime server for one event
 * usually gives fewer states. The relay service splits by this number and by
 * the size.
 */
export const MAXIMUM_STATE_DELIVERY_EVENT_STATES = 500;

export const stateDeliveryEventPayloadSchema = z.object({
  /** The newest value of each owner and capability since the last event */
  states: z
    .array(currentStateSchema)
    .min(1)
    .max(MAXIMUM_STATE_DELIVERY_EVENT_STATES),
});

export type StateDeliveryEventPayload = z.infer<
  typeof stateDeliveryEventPayloadSchema
>;

/** Why a consumer has no states of an owner */
export enum StateReadAccess {
  /** The viewer is the owner, or has a valid grant for the capability */
  Granted = "granted",
  /** No valid grant. The consumer does not learn whether a value exists. */
  NotShared = "not_shared",
}

/**
 * The snapshot of the states of one owner for one capability. `state` is
 * null when the access is granted, but no value exists.
 */
export interface OwnerStateSnapshot {
  readonly ownerId: string;
  readonly capabilityId: StateCapabilityId;
  readonly access: StateReadAccess;
  readonly state: CurrentState | null;
  /**
   * The end of the live access on the clock of SAM: the latest end of the
   * valid live grants that give the access (`ReadAccessGrants.liveTimeRange`).
   * The consumer removes the value at this time and reads again (principle
   * 5). Null without an end (the owner, or a live grant without an end),
   * without a live grant (only a history grant), and without access.
   */
  readonly accessEndsAt: Date | null;
}

/** The snapshot of the current states of some owners for a consumer */
export interface CurrentStatesSnapshot {
  /**
   * The time of SAM at the read. The consumer compares `received_at` and
   * `OwnerStateSnapshot.accessEndsAt` with its clock, thus it corrects its
   * clock with the offset to this time.
   */
  readonly serverTime: Date;
  readonly states: OwnerStateSnapshot[];
}

/** What the request of a consumer of the states did with its watch leases */
export enum WatchLeaseRenewal {
  Renewed = "renewed",
  /** The consumer asked for no renewal: the renewal was not due */
  NotRequested = "not_requested",
  /**
   * The host has no relay service: no value arrives through the relay, thus
   * only the snapshots give new values
   */
  WithoutRelay = "without_relay",
  /**
   * The viewer has the maximum number of open consumers of a capability. The
   * relay sends no new values to this consumer: it reads them with the
   * snapshots.
   */
  TooManyLeases = "too_many_leases",
}
