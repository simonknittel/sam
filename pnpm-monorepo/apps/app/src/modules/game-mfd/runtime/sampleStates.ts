import {
  GameAnnunciatorState,
  GameCrewRole,
  GameDeploymentState,
  GameEventType,
  GameLocomotion,
  GameMasterMode,
  GameOperatorMode,
  GameQuantumTravelState,
  GameSessionState,
  type GameSessionValue,
  type LocationValue,
  type PlayerStatusValue,
  type WalletBalanceValue,
} from "@sam-monorepo/domain";

/**
 * Invented values for the editor: a ship in flight where each widget has
 * something to show
 */

/** The time of SAM in the editor */
export const SAMPLE_TIME = new Date(0);

const MILLISECONDS_PER_MINUTE = 60_000;

const IN_EFFECT = { is_enabled: true, is_active: true };
const TURNED_OFF = { is_enabled: false, is_active: false };

export const SAMPLE_PLAYER_STATUS: PlayerStatusValue = {
  vitals: {
    health: { current: 86, maximum: 100 },
    oxygen: { current: 0.94, maximum: 1 },
    hunger: { current: 71, maximum: 100 },
    thirst: { current: 48, maximum: 100 },
    body_temperature: 36.7,
    heart_rate: 78,
    gravity: 1,
    pressure: 0.98,
    intoxication_level: 0,
    locomotion: GameLocomotion.Seated,
    crew_role: GameCrewRole.Pilot,
    seat_name: "AEGS_Gladius_Seat_Pilot_1",
    outside_temperature: 21,
    has_breathable_air: true,
    ambient_radiation_rate: 0,
    player_name: "Sample",
    operator_mode: GameOperatorMode.Flight,
    crime_stat: 1,
  },
  vehicle: {
    name: "Aegis Gladius",
    class_name: "AEGS_Gladius",
    manufacturer: "Aegis Dynamics",
    type: 1,
    speed: 742,
    vertical_speed: 12,
    heading: 47,
    hydrogen_fuel: 0.82,
    quantum_fuel: 0.64,
    boost: {
      is_engaged: false,
      output: 0.2,
      reserves: 0.77,
      is_critical: false,
    },
    g_load: 2.4,
    g_load_peak: 6.1,
    altitude_above_ground: 1_240,
    altitude_above_sea_level: 2_875,
    atmospheric_density: 0.4,
    countermeasures: { decoys: 38, noise: 5 },
    power: {
      main: true,
      thrusters: true,
      weapons: true,
      shields: true,
      coolers: true,
      life_support: true,
      gravity_generators: false,
      sensors: true,
    },
    has_lights_on: true,
    is_landed: false,
    landing_gear: GameDeploymentState.Retracted,
    vtol: GameDeploymentState.Retracted,
    transformation: GameDeploymentState.Retracted,
    doors: { open_state: 2, lock_state: 1 },
    annunciators: {
      power: GameAnnunciatorState.Off,
      weapons: GameAnnunciatorState.Off,
      thrusters: GameAnnunciatorState.Off,
      shields: GameAnnunciatorState.MinorOn,
      coolers: GameAnnunciatorState.Off,
      quantum_drive: GameAnnunciatorState.Off,
      radar: GameAnnunciatorState.Off,
      proximity: GameAnnunciatorState.Off,
      hit: GameAnnunciatorState.Off,
      missile: GameAnnunciatorState.Off,
    },
    master_mode: { mode: GameMasterMode.Navigation, is_spooled: true },
    shields: { total: 0.78, faces: [0.92, 0.35, 1, 0.85] },
    hull_health: 0.88,
    flight_settings: {
      coupled: IN_EFFECT,
      esp: IN_EFFECT,
      gravity_compensation: IN_EFFECT,
      g_safe: IN_EFFECT,
      cruise_control: TURNED_OFF,
      speed_limiter: TURNED_OFF,
      proximity_assist: TURNED_OFF,
      landing_proximity_assist: TURNED_OFF,
      stability_assist: IN_EFFECT,
      ifcs_core: IN_EFFECT,
      wind_compensation: { is_enabled: true, is_active: false },
      command_behaviour: TURNED_OFF,
      has_spacebrake_boost: true,
      has_g_safe_off_while_boosting: false,
      has_advanced_hud_scm: true,
      has_advanced_hud_nav: true,
      has_advanced_hud_labels: false,
      has_course_prediction: true,
      has_light_amplification: false,
    },
    quantum_travel: {
      state: GameQuantumTravelState.Idle,
      spool: 1,
      calibration: 0.6,
      destination: { id: "sample", name: "Crusader" },
      time_to_arrival_seconds: 184,
      distance_meters: 31_000_000_000,
    },
  },
  weapons: {
    settings: {
      is_gimbal_locked: false,
      has_staggered_fire: true,
      has_pip_lag: false,
      has_pip_single: false,
      has_pip_fade: true,
      has_precision_lines: true,
      has_magnified_ui: false,
      has_fallback_convergence_distance: false,
    },
    preset_index: 0,
    preset_name: "All Weapons",
    weapons: [
      {
        name: "KLWE_LaserRepeater_S3_1",
        is_powered: true,
        is_ready: true,
        is_in_preset: true,
      },
      {
        name: "KLWE_LaserRepeater_S3_2",
        is_powered: true,
        is_ready: true,
        is_in_preset: true,
      },
      {
        name: "GATS_BallisticGatling_S3_3",
        is_powered: true,
        is_ready: false,
        is_in_preset: true,
      },
    ],
  },
  tracked_contract: {
    id: "sample_contract",
    giver: "Sample Shipping Company",
    title: "Sample Contract: Small Cargo Haul",
    objective: "Deliver 4 SCU of cargo to the freight elevator",
    objectives_completed: 2,
    objectives_total: 5,
    ends_at: 25.5 * MILLISECONDS_PER_MINUTE,
  },
  last_life_event: {
    type: GameEventType.ActorSpawn,
    occurred_at: new Date(
      SAMPLE_TIME.getTime() - 42 * MILLISECONDS_PER_MINUTE,
    ).toISOString(),
  },
};

export const SAMPLE_WALLET_BALANCE: WalletBalanceValue = { balance: 1_250_000 };

export const SAMPLE_LOCATION: LocationValue = {
  locations: [
    { id: "StantonSolarSystem", name: "Stanton" },
    { id: "Crusader", name: "Crusader" },
    { id: "Orison", name: "Orison" },
  ],
  jurisdiction: { id: "Crusader", name: "Crusader Industries" },
  is_armistice_zone: true,
};

export const SAMPLE_GAME_SESSION: GameSessionValue = {
  state: GameSessionState.InGame,
  game_mode: "SC_Default",
  debug: {
    frames_per_second: 92,
    frame_time_milliseconds: 10.9,
    video_memory_used: 10_000,
    video_memory_budget: 24_000,
    ping_milliseconds: 38,
    server_frames_per_second: 28,
    universe_time: Date.UTC(2954, 0, 12, 8, 53),
    shard: "pub_euw1b_0000000_100",
  },
};
