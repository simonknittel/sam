import * as z from "zod";
import {
  CAPABILITY_CATALOG,
  CapabilityId,
  ConnectorId,
  GAME_SESSION_CAPABILITY,
  LOCATION_CAPABILITY,
  PLAYER_STATUS_CAPABILITY,
  STATE_CAPABILITY_IDS,
  type StateCapabilityId,
  WALLET_BALANCE_CAPABILITY,
} from "./catalog.js";
import { GameEventType } from "./gameTelemetryDefinitions.js";
import { gameBuildSchema, gameEnvironmentSchema } from "./logFileHeader.js";

/**
 * The values of the states (see "Capabilities" of
 * `docs/architecture/remote-control-program/README.md`). The relay derives them from the
 * frames of the gRPC interface with the mapping of the game version (see
 * `grpcFrameMappings.ts` and the field map in
 * `docs/architecture/remote-control-program/grpc-interface.md`). The interface omits a
 * field with its default value, thus a mapping gives 0 or false for an absent
 * number or flag. A field with `optional` in the official schema, and a
 * message whose absence has a meaning, give null when absent.
 *
 * The ranges refuse implausible values. They are far above the values of the
 * recordings. A field outside of the ranges empties only its part of the
 * value (see `grpcFrameMappingV4.ts`), or gives no value when the value has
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

/**
 * A raw enum value of the game. The enums of `gameTelemetryDefinitions.ts`
 * name the values. The game can send a value of a newer schema.
 */
const gameEnumSchema = z.int32().min(0).max(1_000);

/** PostgreSQL refuses a text with this character */
const hasNoNullCharacter = (text: string) => !text.includes("\0");

const gameTextSchema = z
  .string()
  .min(1)
  .max(MAXIMUM_GAME_TEXT_LENGTH)
  .refine(hasNoNullCharacter);

const gameSentenceSchema = z
  .string()
  .min(1)
  .max(MAXIMUM_GAME_SENTENCE_LENGTH)
  .refine(hasNoNullCharacter);

/** A ratio from 0 to 1, for example of the hydrogen fuel */
const ratioSchema = z.number().min(0).max(1);

/** An id of the game with its name, for example `Nyx_Levski` and `Levski` */
export const gameNamedIdSchema = z.object({
  id: gameTextSchema,
  name: gameTextSchema,
});

export type GameNamedId = z.infer<typeof gameNamedIdSchema>;

/** The number of countermeasures that are left. The recordings show 50 decoys and 24 noise. */
const countermeasureCountSchema = z.int32().min(0).max(10_000);

/** A non-negative whole number of the game, for example the CrimeStat */
const gameCountSchema = z.int().min(0).max(1_000_000);

/** The vitals, the seat and the surroundings of the player */
export const playerVitalsSchema = z.object({
  health: statSchema,
  /** The blood oxygen saturation, a ratio of the maximum 1 */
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
  /** In atmospheres */
  pressure: z.number().min(0).max(1_000),
  /**
   * 0 sober, 1 mildly intoxicated, 2 intoxicated, 3 overdosed. A raw value
   * of the game.
   */
  intoxication_level: z.int32().min(0).max(1_000),
  /** A raw value (see `GameLocomotion`) */
  locomotion: gameEnumSchema,
  /** A raw value (see `GameCrewRole`). 0 without a seat. */
  crew_role: gameEnumSchema,
  /**
   * The seat as the gRPC interface gives it, with the entity id of the game,
   * for example `RSI_Apollo_SCItem_SeatDashboard_Pilot_100000000002`. Null
   * without a seat.
   */
  seat_name: gameTextSchema.nullable(),
  /** The apparent temperature outside the suit, in °C */
  outside_temperature: z.number().min(-1_000).max(100_000),
  /** The atmosphere is safe to breathe without a helmet */
  has_breathable_air: z.boolean(),
  /** The radiation exposure rate at the position of the player */
  ambient_radiation_rate: z.number().min(0).max(1_000_000),
  /** The handle of the player in the game. Null when the game gives none. */
  player_name: gameTextSchema.nullable(),
  /**
   * A raw value (see `GameOperatorMode`). Null when the game gives none, for
   * example on foot.
   */
  operator_mode: gameEnumSchema.nullable(),
  /**
   * The CrimeStat in the jurisdiction of the player, as the HUD shows it. 0
   * without a CrimeStat.
   */
  crime_stat: gameCountSchema,
});

