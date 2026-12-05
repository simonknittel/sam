import { CapabilityId } from "./catalog.js";
import {
  checkStatePart,
  type DerivedStateValues,
  type GrpcFrameMapping,
  type RefusedStateField,
} from "./grpcFrameMapping.js";
import {
  boolField,
  createDefaultProtobufMessage,
  decodeProtobufMessage,
  floatField,
  int32Field,
  int64Field,
  messageField,
  repeatedMessageField,
  stringField,
  type DecodedProtobufMessage,
} from "./protobufWireFormat.js";
import {
  playerVitalsSchema,
  vehicleStatusSchema,
  type PlayerVitals,
  type StatValue,
  type StateValue,
  type VehicleStatus,
} from "./stateValues.js";

/**
 * Mapping version 1: the frames of `TelemetryStream` of LIVE 4.10.3 (build
 * 13220821, game version `4.10.201.48085`) to `player_status` version 1 and
 * `wallet_balance` version 1. The source is the field map of
 * `docs/remote-control-program/grpc-interface.md`, from the recordings of
 * 2026-11-29. The shared test data of the gRPC frames
 * (`remote-control-program-fixtures/grpc-frames/`) contains the expected
 * values.
 *
 * The definitions contain only the fields of the capabilities. The paths in
 * the comments are field numbers, and the names are our names. The enums of
 * the game stay numbers: the recordings show the meaning of only some
 * values. The flags of the game are numbers too: the field map gives a flag
 * only for the value 1.
 */

/** A value with its maximum, for example the health */
const STAT = {
  current: floatField(1),
  maximum: floatField(2),
};

/** 6.1.5. Field 2 (always 100) has no known meaning. */
const BODY_TEMPERATURE = {
  /** In °C */
  current: floatField(1),
};

/** 6.1 */
const VITALS = {
  health: messageField(1, STAT),
  oxygen: messageField(2, STAT),
  hunger: messageField(3, STAT),
  thirst: messageField(4, STAT),
  bodyTemperature: messageField(5, BODY_TEMPERATURE),
  heartRate: floatField(7),
  gravity: floatField(8),
  pressure: floatField(9),
};

/** 6.2 */
const PLAYER_STATE = {
  /** 1 on foot, 2 EVA, 3 seated */
  locomotion: int32Field(1),
  /** 1 in the pilot seat of a powered ship */
  crewRole: int32Field(2),
  /** For example `AEGS_Tiburon_SeatDashboard_Pilot_942389233278` */
  seatName: stringField(3),
  /** In aUEC */
  walletBalance: int64Field(4),
};

/** 6.3 */
const SURROUNDINGS = {
  /** In °C */
  outsideTemperature: floatField(1),
  /** Absent outside the breathable air */
  hasBreathableAir: boolField(3),
};

/** 6 */
const PLAYER = {
  vitals: messageField(1, VITALS),
  state: messageField(2, PLAYER_STATE),
  surroundings: messageField(3, SURROUNDINGS),
};

/**
 * 4.5. Only the pilot seat has the counts. In the turret, the types come
 * without a count.
 */
const COUNTERMEASURE = {
  /** 1 decoys, 2 noise */
  type: int32Field(1),
  /** The count that is left. Each launch takes 2. */
  count: int32Field(2),
};

/** 4 */
const WEAPONS = {
  countermeasures: repeatedMessageField(5, COUNTERMEASURE),
};

/** 3.2.7: the lamps of the cockpit */
const LAMPS = {
  /** 2 in SCM, 1 in NAV */
  masterMode: int32Field(6),
};

/** 3.2.9: flags */
const POWER = {
  main: int32Field(1),
  thrusters: int32Field(2),
  weapons: int32Field(3),
  /** Fields 8 and 9 are both off with the shields off and in NAV mode */
  shields: int32Field(8),
  shieldsSecond: int32Field(9),
};

/** 3.2.8.2.1. The fields are absent in decoupled mode. */
const COUPLING = {
  /** A flag: the flight is coupled */
  isCoupled: int32Field(1),
};

