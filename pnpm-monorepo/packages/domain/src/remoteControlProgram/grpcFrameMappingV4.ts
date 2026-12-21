import { CapabilityId, type StateCapabilityId } from "./catalog.js";
import {
  GameCountermeasureType,
  GameCrewRole,
  TELEMETRY_STREAM_RESPONSE,
} from "./gameTelemetryDefinitions.js";
import {
  checkStatePart,
  TrackedContractInFrame,
  type DerivedStateValues,
  type GrpcFrameMapping,
  type RefusedStateField,
  type StateFieldSources,
} from "./grpcFrameMapping.js";
import {
  decodeProtobufMessage,
  type DecodedProtobufMessage,
} from "./protobufWireFormat.js";
import {
  gameDebugInfoSchema,
  gameNamedIdSchema,
  LIFE_EVENT_TYPES,
  playerVitalsSchema,
  trackedContractSchema,
  vehicleStatusSchema,
  weaponsStatusSchema,
  type GameDebugInfo,
  type GameNamedId,
  type GameSessionValue,
  type LocationValue,
  type PlayerVitals,
  type StateValue,
  type StatValue,
  type TrackedContract,
  type VehicleStatus,
  type WeaponsStatus,
} from "./stateValues.js";

/**
 * Mapping version 4: the frames of `TelemetryStream` of Star Citizen 5.0 to
 * `player_status` version 4, `wallet_balance` version 1, `location` version
 * 1 and `game_session` version 1 (decisions 69 and 75). It reads the frames
 * with the official definitions (`gameTelemetryDefinitions.ts`), whose
 * comments tell the meaning and the units of the fields. The shared test data of the gRPC
 * frames (`remote-control-program-fixtures/grpc-frames/cases-5.0.json`)
 * contains the expected values.
 */

type Frame = DecodedProtobufMessage<typeof TELEMETRY_STREAM_RESPONSE>;
type ActorFrame = NonNullable<Frame["actor"]>;
type ActorVitals = NonNullable<ActorFrame["vitals"]>;
type ActorState = NonNullable<ActorFrame["state"]>;
type ActorLocation = NonNullable<ActorState["location"]>;
type ActorContract = NonNullable<ActorState["tracked_contract"]>;
type ContractDetails = NonNullable<ActorContract["details"]>;
type VehicleState = NonNullable<NonNullable<Frame["vehicle"]>["state"]>;
type VehicleFlight = NonNullable<VehicleState["flight"]>;
type FlightSettings = NonNullable<VehicleFlight["settings"]>;
type Availability = FlightSettings["ifcs_coupled"];
type WeaponsFrame = NonNullable<Frame["weapons"]>;
type GameFrame = NonNullable<Frame["game"]>;
type GameDebugInfoFrame = NonNullable<GameFrame["debug"]>;
type LocationName = NonNullable<ActorLocation["jurisdiction"]>;
type Gauge = NonNullable<ActorVitals["health"]>;

/**
 * The game gives an altitude from this absolute value (in space the largest
 * float value), or a value that is not finite, when it has no altitude (the
 * rule of the SDK of the game). The comparison uses the limit as a 32-bit
 * float, like the values of the frame.
 */
const NO_ALTITUDE = Math.fround(1_000_000);

/** An absent text of proto3 is empty */
const toNullableText = (text: string | null) =>
  text === null || text === "" ? null : text;

const toAltitude = (altitude: number | null) =>
  altitude === null ||
  !Number.isFinite(altitude) ||
  Math.abs(altitude) >= NO_ALTITUDE
    ? null
    : altitude;

const toFiniteNumber = (value: number) =>
  Number.isFinite(value) ? value : null;

const mapStat = (gauge: Gauge | null): StatValue => ({
  current: gauge?.current ?? 0,
  maximum: gauge?.max ?? 0,
});

const mapLocationName = (locationName: LocationName): GameNamedId => ({
  id: locationName.id,
  name: locationName.display_name,
});