export type PlayerVitals = z.infer<typeof playerVitalsSchema>;

/** The most shield faces of a vehicle: the game gives 1, 2 or 4 */
export const MAXIMUM_SHIELD_FACES = 16;

/**
 * A setting of the flight with the two flags of the game. The official
 * schema: `is_enabled` tells that the pilot can switch it, and `is_active`
 * that it is in effect (for example not while the IFCS core is off). The
 * recordings of 5.0: `is_enabled` follows the switch of the pilot (for
 * example both flags go off with `v_ifcs_gsafe_off`, and in decoupled mode),
 * and `is_active` can stay off while it is on (for example the G-Safe and
 * the ESP without power of the thrusters).
 */
const flightSettingSchema = z.object({
  is_enabled: z.boolean(),
  is_active: z.boolean(),
});

/** A lamp of the warning panel: a raw value (see `GameAnnunciatorState`) */
const annunciatorSchema = gameEnumSchema;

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
  /** A raw value (see `GameVehicleType`) */
  type: gameEnumSchema,
  /** In m/s */
  speed: z.number().min(0).max(1_000_000_000),
  /**
   * In m/s. Negative while the vehicle descends. Null when the game gives no
   * finite value.
   */
  vertical_speed: z.number().min(-1_000_000_000).max(1_000_000_000).nullable(),
  /** The compass heading in degrees from 0 to 360 */
  heading: z.number().min(-1_000).max(1_000),
  /** Null when the game gives none: it gives one only with power of the thrusters */
  hydrogen_fuel: ratioSchema.nullable(),
  /** Null when the vehicle has no quantum fuel */
  quantum_fuel: ratioSchema.nullable(),
  /** The afterburner */
  boost: z.object({
    /** The pilot boosts */
    is_engaged: z.boolean(),
    /** The thrust of the boost */
    output: ratioSchema,
    reserves: ratioSchema,
    /** The reserves are too low: the boost stops and cannot start again yet */
    is_critical: z.boolean(),
  }),
  /** In g. Null when the game gives none. */
  g_load: z.number().min(0).max(100_000).nullable(),
  /**
   * The highest G-force since the last reset (the action
   * `v_ifcs_reset_gmeter_max`), in g. Null when the game gives none.
   */
  g_load_peak: z.number().min(0).max(100_000).nullable(),
  /**
   * The radar altitude above the terrain below, in m. Null in space, where
   * the game gives no ground.
   */
  altitude_above_ground: z
    .number()
    .min(-1_000_000_000)
    .max(1_000_000_000)
    .nullable(),
  /** In m. Null when the game gives none: it gives one only near a planet. */
  altitude_above_sea_level: z
    .number()
    .min(-1_000_000_000)
    .max(1_000_000_000)
    .nullable(),
  /** In kg/m³ */
  atmospheric_density: z.number().min(0).max(1_000_000),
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
  /**
   * The power switches of the systems. Null when the game gives none. The
   * shields have power only while the shield generators and the shield
   * emitters both have power.
   */
  power: z
    .object({
      /** The power plants */
      main: z.boolean(),
      /** The main engines */
      thrusters: z.boolean(),
      weapons: z.boolean(),
      shields: z.boolean(),
      coolers: z.boolean(),
      life_support: z.boolean(),
      gravity_generators: z.boolean(),
      /** The radar and the sensors */
      sensors: z.boolean(),
    })
    .nullable(),
  has_lights_on: z.boolean(),
  is_landed: z.boolean(),
  /** A raw value (see `GameDeploymentState`). Null when the game gives none. */
  landing_gear: gameEnumSchema.nullable(),
  /** A raw value (see `GameDeploymentState`). Null when the game gives none. */
  vtol: gameEnumSchema.nullable(),
  /**
   * The transformation, for example between two ship modes. A raw value (see
   * `GameDeploymentState`). Null when the game gives none.
   */
  transformation: gameEnumSchema.nullable(),
  /** Null when the vehicle has no doors */
  doors: z
    .object({
      /** A raw value (see `GameDoorOpenState`) */
      open_state: gameEnumSchema,
      /** A raw value (see `GameDoorLockState`) */
      lock_state: gameEnumSchema,
    })
    .nullable(),
  /** The lamps of the warning panel. Null when the game gives none. */
  annunciators: z
    .object({
      power: annunciatorSchema,
      weapons: annunciatorSchema,
      thrusters: annunciatorSchema,
      shields: annunciatorSchema,
      coolers: annunciatorSchema,
      quantum_drive: annunciatorSchema,
      /** The radar and the sensors */
      radar: annunciatorSchema,
      /** A warning of a collision */
      proximity: annunciatorSchema,
      /** An incoming hit */
      hit: annunciatorSchema,
      /** An incoming missile */
      missile: annunciatorSchema,
    })
    .nullable(),
  /** Null when the vehicle has no master modes */
  master_mode: z
    .object({
      /**
       * A raw value (see `GameMasterMode`). `Unspecified` (0): the master
       * mode SMP.
       */
      mode: gameEnumSchema,
      /** False while the vehicle still changes into the mode */
      is_spooled: z.boolean(),
    })
    .nullable(),
  /** Null when the vehicle has no shields */
  shields: z
    .object({
      /** The ratio of all shields */
      total: ratioSchema,
      /**
       * The ratio of each shield face, in the order front, back, left and
       * right: 1, 2 or 4 faces
       */
      faces: z.array(ratioSchema).max(MAXIMUM_SHIELD_FACES),
    })
    .nullable(),
  /**
   * The health of all items of the vehicle, a ratio (1 is undamaged). Null
   * when the game has no health of the vehicle.
   */
  hull_health: ratioSchema.nullable(),
  /** The settings of the flight */
  flight_settings: z.object({
    /** Not active: the decoupled mode */
    coupled: flightSettingSchema,
    /** Enhanced Stick Precision */
    esp: flightSettingSchema,
    gravity_compensation: flightSettingSchema,
    g_safe: flightSettingSchema,
    cruise_control: flightSettingSchema,
    speed_limiter: flightSettingSchema,
    proximity_assist: flightSettingSchema,
    /** The proximity assist only with the landing gear down */
    landing_proximity_assist: flightSettingSchema,
    stability_assist: flightSettingSchema,
    /** The core functions of the IFCS, for example the stabilization of the rotation */
    ifcs_core: flightSettingSchema,
    wind_compensation: flightSettingSchema,
    /** The control surfaces keep the attitude */
    command_behaviour: flightSettingSchema,
    /** The space brake also starts the boost */
    has_spacebrake_boost: z.boolean(),
    /** The G-Safe turns off while the boost is engaged */
    has_g_safe_off_while_boosting: z.boolean(),
    /** The advanced HUD in SCM mode */
    has_advanced_hud_scm: z.boolean(),
    /** The advanced HUD in NAV mode */
    has_advanced_hud_nav: z.boolean(),
    /** More labels of targets and waypoints on the HUD */
    has_advanced_hud_labels: z.boolean(),
    has_course_prediction: z.boolean(),
    /** The night vision of the canopy */
    has_light_amplification: z.boolean(),
  }),
  /** Null when the vehicle has no quantum drive */
  quantum_travel: z
    .object({
      /** A raw value (see `GameQuantumTravelState`) */
      state: gameEnumSchema,
      /** The spool of the quantum drive, a ratio */
      spool: ratioSchema,
      /** The calibration to the destination, a ratio */
      calibration: ratioSchema,
      /**
       * For example `AsteroidClusterBase_Nyx_Social_Keeger_004` and
       * `People's Service Station Lambda`. Null without a destination: the
       * game gives one only while the drive aligns or travels.
       */
      destination: gameNamedIdSchema.nullable(),
      /** Null when the game gives none: it gives one only during the travel */
      time_to_arrival_seconds: z.number().min(0).max(1_000_000_000).nullable(),
      /** Null like `time_to_arrival_seconds` */
      distance_meters: z.number().min(0).max(1e18).nullable(),
    })
    .nullable(),
});