/** 3.2.8.2 */
const FLIGHT_SETTINGS = {
  coupling: messageField(1, COUPLING),
};

/** 3.2.8.3.4. Field 2 is the maximum, which the capabilities do not use. */
const G_LOAD = {
  current: floatField(1),
};

/** 3.2.8.3.5 */
const BOOST = {
  /** A ratio from 0 to 1. It falls while the ship boosts. */
  capacity: floatField(3),
};

/** 3.2.8.3 */
const FLIGHT_INSTRUMENTS = {
  /** In m/s */
  speed: floatField(1),
  /** A ratio from 0 to 1 */
  hydrogenFuel: floatField(2),
  gLoad: messageField(4, G_LOAD),
  boost: messageField(5, BOOST),
  /** In m. The largest float value (`FLT_MAX`) in space. */
  altitudeAboveGround: floatField(7),
};

/** 3.2.8 */
const VEHICLE_FLIGHT = {
  settings: messageField(2, FLIGHT_SETTINGS),
  instruments: messageField(3, FLIGHT_INSTRUMENTS),
};

/** 3.2 */
const VEHICLE_DETAILS = {
  /** For example `AEGS_Tiburon_942389233209` */
  name: stringField(1),
  /** For example `AEGS_Tiburon` */
  className: stringField(2),
  /** A flag: the lights are on */
  lights: int32Field(5),
  lamps: messageField(7, LAMPS),
  flight: messageField(8, VEHICLE_FLIGHT),
  power: messageField(9, POWER),
};

/** 3 */
const VEHICLE = {
  details: messageField(2, VEHICLE_DETAILS),
};

/** One message of the stream */
const TELEMETRY_FRAME = {
  /** Present only while the player sits in a powered vehicle */
  vehicle: messageField(3, VEHICLE),
  weapons: messageField(4, WEAPONS),
  player: messageField(6, PLAYER),
};

/**
 * In space, where the game has no ground, it gives the largest float value
 * (`FLT_MAX`, 3.4e38) as the altitude above the ground. An altitude from this
 * limit means "no ground". The comparison uses the limit as a 32-bit float,
 * like the values of the frame.
 */
const NO_GROUND_ALTITUDE = Math.fround(1e30);

/** The value of a flag of the game that is on */
const FLAG_ON = 1;

/** The crew role of the pilot seat (6.2.2) */
const PILOT_CREW_ROLE = 1;

/** The types of the countermeasures (4.5.1) */
const DECOY_TYPE = 1;
const NOISE_TYPE = 2;

const mapStat = (
  stat: DecodedProtobufMessage<typeof STAT> | null,
): StatValue => ({
  current: stat?.current ?? 0,
  maximum: stat?.maximum ?? 0,
});

const mapPlayerVitals = (
  player: DecodedProtobufMessage<typeof PLAYER>,
  vitals: DecodedProtobufMessage<typeof VITALS>,
): PlayerVitals => {
  const state = player.state ?? createDefaultProtobufMessage(PLAYER_STATE);
  const surroundings =
    player.surroundings ?? createDefaultProtobufMessage(SURROUNDINGS);

  return {
    health: mapStat(vitals.health),
    oxygen: mapStat(vitals.oxygen),
    hunger: mapStat(vitals.hunger),
    thirst: mapStat(vitals.thirst),
    body_temperature: vitals.bodyTemperature?.current ?? 0,
    heart_rate: vitals.heartRate,
    gravity: vitals.gravity,
    pressure: vitals.pressure,
    locomotion: state.locomotion,
    crew_role: state.crewRole,
    seat_name: state.seatName === "" ? null : state.seatName,
    outside_temperature: surroundings.outsideTemperature,
    has_breathable_air: surroundings.hasBreathableAir,
  };
};

/**
 * Only the pilot seat has the counts. In a different seat, the game gives
 * the types without a count, which is the same as 0: thus no counts.
 */
