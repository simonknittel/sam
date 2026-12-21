import { CapabilityId, type StateCapabilityId } from "./catalog.js";
import { GAME_TELEMETRY_DESCRIPTIONS } from "./gameTelemetryDescriptions.js";
import { getStateFieldDefinitionPath } from "./stateFields.js";

/** The official names of the fields. Empty: the value comes from SAM. */
type FieldSources = Readonly<Record<string, readonly string[]>>;

const toSources = (
  statePrefix: string,
  officialPrefix: string,
  names: Readonly<Record<string, string>>,
): FieldSources =>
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

/**
 * The fields of the game from which the mapping (`grpcFrameMappingV4.ts`)
 * takes each field of the states
 */
export const STATE_FIELD_SOURCES: Readonly<
  Record<StateCapabilityId, FieldSources>
> = {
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

const LIST_INDEX_PATTERN = /\[\d{1,3}\]/g;

/**
 * The official description of a field of a raw frame (see `RawFrameField`),
 * for example `weapons.weapons[1].name`. Null for an unknown field.
 */
export const getRawFieldDescription = (officialName: string) => {
  const name = officialName.replaceAll(LIST_INDEX_PATTERN, "");
  return Object.hasOwn(GAME_TELEMETRY_DESCRIPTIONS, name)
    ? (GAME_TELEMETRY_DESCRIPTIONS[name] ?? null)
    : null;
};

/**
 * The official description of a field of a state, for example
 * `vehicle.speed`. Null for a value that comes from SAM and for an unknown
 * field.
 */
export const getStateFieldDescription = (
  capabilityId: StateCapabilityId,
  path: string,
) => {
  const definitionPath = getStateFieldDefinitionPath(capabilityId, path);
  if (definitionPath === undefined) return null;

  const descriptions = (STATE_FIELD_SOURCES[capabilityId][definitionPath] ?? [])
    .map(getRawFieldDescription)
    .filter((description) => description !== null);
  return descriptions.length > 0 ? descriptions.join("\n\n") : null;
};
