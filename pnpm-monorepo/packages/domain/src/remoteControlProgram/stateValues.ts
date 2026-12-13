import * as z from "zod";
import {
  CapabilityId,
  ConnectorId,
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
 * value (see `grpcFrameMappingV1.ts`), or gives no value when the value has
 * no parts.
 */

const MAXIMUM_STAT_VALUE = 100_000;

/** A text of the game, for example a class name. The recordings have a maximum of 51 characters. */
const MAXIMUM_GAME_TEXT_LENGTH = 128;

/** A value with its maximum, for example the health (99.85 of 100) */
const statSchema = z.object({
  current: z.number().min(0).max(MAXIMUM_STAT_VALUE),
  maximum: z.number().min(0).max(MAXIMUM_STAT_VALUE),
});

export type StatValue = z.infer<typeof statSchema>;

/** A raw enum value of the game. The meaning of most values is not known yet. */
const gameEnumSchema = z.int32().min(0).max(1_000);

const gameTextSchema = z.string().min(1).max(MAXIMUM_GAME_TEXT_LENGTH);

/** A ratio from 0 to 1, for example of the hydrogen fuel */
const ratioSchema = z.number().min(0).max(1);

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
 * The values of the lamp of the master mode of the vehicle. The gRPC
 * interface has no field for the master mode: the lamp follows it. The
 * recordings show only these two values. The schema accepts each value.
 */
export enum GameMasterModeLamp {
  Nav = 1,
  Scm = 2,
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
   * for example `AEGS_Tiburon_SeatDashboard_Pilot_942389233278`. Null
   * without a seat.
   */
  seat_name: gameTextSchema.nullable(),
  /** In °C */
  outside_temperature: z.number().min(-1_000).max(100_000),
  has_breathable_air: z.boolean(),
});

export type PlayerVitals = z.infer<typeof playerVitalsSchema>;

/** The powered vehicle in which the player sits */
export const vehicleStatusSchema = z.object({
  /**
   * The vehicle entity with its entity id of the game, as the gRPC
   * interface gives it, for example `AEGS_Tiburon_942389233209`. It
   * identifies the vehicle. In the recordings, each frame with a vehicle
   * has it.
   */
  name: gameTextSchema,
  /**
   * As the gRPC interface gives it, for example `AEGS_Tiburon`. The
   * recordings show no entity id of the game in it.
   */
  class_name: gameTextSchema,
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
  is_decoupled: z.boolean(),
  /** A raw value (see `GameMasterModeLamp`) */
  master_mode_lamp: gameEnumSchema,
});

export type VehicleStatus = z.infer<typeof vehicleStatusSchema>;

export const playerStatusValueSchema = z.object({
  /**
   * Null when the game gives no vitals: the frame has no vitals, or a
   * maximum health of 0
   */
  vitals: playerVitalsSchema.nullable(),
  /** Null when the player sits in no vehicle, or the vehicle has no power */
  vehicle: vehicleStatusSchema.nullable(),
});

export type PlayerStatusValue = z.infer<typeof playerStatusValueSchema>;

export const walletBalanceValueSchema = z.object({
  /** In aUEC */
  balance: z.int().min(0),
});

export type WalletBalanceValue = z.infer<typeof walletBalanceValueSchema>;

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

export const stateValueSchema = z.discriminatedUnion("capability_id", [
  PLAYER_STATUS_VALUE,
  WALLET_BALANCE_VALUE,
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
 * Above the states of a lineup with 100 positions (2 states for each
 * citizen). One state is a few hundred bytes of JSON, thus the size limit of
 * the realtime server for one event usually gives fewer states. The relay
 * service splits by this number and by the size.
 */
export const MAXIMUM_STATE_DELIVERY_EVENT_STATES = 300;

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