const mapCountermeasures = (
  weapons: DecodedProtobufMessage<typeof WEAPONS> | null,
  crewRole: number,
) => {
  if (crewRole !== PILOT_CREW_ROLE || weapons === null) return null;

  const counts = { decoys: 0, noise: 0 };
  for (const countermeasure of weapons.countermeasures) {
    if (countermeasure.type === DECOY_TYPE)
      counts.decoys = countermeasure.count;
    else if (countermeasure.type === NOISE_TYPE)
      counts.noise = countermeasure.count;
  }
  return counts;
};

const mapVehicle = (
  vehicle: DecodedProtobufMessage<typeof VEHICLE>,
  weapons: DecodedProtobufMessage<typeof WEAPONS> | null,
  crewRole: number,
): VehicleStatus => {
  const details =
    vehicle.details ?? createDefaultProtobufMessage(VEHICLE_DETAILS);
  const flight = details.flight ?? createDefaultProtobufMessage(VEHICLE_FLIGHT);
  const instruments =
    flight.instruments ?? createDefaultProtobufMessage(FLIGHT_INSTRUMENTS);
  const isCoupled = flight.settings?.coupling?.isCoupled === FLAG_ON;
  const power = details.power ?? createDefaultProtobufMessage(POWER);

  return {
    name: details.name,
    class_name: details.className,
    speed: instruments.speed,
    hydrogen_fuel: instruments.hydrogenFuel,
    boost_capacity: instruments.boost?.capacity ?? 0,
    g_load: instruments.gLoad?.current ?? 0,
    altitude_above_ground:
      instruments.altitudeAboveGround < NO_GROUND_ALTITUDE
        ? instruments.altitudeAboveGround
        : null,
    countermeasures: mapCountermeasures(weapons, crewRole),
    power: {
      main: power.main === FLAG_ON,
      thrusters: power.thrusters === FLAG_ON,
      weapons: power.weapons === FLAG_ON,
      // Both fields are off with the shields off
      shields: power.shields === FLAG_ON && power.shieldsSecond === FLAG_ON,
    },
    has_lights_on: details.lights === FLAG_ON,
    is_decoupled: !isCoupled,
    master_mode_lamp: details.lamps?.masterMode ?? 0,
  };
};

/**
 * Each recording has all parts of the player. A part that is absent gives no
 * value, because its defaults would give a health of 0 or a balance of 0:
 *
 * - Without the part of the player: no value.
 * - Without the vitals, or with a maximum health of 0: `vitals` is null.
 * - Without the state of the player: no `wallet_balance`.
 *
 * A field of `vitals` or of `vehicle` outside of its schema makes only its
 * part null. The other part stays.
 */
const deriveStateValues = (frame: Uint8Array): DerivedStateValues => {
  const { vehicle, weapons, player } = decodeProtobufMessage(
    TELEMETRY_FRAME,
    frame,
  );
  if (player === null) return { values: [], refusedFields: [] };

  const refusedFields: RefusedStateField[] = [];
  const vitals =
    player.vitals !== null && (player.vitals.health?.maximum ?? 0) > 0
      ? player.vitals
      : null;
  const crewRole = player.state?.crewRole ?? 0;
  const values: StateValue[] = [
    {
      capability_id: CapabilityId.PlayerStatus,
      capability_version: 1,
      value: {
        vitals:
          vitals === null
            ? null
            : checkStatePart(
                playerVitalsSchema,
                mapPlayerVitals(player, vitals),
                CapabilityId.PlayerStatus,
                ["value", "vitals"],
                refusedFields,
              ),
        vehicle:
          vehicle === null
            ? null
            : checkStatePart(
                vehicleStatusSchema,
                mapVehicle(vehicle, weapons, crewRole),
                CapabilityId.PlayerStatus,
                ["value", "vehicle"],
                refusedFields,
              ),
      },
    },
  ];
  if (player.state !== null)
    values.push({
      capability_id: CapabilityId.WalletBalance,
      capability_version: 1,
      // The schema refuses a balance above `Number.MAX_SAFE_INTEGER`
      value: { balance: Number(player.state.walletBalance) },
    });

  return { values, refusedFields };
};

export const GRPC_FRAME_MAPPING_V1: GrpcFrameMapping = {
  version: 1,
  deriveStateValues,
};