const mapPlayerVitals = (
  actor: ActorFrame,
  vitals: ActorVitals,
): PlayerVitals => {
  const state = actor.state;
  const environment = actor.environment;

  return {
    health: mapStat(vitals.health),
    oxygen: mapStat(vitals.oxygen),
    hunger: mapStat(vitals.hunger),
    thirst: mapStat(vitals.thirst),
    body_temperature: vitals.body_temperature?.current ?? 0,
    heart_rate: vitals.heart_rate,
    gravity: vitals.gravity,
    pressure: vitals.pressure,
    intoxication_level: vitals.intoxication_level,
    locomotion: state?.locomotion ?? 0,
    crew_role: state?.crew_role ?? 0,
    seat_name: toNullableText(state?.seat_name ?? null),
    outside_temperature: environment?.external_temperature ?? 0,
    has_breathable_air: environment?.breathable_atmosphere ?? false,
    ambient_radiation_rate: environment?.ambient_radiation_rate ?? 0,
    player_name: toNullableText(state?.player_name ?? null),
    operator_mode: state?.operator_mode ?? null,
    crime_stat: state?.crime_stat ?? 0,
  };
};

/**
 * Only the pilot seat has the counts. In a different seat, the game gives
 * the types without an amount, which is the same as 0: thus no counts.
 */
const mapCountermeasures = (weapons: WeaponsFrame | null, crewRole: number) => {
  if (crewRole !== GameCrewRole.Pilot || weapons === null) return null;

  const counts = { decoys: 0, noise: 0 };
  for (const countermeasure of weapons.countermeasures) {
    if (countermeasure.type === GameCountermeasureType.Decoy)
      counts.decoys = countermeasure.amount;
    else if (countermeasure.type === GameCountermeasureType.Noise)
      counts.noise = countermeasure.amount;
  }
  return counts;
};

/** An absent message of a flight setting has both flags off */
const mapAvailability = (availability: Availability | null) => ({
  is_enabled: availability?.enabled ?? false,
  is_active: availability?.active ?? false,
});

const mapFlightSettings = (
  settings: FlightSettings | null,
): VehicleStatus["flight_settings"] => ({
  coupled: mapAvailability(settings?.ifcs_coupled ?? null),
  esp: mapAvailability(settings?.ifcs_esp ?? null),
  gravity_compensation: mapAvailability(
    settings?.ifcs_gravity_compensation ?? null,
  ),
  g_safe: mapAvailability(settings?.ifcs_g_safe ?? null),
  cruise_control: mapAvailability(settings?.ifcs_cruise_mode ?? null),
  speed_limiter: mapAvailability(settings?.ifcs_speed_limiter ?? null),
  proximity_assist: mapAvailability(settings?.ifcs_proximity_assist ?? null),
  landing_proximity_assist: mapAvailability(
    settings?.ifcs_proximity_assist_landing ?? null,
  ),
  stability_assist: mapAvailability(settings?.ifcs_stability ?? null),
  ifcs_core: mapAvailability(settings?.ifcs_core ?? null),
  wind_compensation: mapAvailability(settings?.ifcs_wind_compensation ?? null),
  command_behaviour: mapAvailability(settings?.ifcs_command_behaviour ?? null),
  has_spacebrake_boost: settings?.ifcs_spacebreak_enables_boost ?? false,
  has_g_safe_off_while_boosting:
    settings?.ifcs_g_safe_disabled_by_boost ?? false,
  has_advanced_hud_scm: settings?.advanced_hud_enabled_scm ?? false,
  has_advanced_hud_nav: settings?.advanced_hud_enabled_nav ?? false,
  has_advanced_hud_labels: settings?.advanced_hud_labels ?? false,
  has_course_prediction: settings?.course_prediction ?? false,
  has_light_amplification: settings?.flight_light_amplification ?? false,
});

