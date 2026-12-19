import * as z from "zod";

/**
 * The game actions that the Game Telemetry of the game client lists
 * (`ListTriggerableActions`), in the order of the game: 193 actions in 17
 * categories. Source: the action list of StarDeck in the official SDK of the
 * game (`cig-oss/starcitizen-sdk`, tag `sc-5.0.4`), which agrees with our own
 * call of the PTU 5.0 (build 13459838) on 2026-12-18. That call did not give
 * `foip_pushtotalk` and `foip_pushtotalk_proximity`.
 *
 * The capability `game_actions` offers all of them (decision of the owner of
 * 2026-12-18), also `v_self_destruct` and `v_eject`. The desktop companion
 * compiles this list in (`catalog.json` of the shared definitions) and
 * applies no other action.
 *
 * The list is data of SAM, not a part of the capability: a new action needs
 * no new version of `game_actions` (decision 71 of the concept). A name or a
 * category is immutable data: the action log stores it. A game build that
 * adds an action needs a new entry here and a new release of the desktop
 * companion.
 */

/** The categories of the game, in the order of the game */
export const GAME_ACTION_CATEGORIES = [
  "lights_controller",
  "player",
  "player_choice",
  "player_emotes",
  "player_input_optical_tracking",
  "seat_general",
  "spaceship_docking",
  "spaceship_general",
  "spaceship_mining",
  "spaceship_movement",
  "spaceship_power",
  "spaceship_quantum",
  "spaceship_radar",
  "spaceship_salvage",
  "spaceship_scanning",
  "spaceship_target_hailing",
  "spaceship_weapons",
] as const;

export type GameActionCategory = (typeof GAME_ACTION_CATEGORIES)[number];

export interface GameActionDefinition {
  /** The name of the game, for example `v_lights_on` */
  readonly name: string;
  readonly category: GameActionCategory;
  /** The game accepts a hold time for the action */
  readonly holdable: boolean;
}