export type VehicleStatus = z.infer<typeof vehicleStatusSchema>;

/** The most weapons of a seat. The recordings show six in the pilot seat of a Hornet. */
export const MAXIMUM_WEAPONS = 64;

/** The weapons of the seat of the player */
export const weaponsStatusSchema = z.object({
  /** The settings of the weapons of the seat */
  settings: z.object({
    is_gimbal_locked: z.boolean(),
    /** The weapons of a group fire one after the other */
    has_staggered_fire: z.boolean(),
    /** The lead indicators include the speed of the target */
    has_pip_lag: z.boolean(),
    /** One combined lead indicator for all weapons */
    has_pip_single: z.boolean(),
    /** The lead indicators fade with the chance of a hit */
    has_pip_fade: z.boolean(),
    has_precision_lines: z.boolean(),
    /** The magnified weapon UI */
    has_magnified_ui: z.boolean(),
    /** The weapons use a fallback convergence distance without a target */
    has_fallback_convergence_distance: z.boolean(),
  }),
  /** The active weapon preset, from 0 */
  preset_index: gameCountSchema,
  /** For example `All Weapons`. Null when the game gives none. */
  preset_name: gameTextSchema.nullable(),
  weapons: z
    .array(
      z.object({
        /**
         * With the entity id of the game, as the gRPC interface gives it, for
         * example `KLWE_LaserRepeater_S4_100000000013`
         */
        name: gameTextSchema,
        is_powered: z.boolean(),
        /** False for example in the operator mode "scanning" */
        is_ready: z.boolean(),
        /** The weapon is in the active preset */
        is_in_preset: z.boolean(),
      }),
    )
    .max(MAXIMUM_WEAPONS),
});