const mapQuantumTravel = (
  quantumTravel: NonNullable<VehicleState["quantum_travel"]>,
): NonNullable<VehicleStatus["quantum_travel"]> => ({
  state: quantumTravel.state,
  spool: quantumTravel.spool_ratio,
  calibration: quantumTravel.calibration_ratio,
  destination:
    quantumTravel.destination === null
      ? null
      : mapLocationName(quantumTravel.destination),
  time_to_arrival_seconds: quantumTravel.eta_seconds,
  distance_meters: quantumTravel.remaining_distance_m,
});

/**
 * Without power of the thrusters, the game gives no hydrogen fuel. Proto3
 * reads the absent field as 0, thus 0 is an empty tank only with power.
 */
const mapHydrogenFuel = (
  instruments: VehicleFlight["instruments"],
  power: VehicleState["power"],
) => {
  const hydrogenFuel = instruments?.hydrogen_fuel ?? 0;
  return hydrogenFuel === 0 && !power?.engines ? null : hydrogenFuel;
};

const mapVehicle = (
  vehicle: VehicleState,
  weapons: WeaponsFrame | null,
  crewRole: number,
): VehicleStatus => {
  const flightState = vehicle.flight?.state ?? null;
  const instruments = vehicle.flight?.instruments ?? null;
  const boost = instruments?.boost ?? null;
  const power = vehicle.power;

  return {
    name: vehicle.name,
    class_name: vehicle.class_name,
    manufacturer: toNullableText(vehicle.manufacturer),
    type: vehicle.type,
    speed: instruments?.speed ?? 0,
    vertical_speed: toFiniteNumber(instruments?.vertical_speed_indicator ?? 0),
    heading: instruments?.heading ?? 0,
    hydrogen_fuel: mapHydrogenFuel(instruments, power),
    quantum_fuel: instruments?.quantum_fuel ?? null,
    boost: {
      is_engaged: boost?.engaged ?? false,
      output: boost?.output ?? 0,
      reserves: boost?.reserves ?? 0,
      is_critical: boost?.critical ?? false,
    },
    g_load: instruments?.g_meter?.current ?? null,
    g_load_peak: instruments?.g_meter?.max ?? null,
    altitude_above_ground: toAltitude(instruments?.radar_altitude ?? null),
    altitude_above_sea_level: toAltitude(instruments?.altitude ?? null),
    atmospheric_density: instruments?.atmospheric_density ?? 0,
    countermeasures: mapCountermeasures(weapons, crewRole),
    power:
      power === null
        ? null
        : {
            main: power.powerplants,
            thrusters: power.engines,
            weapons: power.weapons,
            shields: power.shield_generators && power.shield_emitters,
            coolers: power.coolers,
            life_support: power.life_support,
            gravity_generators: power.gravity_generators,
            sensors: power.sensors,
          },
    has_lights_on: vehicle.lights_enabled,
    is_landed: flightState?.is_landed ?? false,
    landing_gear: flightState?.gear ?? null,
    vtol: flightState?.vtol ?? null,
    transformation: flightState?.transformation ?? null,
    doors:
      vehicle.doors === null
        ? null
        : {
            open_state: vehicle.doors.open_state,
            lock_state: vehicle.doors.lock_state,
          },
    annunciators:
      vehicle.annunciators === null
        ? null
        : {
            power: vehicle.annunciators.pwr,
            weapons: vehicle.annunciators.wpn,
            thrusters: vehicle.annunciators.thr,
            shields: vehicle.annunciators.shld,
            coolers: vehicle.annunciators.cool,
            quantum_drive: vehicle.annunciators.qdrv,
            radar: vehicle.annunciators.radr,
            proximity: vehicle.annunciators.prox,
            hit: vehicle.annunciators.hit,
            missile: vehicle.annunciators.misl,
          },
    master_mode:
      vehicle.master_mode === null
        ? null
        : {
            mode: vehicle.master_mode.mode,
            is_spooled: vehicle.master_mode.spooled,
          },
    shields:
      vehicle.shields === null
        ? null
        : { total: vehicle.shields.level, faces: vehicle.shields.faces },
    hull_health: vehicle.health,
    flight_settings: mapFlightSettings(vehicle.flight?.settings ?? null),
    quantum_travel:
      vehicle.quantum_travel === null
        ? null
        : mapQuantumTravel(vehicle.quantum_travel),
  };
};