export const GAME_ACTIONS = [
  { name: "v_lights", category: "lights_controller", holdable: false },
  { name: "v_lights_off", category: "lights_controller", holdable: false },
  { name: "v_lights_on", category: "lights_controller", holdable: false },
  { name: "mobiglas", category: "player", holdable: false },
  { name: "toggleEquipHelmet", category: "player", holdable: false },
  { name: "toggle_flashlight", category: "player", holdable: false },
  { name: "v_starmap", category: "player", holdable: false },
  { name: "visor_wipe", category: "player", holdable: false },
  { name: "pc_pit_inventory", category: "player_choice", holdable: false },
  { name: "emote_agree", category: "player_emotes", holdable: false },
  { name: "emote_angry", category: "player_emotes", holdable: false },
  { name: "emote_atease", category: "player_emotes", holdable: false },
  { name: "emote_attention", category: "player_emotes", holdable: false },
  { name: "emote_blah", category: "player_emotes", holdable: false },
  { name: "emote_bored", category: "player_emotes", holdable: false },
  { name: "emote_bow", category: "player_emotes", holdable: false },
  { name: "emote_burp", category: "player_emotes", holdable: false },
  { name: "emote_cheer", category: "player_emotes", holdable: false },
  { name: "emote_chicken", category: "player_emotes", holdable: false },
  { name: "emote_clap", category: "player_emotes", holdable: false },
  { name: "emote_come", category: "player_emotes", holdable: false },
  { name: "emote_cry", category: "player_emotes", holdable: false },
  { name: "emote_dance", category: "player_emotes", holdable: false },
  { name: "emote_disagree", category: "player_emotes", holdable: false },
  { name: "emote_failure", category: "player_emotes", holdable: false },
  { name: "emote_flex", category: "player_emotes", holdable: false },
  { name: "emote_flirt", category: "player_emotes", holdable: false },
  { name: "emote_gasp", category: "player_emotes", holdable: false },
  { name: "emote_gloat", category: "player_emotes", holdable: false },
  { name: "emote_greet", category: "player_emotes", holdable: false },
  { name: "emote_laugh", category: "player_emotes", holdable: false },
  { name: "emote_launch", category: "player_emotes", holdable: false },
  { name: "emote_point", category: "player_emotes", holdable: false },
  { name: "emote_rude", category: "player_emotes", holdable: false },
  { name: "emote_salute", category: "player_emotes", holdable: false },
  { name: "emote_sit", category: "player_emotes", holdable: false },
  { name: "emote_sleep", category: "player_emotes", holdable: false },
  { name: "emote_smell", category: "player_emotes", holdable: false },
  { name: "emote_taunt", category: "player_emotes", holdable: false },
  { name: "emote_threaten", category: "player_emotes", holdable: false },
  { name: "emote_wait", category: "player_emotes", holdable: false },
  { name: "emote_wave", category: "player_emotes", holdable: false },
  { name: "emote_whistle", category: "player_emotes", holdable: false },
  {
    name: "foip_cyclechannel",
    category: "player_input_optical_tracking",
    holdable: false,
  },
  {
    name: "foip_pushtotalk",
    category: "player_input_optical_tracking",
    holdable: true,
  },
  {
    name: "foip_pushtotalk_proximity",
    category: "player_input_optical_tracking",
    holdable: true,
  },
  {
    name: "foip_viewownplayer",
    category: "player_input_optical_tracking",
    holdable: true,
  },
  {
    name: "headtrack_enabled",
    category: "player_input_optical_tracking",
    holdable: false,
  },
  {
    name: "headtrack_recenter_device",
    category: "player_input_optical_tracking",
    holdable: false,
  },
  {
    name: "hmd_recenter",
    category: "player_input_optical_tracking",
    holdable: false,
  },
  {
    name: "hmd_theater_mode_toggle",
    category: "player_input_optical_tracking",
    holdable: false,
  },
  {
    name: "hmd_toggle",
    category: "player_input_optical_tracking",
    holdable: false,
  },
  { name: "v_close_all_doors", category: "seat_general", holdable: false },
  { name: "v_lock_all_doors", category: "seat_general", holdable: false },
  { name: "v_lock_all_ports", category: "seat_general", holdable: false },
  { name: "v_open_all_doors", category: "seat_general", holdable: false },
  { name: "v_toggle_all_doorlocks", category: "seat_general", holdable: false },
  { name: "v_toggle_all_doors", category: "seat_general", holdable: false },
  { name: "v_toggle_all_portlocks", category: "seat_general", holdable: false },
  { name: "v_unlock_all_doors", category: "seat_general", holdable: false },
  { name: "v_unlock_all_ports", category: "seat_general", holdable: false },
  { name: "v_eject", category: "seat_general", holdable: false },
  { name: "v_emergency_exit", category: "seat_general", holdable: false },
  {
    name: "v_enter_remote_turret_1",
    category: "seat_general",
    holdable: false,
  },
  {
    name: "v_enter_remote_turret_2",
    category: "seat_general",
    holdable: false,
  },
  {
    name: "v_enter_remote_turret_3",
    category: "seat_general",
    holdable: false,
  },
  {
    name: "v_light_amplification_off",
    category: "seat_general",
    holdable: false,
  },
  {
    name: "v_light_amplification_on",
    category: "seat_general",
    holdable: false,
  },
  {
    name: "v_light_amplification_toggle",
    category: "seat_general",
    holdable: false,
  },
  {
    name: "v_operator_mode_cycle_back",
    category: "seat_general",
    holdable: false,
  },
  {
    name: "v_operator_mode_cycle_forward",
    category: "seat_general",
    holdable: false,
  },
  { name: "v_set_flight_mode", category: "seat_general", holdable: false },
  { name: "v_set_guns_mode", category: "seat_general", holdable: false },
  { name: "v_set_mining_mode", category: "seat_general", holdable: false },
  { name: "v_set_quantum_mode", category: "seat_general", holdable: false },
  { name: "v_set_refuel_mode", category: "seat_general", holdable: false },
  { name: "v_set_salvage_mode", category: "seat_general", holdable: false },
  { name: "v_set_scan_mode", category: "seat_general", holdable: false },
  {
    name: "v_toggle_docking_request",
    category: "spaceship_docking",
    holdable: false,
  },
  { name: "v_flightready", category: "spaceship_general", holdable: false },
  { name: "v_self_destruct", category: "spaceship_general", holdable: false },
  {
    name: "v_toggle_mining_laser_type",
    category: "spaceship_mining",
    holdable: false,
  },
  {
    name: "v_mining_use_consumable1",
    category: "spaceship_mining",
    holdable: false,
  },
  {
    name: "v_mining_use_consumable2",
    category: "spaceship_mining",
    holdable: false,
  },
  {
    name: "v_mining_use_consumable3",
    category: "spaceship_mining",
    holdable: false,
  },
  {
    name: "v_mining_use_permanent_modifier",
    category: "spaceship_mining",
    holdable: false,
  },
  {
    name: "v_jettison_volatile_cargo",
    category: "spaceship_mining",
    holdable: false,
  },
  { name: "v_atc_request", category: "spaceship_movement", holdable: false },
  {
    name: "v_atc_loading_area_request",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_toggle_landing_system",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_deploy_landing_system",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_retract_landing_system",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_flight_advanced_hud_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_flight_advanced_hud_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_flight_advanced_hud_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_toggle_gforce_safety",
    category: "spaceship_movement",
    holdable: false,
  },
  { name: "v_ifcs_gsafe_on", category: "spaceship_movement", holdable: false },
  { name: "v_ifcs_gsafe_off", category: "spaceship_movement", holdable: false },
  {
    name: "v_ifcs_command_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_command_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_command_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  { name: "v_ifcs_core_off", category: "spaceship_movement", holdable: false },
  { name: "v_ifcs_core_on", category: "spaceship_movement", holdable: false },
  {
    name: "v_ifcs_core_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_gravity_compensation_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_gravity_compensation_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_gravity_compensation_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_proximity_assist_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_proximity_assist_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_proximity_assist_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_reset_gmeter_max",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_speed_limiter_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_speed_limiter_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_speed_limiter_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_speed_limiter_down",
    category: "spaceship_movement",
    holdable: true,
  },
  {
    name: "v_ifcs_speed_limiter_up",
    category: "spaceship_movement",
    holdable: true,
  },
  {
    name: "v_ifcs_stability_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_stability_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_stability_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_toggle_esp",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_vector_decoupling_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_vector_decoupling_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_vector_decoupling_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_wind_compensation_off",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_wind_compensation_on",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_wind_compensation_toggle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_throttle_swap_mode",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_throttle_set_sticky",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_ifcs_throttle_set_normal",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_master_mode_cycle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_master_mode_set_nav",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_master_mode_set_scm",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_transform_cycle",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_transform_deploy",
    category: "spaceship_movement",
    holdable: false,
  },
  {
    name: "v_transform_retract",
    category: "spaceship_movement",
    holdable: false,
  },
  { name: "v_vtol_off", category: "spaceship_movement", holdable: false },
  { name: "v_vtol_on", category: "spaceship_movement", holdable: false },
  { name: "v_vtol_toggle", category: "spaceship_movement", holdable: false },
  { name: "v_power_set_off", category: "spaceship_power", holdable: false },
  { name: "v_power_set_on", category: "spaceship_power", holdable: false },
  {
    name: "v_power_set_shields_off",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_power_set_shields_on",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_power_set_thrusters_off",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_power_set_thrusters_on",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_power_set_weapons_off",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_power_set_weapons_on",
    category: "spaceship_power",
    holdable: false,
  },
  { name: "v_power_toggle", category: "spaceship_power", holdable: false },
  {
    name: "v_power_toggle_shields",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_power_toggle_thrusters",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_power_toggle_weapons",
    category: "spaceship_power",
    holdable: false,
  },
  {
    name: "v_toggle_qdrive_engagement",
    category: "spaceship_quantum",
    holdable: false,
  },
  { name: "v_invoke_ping", category: "spaceship_radar", holdable: true },
  {
    name: "v_salvage_toggle_gimbal_mode",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_reset_gimbal",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_increase_beam_spacing",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_decrease_beam_spacing",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_toggle_beam_spacing_axis",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_focus_all_heads",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_focus_left",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_focus_right",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_focus_fracture",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_focus_disintegrate",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_cycle_modifiers_focused",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_cycle_modifiers_left",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_cycle_modifiers_right",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_salvage_cycle_modifiers_structural",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "tractor_beam_vehicle_increase_distance",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "tractor_beam_vehicle_decrease_distance",
    category: "spaceship_salvage",
    holdable: false,
  },
  {
    name: "v_scanning_trigger_scan",
    category: "spaceship_scanning",
    holdable: true,
  },
  {
    name: "v_inc_scan_focus_level",
    category: "spaceship_scanning",
    holdable: false,
  },
  {
    name: "v_dec_scan_focus_level",
    category: "spaceship_scanning",
    holdable: false,
  },
  {
    name: "v_target_hail",
    category: "spaceship_target_hailing",
    holdable: false,
  },
  {
    name: "v_weapon_gimbals_state_set_locked",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_gimbals_state_set_unlocked",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_gimbals_state_toggle",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_combination_type_set_combined_weapon_group",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_combination_type_set_single",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_combination_type_toggle",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_fade_off",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_fade_on",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_fade_toggle",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_prec_line_off",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_prec_line_on",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_prec_line_toggle",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_set_lag",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_set_lead",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_pip_toggle_lead_lag",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_staggered_fire_off",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_staggered_fire_on",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_staggered_fire_toggle",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_ui_scale_off",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_ui_scale_on",
    category: "spaceship_weapons",
    holdable: false,
  },
  {
    name: "v_weapon_ui_scale_toggle",
    category: "spaceship_weapons",
    holdable: false,
  },
] as const satisfies readonly GameActionDefinition[];

export type GameActionName = (typeof GAME_ACTIONS)[number]["name"];

export const GAME_ACTION_NAMES = GAME_ACTIONS.map(({ name }) => name) as [
  GameActionName,
  ...GameActionName[],
];

/**
 * The actions that the player cannot undo, or that harm the player or the
 * ship. The control UIs protect them against an accidental press. StarDeck
 * protects the same actions.
 */
export const DESTRUCTIVE_GAME_ACTION_NAMES = [
  "v_self_destruct",
  "v_eject",
  "v_emergency_exit",
  "v_jettison_volatile_cargo",
] as const satisfies readonly GameActionName[];

export type DestructiveGameActionName =
  (typeof DESTRUCTIVE_GAME_ACTION_NAMES)[number];

export const isDestructiveGameAction = (
  actionName: string,
): actionName is DestructiveGameActionName =>
  DESTRUCTIVE_GAME_ACTION_NAMES.some((name) => name === actionName);

export const gameActionNameSchema = z.enum(GAME_ACTION_NAMES);

const GAME_ACTIONS_BY_NAME: ReadonlyMap<string, GameActionDefinition> = new Map(
  GAME_ACTIONS.map((action) => [action.name, action]),
);

/** Undefined for a name that is not in the list */
export const getGameAction = (name: string) => GAME_ACTIONS_BY_NAME.get(name);

/**
 * The names of the list among the names, each once, in the order of
 * `GAME_ACTIONS`. It leaves out an unknown name: for example a name of a
 * grant for actions gives no access when the list does not have it.
 */
export const toKnownGameActionNames = (
  names: Iterable<string>,
): GameActionName[] => {
  const nameSet = new Set(names);
  return GAME_ACTION_NAMES.filter((name) => nameSet.has(name));
};