export type WeaponsStatus = z.infer<typeof weaponsStatusSchema>;

/** The contract that the player tracks in the mobiGlas */
export const trackedContractSchema = z.object({
  /**
   * The id of the definition of the contract, the same for each accept of
   * the same contract. Null when the contract has none.
   */
  id: gameTextSchema.nullable(),
  /** Null when the game gives none */
  title: gameSentenceSchema.nullable(),
  /** The contract giver, for example `Bounty Hunters Guild`. Null when the contract has none. */
  giver: gameSentenceSchema.nullable(),
  /** The current objective. Null when the game gives none. */
  objective: gameSentenceSchema.nullable(),
  /** The visible objectives that are completed */
  objectives_completed: gameCountSchema,
  /** The visible objectives that are active or completed */
  objectives_total: gameCountSchema,
  /**
   * The end of the time limit, in milliseconds since the Unix epoch. Null
   * without a time limit. The maximum is the last time of a JavaScript date.
   */
  ends_at: z.int().min(0).max(8_640_000_000_000_000).nullable(),
});

export type TrackedContract = z.infer<typeof trackedContractSchema>;

/**
 * The events of the game that change the life of the player. The game has no
 * event of a revive by a medic, and no continuous state of a downed player.
 */
export const LIFE_EVENT_TYPES: readonly GameEventType[] = [
  GameEventType.ActorSpawn,
  GameEventType.ActorDead,
  GameEventType.ActorRespawn,
  GameEventType.ActorDowned,
];

/** The last life event of the player (see `LIFE_EVENT_TYPES`) */
export const lifeEventSchema = z.object({
  /** A raw value (see `GameEventType`) */
  type: gameEnumSchema,
  /** The time of the observation of the frame with the event */
  occurred_at: z.iso.datetime(),
});