const mapWeapons = (weapons: WeaponsFrame): WeaponsStatus => {
  const settings = weapons.settings;

  return {
    settings: {
      is_gimbal_locked: settings?.gimbals_locked ?? false,
      has_staggered_fire: settings?.staggered_fire ?? false,
      has_pip_lag: settings?.use_lag_pips ?? false,
      has_pip_single: settings?.use_single_pips ?? false,
      has_pip_fade: settings?.use_fading_pips ?? false,
      has_precision_lines: settings?.precision_lines ?? false,
      has_magnified_ui: settings?.magnified_ui ?? false,
      has_fallback_convergence_distance:
        settings?.fallback_convergence_distance ?? false,
    },
    preset_index: weapons.preset_index,
    preset_name: toNullableText(weapons.preset_name),
    weapons: weapons.weapons.map((weapon) => ({
      name: weapon.name,
      is_powered: weapon.is_powered,
      is_ready: weapon.ready_to_fire,
      is_in_preset: weapon.contained_in_preset,
    })),
  };
};

const mapContractDetails = (details: ContractDetails): TrackedContract => ({
  id: toNullableText(details.contract_id),
  title: toNullableText(details.title),
  giver: toNullableText(details.giver_name),
  objective: toNullableText(details.current_objective?.text ?? null),
  objectives_completed: details.objectives_completed,
  objectives_total: details.objectives_total,
  // The schema refuses a time above `Number.MAX_SAFE_INTEGER`
  ends_at:
    details.ends_at_unix_ms === null ? null : Number(details.ends_at_unix_ms),
});

/**
 * A tracked contract has a revision above 0. The game sends the details once
 * for each revision.
 */
const getTrackedContractInFrame = (contract: ActorContract | null) => {
  if (contract === null || contract.revision === 0)
    return TrackedContractInFrame.None;
  return contract.details === null
    ? TrackedContractInFrame.WithoutDetails
    : TrackedContractInFrame.Details;
};

const mapLocation = (
  location: ActorLocation,
  refusedFields: RefusedStateField[],
): LocationValue => ({
  locations: location.hierarchy.map(mapLocationName),
  jurisdiction:
    location.jurisdiction === null
      ? null
      : checkStatePart(
          gameNamedIdSchema,
          mapLocationName(location.jurisdiction),
          CapabilityId.Location,
          ["value", "jurisdiction"],
          refusedFields,
        ),
  is_armistice_zone: location.armistice_zone,
});

const mapDebugInfo = (debugInfo: GameDebugInfoFrame): GameDebugInfo => ({
  frames_per_second: debugInfo.fps,
  frame_time_milliseconds: debugInfo.frame_time_ms,
  video_memory_used: debugInfo.vram?.used_mb ?? 0,
  video_memory_budget: debugInfo.vram?.budget_mb ?? 0,
  ping_milliseconds: debugInfo.network?.ping_ms ?? 0,
  server_frames_per_second: debugInfo.server?.fps ?? 0,
  // The schema refuses a time above `Number.MAX_SAFE_INTEGER`
  universe_time: Number(debugInfo.universe_time_unix_ms),
  shard: toNullableText(debugInfo.shard_id),
});

const mapGameSession = (
  game: GameFrame,
  refusedFields: RefusedStateField[],
): GameSessionValue => ({
  state: game.state,
  game_mode: toNullableText(game.game_mode),
  debug:
    game.debug === null
      ? null
      : checkStatePart(
          gameDebugInfoSchema,
          mapDebugInfo(game.debug),
          CapabilityId.GameSession,
          ["value", "debug"],
          refusedFields,
        ),
});

/** The last life event of the events of the frame */
const findLifeEvent = (events: Frame["events"]) =>
  events?.events.findLast(({ type }) => LIFE_EVENT_TYPES.includes(type))
    ?.type ?? null;

/**
 * The values of one frame:
 *
 * - Without the part of the actor (for example in the main menu): no
 *   `player_status`, no `wallet_balance` and no `location`.
 * - Without the vitals, or with a maximum health of 0: `vitals` is null.
 * - Without the state of the actor, or with a balance of 0: no
 *   `wallet_balance`. The game gives 0 while it does not know the balance
 *   (the rule of the SDK of the game).
 * - Without the location of the state, or with an empty hierarchy (the
 *   game does not know the location yet): no `location`.
 * - Without the part of the game: no `game_session`.
 * - `last_life_event` is always null: the relay fills it in (see
 *   `DerivedStateValues.lifeEvent`).
 *
 * A field of a part (`vitals`, `vehicle`, `weapons` and `tracked_contract`
 * of `player_status`, `jurisdiction` of `location` and `debug` of
 * `game_session`) outside of its schema makes only its part null. The other
 * parts stay.
 */
const deriveStateValues = (frame: Uint8Array): DerivedStateValues => {
  const { vehicle, weapons, events, actor, game } = decodeProtobufMessage(
    TELEMETRY_STREAM_RESPONSE,
    frame,
  );

  const refusedFields: RefusedStateField[] = [];
  const values: StateValue[] = [];
  let trackedContract = TrackedContractInFrame.None;

  if (actor !== null) {
    const vitals =
      actor.vitals !== null && (actor.vitals.health?.max ?? 0) > 0
        ? actor.vitals
        : null;
    const crewRole = actor.state?.crew_role ?? 0;
    const contract = actor.state?.tracked_contract ?? null;
    trackedContract = getTrackedContractInFrame(contract);
    const vehicleState = vehicle?.state ?? null;

    values.push({
      capability_id: CapabilityId.PlayerStatus,
      capability_version: 4,
      value: {
        vitals:
          vitals === null
            ? null
            : checkStatePart(
                playerVitalsSchema,
                mapPlayerVitals(actor, vitals),
                CapabilityId.PlayerStatus,
                ["value", "vitals"],
                refusedFields,
              ),
        vehicle:
          vehicleState === null
            ? null
            : checkStatePart(
                vehicleStatusSchema,
                mapVehicle(vehicleState, weapons, crewRole),
                CapabilityId.PlayerStatus,
                ["value", "vehicle"],
                refusedFields,
              ),
        weapons:
          weapons === null
            ? null
            : checkStatePart(
                weaponsStatusSchema,
                mapWeapons(weapons),
                CapabilityId.PlayerStatus,
                ["value", "weapons"],
                refusedFields,
              ),
        tracked_contract:
          trackedContract !== TrackedContractInFrame.Details ||
          !contract?.details
            ? null
            : checkStatePart(
                trackedContractSchema,
                mapContractDetails(contract.details),
                CapabilityId.PlayerStatus,
                ["value", "tracked_contract"],
                refusedFields,
              ),
        last_life_event: null,
      },
    });

    const state = actor.state;
    if (state !== null && state.uec_balance !== 0n)
      values.push({
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        // The schema refuses a balance above `Number.MAX_SAFE_INTEGER`
        value: { balance: Number(state.uec_balance) },
      });

    if (state?.location && state.location.hierarchy.length > 0)
      values.push({
        capability_id: CapabilityId.Location,
        capability_version: 1,
        value: mapLocation(state.location, refusedFields),
      });
  }

  if (game !== null)
    values.push({
      capability_id: CapabilityId.GameSession,
      capability_version: 1,
      value: mapGameSession(game, refusedFields),
    });

  return {
    values,
    refusedFields,
    trackedContract,
    lifeEvent: findLifeEvent(events),
    hasPlayer: actor !== null,
  };
};

const toSources = (
  statePrefix: string,
  officialPrefix: string,
  names: Readonly<Record<string, string>>,
): StateFieldSources[StateCapabilityId] =>
  Object.fromEntries(
    Object.entries(names).map(([name, officialName]) => [
      `${statePrefix}${name}`,
      [`${officialPrefix}${officialName}`],
    ]),
  );