export type LifeEvent = z.infer<typeof lifeEventSchema>;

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
  /**
   * The last spawn, death, respawn or downing of the player. The game sends
   * each event in one frame only, thus the relay keeps the last one (see
   * `publishGrpcFrames()` of the application package). Null before the
   * first one.
   */
  last_life_event: lifeEventSchema.nullable(),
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
  /** In MiB */
  video_memory_used: z.int().min(0).max(100_000_000),
  /** In MiB */
  video_memory_budget: z.int().min(0).max(100_000_000),
  ping_milliseconds: z.number().min(0).max(1_000_000),
  server_frames_per_second: z.number().min(0).max(100_000),
  /**
   * The clock of the universe of the game, in milliseconds since the Unix
   * epoch. It runs faster than the real time.
   */
  universe_time: z.int().min(0),
  /** The id of the shard, for example `ptu_use1b_13459838_010`. Null when the game gives none. */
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
   * The time when the runtime received the frame of the value. The game
   * clock of the frames is not reliable enough (see "Time" of the concept).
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
 * The age of the value at `now` (the time of SAM), never below 0. It uses the
 * time of the arrival at the relay (see "Time" of
 * `docs/architecture/remote-control-program/README.md`), thus a wrong clock on the
 * machine of the owner does not make a value stale.
 */
const getCurrentStateAgeMilliseconds = (
  state: Pick<CurrentState, "received_at">,
  now: Date,
) => Math.max(0, now.getTime() - new Date(state.received_at).getTime());

/** A stale value is older than the stale time of its capability */
export const isCurrentStateStale = (
  state: Pick<CurrentState, "capability_id" | "received_at">,
  now: Date,
) =>
  getCurrentStateAgeMilliseconds(state, now) >
  CAPABILITY_CATALOG[state.capability_id].staleAfterMilliseconds;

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

/**
 * The length of a path of a field, for example
 * `vehicle.quantum_travel.destination.name`
 */
const MAXIMUM_CHANGED_FIELD_PATH_LENGTH = 128;

/**
 * The changed fields between two current states of one owner and capability
 * (see `stateChanges.ts`). The fields of `currentStateSchema` that are not
 * here are the same as in the state before it.
 */
export const currentStateChangeSchema = z.object({
  owner_id: CURRENT_STATE_CONTEXT.owner_id,
  capability_id: z.enum(STATE_CAPABILITY_IDS),
  /** `observed_at` of the state to which the changes apply */
  base_observed_at: CURRENT_STATE_CONTEXT.observed_at,
  observed_at: CURRENT_STATE_CONTEXT.observed_at,
  received_at: CURRENT_STATE_CONTEXT.received_at,
  /**
   * The new values by the path of the field or of the part. Empty when only
   * the times changed.
   */
  changes: z.record(
    z.string().max(MAXIMUM_CHANGED_FIELD_PATH_LENGTH),
    z.json(),
  ),
});

export type CurrentStateChange = z.infer<typeof currentStateChangeSchema>;

export const stateDeliveryEventPayloadSchema = z.object({
  /**
   * The newest full state of an owner and capability: for a new viewer, and
   * in an interval of `FULL_STATE_INTERVAL_MILLISECONDS`
   */
  states: z.array(currentStateSchema).max(MAXIMUM_STATE_DELIVERY_EVENT_STATES),
  /**
   * The changes against the last state that the viewer got. An owner and
   * capability is in `states` or in `changes`, not in both.
   */
  changes: z
    .array(currentStateChangeSchema)
    .max(MAXIMUM_STATE_DELIVERY_EVENT_STATES),
});

export type StateDeliveryEventPayload = z.infer<
  typeof stateDeliveryEventPayloadSchema
>;

/**
 * A viewer gets the full state again after this time, although only some
 * fields changed. Thus a viewer that missed an event shows the correct values
 * again a maximum of this time later.
 */
export const FULL_STATE_INTERVAL_MILLISECONDS = 10_000;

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

/** What the request of a consumer did with its watch leases: of the states, or of the Log Analyzer */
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