const FLIGHT_SETTINGS = {
  coupled: "ifcs_coupled",
  esp: "ifcs_esp",
  gravity_compensation: "ifcs_gravity_compensation",
  g_safe: "ifcs_g_safe",
  cruise_control: "ifcs_cruise_mode",
  speed_limiter: "ifcs_speed_limiter",
  proximity_assist: "ifcs_proximity_assist",
  landing_proximity_assist: "ifcs_proximity_assist_landing",
  stability_assist: "ifcs_stability",
  ifcs_core: "ifcs_core",
  wind_compensation: "ifcs_wind_compensation",
  command_behaviour: "ifcs_command_behaviour",
};

const FIELD_SOURCES: StateFieldSources = {
  [CapabilityId.PlayerStatus]: {
    ...toSources("vitals.", "actor.vitals.", {
      "health.current": "health.current",
      "health.maximum": "health.max",
      "oxygen.current": "oxygen.current",
      "oxygen.maximum": "oxygen.max",
      "hunger.current": "hunger.current",
      "hunger.maximum": "hunger.max",
      "thirst.current": "thirst.current",
      "thirst.maximum": "thirst.max",
      body_temperature: "body_temperature.current",
      heart_rate: "heart_rate",
      gravity: "gravity",
      pressure: "pressure",
      intoxication_level: "intoxication_level",
    }),
    ...toSources("vitals.", "actor.state.", {
      locomotion: "locomotion",
      crew_role: "crew_role",
      seat_name: "seat_name",
      player_name: "player_name",
      operator_mode: "operator_mode",
      crime_stat: "crime_stat",
    }),
    ...toSources("vitals.", "actor.environment.", {
      outside_temperature: "external_temperature",
      has_breathable_air: "breathable_atmosphere",
      ambient_radiation_rate: "ambient_radiation_rate",
    }),

    ...toSources("vehicle.", "vehicle.state.", {
      name: "name",
      class_name: "class_name",
      manufacturer: "manufacturer",
      type: "type",
      has_lights_on: "lights_enabled",
      "doors.open_state": "doors.open_state",
      "doors.lock_state": "doors.lock_state",
      "master_mode.mode": "master_mode.mode",
      "master_mode.is_spooled": "master_mode.spooled",
      "shields.total": "shields.level",
      "shields.faces[]": "shields.faces",
      hull_health: "health",
    }),
    ...toSources("vehicle.", "vehicle.state.flight.instruments.", {
      speed: "speed",
      vertical_speed: "vertical_speed_indicator",
      heading: "heading",
      hydrogen_fuel: "hydrogen_fuel",
      quantum_fuel: "quantum_fuel",
      "boost.is_engaged": "boost.engaged",
      "boost.output": "boost.output",
      "boost.reserves": "boost.reserves",
      "boost.is_critical": "boost.critical",
      g_load: "g_meter.current",
      g_load_peak: "g_meter.max",
      altitude_above_ground: "radar_altitude",
      altitude_above_sea_level: "altitude",
      atmospheric_density: "atmospheric_density",
    }),
    ...toSources("vehicle.", "vehicle.state.flight.state.", {
      is_landed: "is_landed",
      landing_gear: "gear",
      vtol: "vtol",
      transformation: "transformation",
    }),
    ...toSources("vehicle.countermeasures.", "weapons.countermeasures.", {
      decoys: "amount",
      noise: "amount",
    }),
    ...toSources("vehicle.power.", "vehicle.state.power.", {
      main: "powerplants",
      thrusters: "engines",
      weapons: "weapons",
      coolers: "coolers",
      life_support: "life_support",
      gravity_generators: "gravity_generators",
      sensors: "sensors",
    }),
    "vehicle.power.shields": [
      "vehicle.state.power.shield_generators",
      "vehicle.state.power.shield_emitters",
    ],
    ...toSources("vehicle.annunciators.", "vehicle.state.annunciators.", {
      power: "pwr",
      weapons: "wpn",
      thrusters: "thr",
      shields: "shld",
      coolers: "cool",
      quantum_drive: "qdrv",
      radar: "radr",
      proximity: "prox",
      hit: "hit",
      missile: "misl",
    }),
    ...toSources("vehicle.flight_settings.", "vehicle.state.flight.settings.", {
      ...Object.fromEntries(
        Object.entries(FLIGHT_SETTINGS).flatMap(([name, officialName]) => [
          [`${name}.is_enabled`, `${officialName}.enabled`],
          [`${name}.is_active`, `${officialName}.active`],
        ]),
      ),
      has_spacebrake_boost: "ifcs_spacebreak_enables_boost",
      has_g_safe_off_while_boosting: "ifcs_g_safe_disabled_by_boost",
      has_advanced_hud_scm: "advanced_hud_enabled_scm",
      has_advanced_hud_nav: "advanced_hud_enabled_nav",
      has_advanced_hud_labels: "advanced_hud_labels",
      has_course_prediction: "course_prediction",
      has_light_amplification: "flight_light_amplification",
    }),
    ...toSources("vehicle.quantum_travel.", "vehicle.state.quantum_travel.", {
      state: "state",
      spool: "spool_ratio",
      calibration: "calibration_ratio",
      "destination.id": "destination.id",
      "destination.name": "destination.display_name",
      time_to_arrival_seconds: "eta_seconds",
      distance_meters: "remaining_distance_m",
    }),

    ...toSources("weapons.settings.", "weapons.settings.", {
      is_gimbal_locked: "gimbals_locked",
      has_staggered_fire: "staggered_fire",
      has_pip_lag: "use_lag_pips",
      has_pip_single: "use_single_pips",
      has_pip_fade: "use_fading_pips",
      has_precision_lines: "precision_lines",
      has_magnified_ui: "magnified_ui",
      has_fallback_convergence_distance: "fallback_convergence_distance",
    }),
    ...toSources("weapons.", "weapons.", {
      preset_index: "preset_index",
      preset_name: "preset_name",
      "weapons[].name": "weapons.name",
      "weapons[].is_powered": "weapons.is_powered",
      "weapons[].is_ready": "weapons.ready_to_fire",
      "weapons[].is_in_preset": "weapons.contained_in_preset",
    }),

    ...toSources("tracked_contract.", "actor.state.tracked_contract.details.", {
      id: "contract_id",
      title: "title",
      giver: "giver_name",
      objective: "current_objective.text",
      objectives_completed: "objectives_completed",
      objectives_total: "objectives_total",
      ends_at: "ends_at_unix_ms",
    }),

    "last_life_event.type": ["events.events.type"],
    // The relay gives the time of the frame
    "last_life_event.occurred_at": [],
  },
  [CapabilityId.WalletBalance]: { balance: ["actor.state.uec_balance"] },
  [CapabilityId.Location]: toSources("", "actor.state.location.", {
    "locations[].id": "hierarchy.id",
    "locations[].name": "hierarchy.display_name",
    "jurisdiction.id": "jurisdiction.id",
    "jurisdiction.name": "jurisdiction.display_name",
    is_armistice_zone: "armistice_zone",
  }),
  [CapabilityId.GameSession]: {
    ...toSources("", "game.", { state: "state", game_mode: "game_mode" }),
    ...toSources("debug.", "game.debug.", {
      frames_per_second: "fps",
      frame_time_milliseconds: "frame_time_ms",
      video_memory_used: "vram.used_mb",
      video_memory_budget: "vram.budget_mb",
      ping_milliseconds: "network.ping_ms",
      server_frames_per_second: "server.fps",
      universe_time: "universe_time_unix_ms",
      shard: "shard_id",
    }),
  },
};

export const GRPC_FRAME_MAPPING_V4: GrpcFrameMapping = {
  version: 4,
  frameDefinition: TELEMETRY_STREAM_RESPONSE,
  fieldSources: FIELD_SOURCES,
  deriveStateValues,
};
