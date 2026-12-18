-- A grant for actions names the game actions that the grantee can request
-- (decision 67 of docs/architecture/remote-control-program/README.md). Each
-- statement can run again after a failure.

-- AlterTable
ALTER TABLE "ShareGrant" ADD COLUMN IF NOT EXISTS "actionNames" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- A grant for actions from before this migration gave all actions, thus it
-- keeps all 191 actions of the game (GAME_ACTIONS of
-- packages/domain/src/remoteControlProgram/gameActions.ts at this time).
-- Production has no such grant: only the developer databases have them.
UPDATE "ShareGrant"
SET "actionNames" = ARRAY[
  'v_lights', 'v_lights_off', 'v_lights_on', 'mobiglas', 'toggleEquipHelmet',
  'toggle_flashlight', 'v_starmap', 'visor_wipe', 'pc_pit_inventory',
  'emote_agree', 'emote_angry', 'emote_atease', 'emote_attention',
  'emote_blah', 'emote_bored', 'emote_bow', 'emote_burp', 'emote_cheer',
  'emote_chicken', 'emote_clap', 'emote_come', 'emote_cry', 'emote_dance',
  'emote_disagree', 'emote_failure', 'emote_flex', 'emote_flirt',
  'emote_gasp', 'emote_gloat', 'emote_greet', 'emote_laugh', 'emote_launch',
  'emote_point', 'emote_rude', 'emote_salute', 'emote_sit', 'emote_sleep',
  'emote_smell', 'emote_taunt', 'emote_threaten', 'emote_wait', 'emote_wave',
  'emote_whistle', 'foip_cyclechannel', 'foip_viewownplayer',
  'headtrack_enabled', 'headtrack_recenter_device', 'hmd_recenter',
  'hmd_theater_mode_toggle', 'hmd_toggle', 'v_close_all_doors',
  'v_lock_all_doors', 'v_lock_all_ports', 'v_open_all_doors',
  'v_toggle_all_doorlocks', 'v_toggle_all_doors', 'v_toggle_all_portlocks',
  'v_unlock_all_doors', 'v_unlock_all_ports', 'v_eject', 'v_emergency_exit',
  'v_enter_remote_turret_1', 'v_enter_remote_turret_2',
  'v_enter_remote_turret_3', 'v_light_amplification_off',
  'v_light_amplification_on', 'v_light_amplification_toggle',
  'v_operator_mode_cycle_back', 'v_operator_mode_cycle_forward',
  'v_set_flight_mode', 'v_set_guns_mode', 'v_set_mining_mode',
  'v_set_quantum_mode', 'v_set_refuel_mode', 'v_set_salvage_mode',
  'v_set_scan_mode', 'v_toggle_docking_request', 'v_flightready',
  'v_self_destruct', 'v_toggle_mining_laser_type',
  'v_mining_use_consumable1', 'v_mining_use_consumable2',
  'v_mining_use_consumable3', 'v_mining_use_permanent_modifier',
  'v_jettison_volatile_cargo', 'v_atc_request', 'v_atc_loading_area_request',
  'v_toggle_landing_system', 'v_deploy_landing_system',
  'v_retract_landing_system', 'v_flight_advanced_hud_off',
  'v_flight_advanced_hud_on', 'v_flight_advanced_hud_toggle',
  'v_ifcs_toggle_gforce_safety', 'v_ifcs_gsafe_on', 'v_ifcs_gsafe_off',
  'v_ifcs_command_off', 'v_ifcs_command_on', 'v_ifcs_command_toggle',
  'v_ifcs_core_off', 'v_ifcs_core_on', 'v_ifcs_core_toggle',
  'v_ifcs_gravity_compensation_off', 'v_ifcs_gravity_compensation_on',
  'v_ifcs_gravity_compensation_toggle', 'v_ifcs_proximity_assist_off',
  'v_ifcs_proximity_assist_on', 'v_ifcs_proximity_assist_toggle',
  'v_ifcs_reset_gmeter_max', 'v_ifcs_speed_limiter_off',
  'v_ifcs_speed_limiter_on', 'v_ifcs_speed_limiter_toggle',
  'v_ifcs_speed_limiter_down', 'v_ifcs_speed_limiter_up',
  'v_ifcs_stability_off', 'v_ifcs_stability_on', 'v_ifcs_stability_toggle',
  'v_ifcs_toggle_esp', 'v_ifcs_vector_decoupling_off',
  'v_ifcs_vector_decoupling_on', 'v_ifcs_vector_decoupling_toggle',
  'v_ifcs_wind_compensation_off', 'v_ifcs_wind_compensation_on',
  'v_ifcs_wind_compensation_toggle', 'v_ifcs_throttle_swap_mode',
  'v_ifcs_throttle_set_sticky', 'v_ifcs_throttle_set_normal',
  'v_master_mode_cycle', 'v_master_mode_set_nav', 'v_master_mode_set_scm',
  'v_transform_cycle', 'v_transform_deploy', 'v_transform_retract',
  'v_vtol_off', 'v_vtol_on', 'v_vtol_toggle', 'v_power_set_off',
  'v_power_set_on', 'v_power_set_shields_off', 'v_power_set_shields_on',
  'v_power_set_thrusters_off', 'v_power_set_thrusters_on',
  'v_power_set_weapons_off', 'v_power_set_weapons_on', 'v_power_toggle',
  'v_power_toggle_shields', 'v_power_toggle_thrusters',
  'v_power_toggle_weapons', 'v_toggle_qdrive_engagement', 'v_invoke_ping',
  'v_salvage_toggle_gimbal_mode', 'v_salvage_reset_gimbal',
  'v_salvage_increase_beam_spacing', 'v_salvage_decrease_beam_spacing',
  'v_salvage_toggle_beam_spacing_axis', 'v_salvage_focus_all_heads',
  'v_salvage_focus_left', 'v_salvage_focus_right',
  'v_salvage_focus_fracture', 'v_salvage_focus_disintegrate',
  'v_salvage_cycle_modifiers_focused', 'v_salvage_cycle_modifiers_left',
  'v_salvage_cycle_modifiers_right', 'v_salvage_cycle_modifiers_structural',
  'tractor_beam_vehicle_increase_distance',
  'tractor_beam_vehicle_decrease_distance', 'v_scanning_trigger_scan',
  'v_inc_scan_focus_level', 'v_dec_scan_focus_level', 'v_target_hail',
  'v_weapon_gimbals_state_set_locked', 'v_weapon_gimbals_state_set_unlocked',
  'v_weapon_gimbals_state_toggle',
  'v_weapon_pip_combination_type_set_combined_weapon_group',
  'v_weapon_pip_combination_type_set_single',
  'v_weapon_pip_combination_type_toggle', 'v_weapon_pip_fade_off',
  'v_weapon_pip_fade_on', 'v_weapon_pip_fade_toggle',
  'v_weapon_pip_prec_line_off', 'v_weapon_pip_prec_line_on',
  'v_weapon_pip_prec_line_toggle', 'v_weapon_pip_set_lag',
  'v_weapon_pip_set_lead', 'v_weapon_pip_toggle_lead_lag',
  'v_weapon_staggered_fire_off', 'v_weapon_staggered_fire_on',
  'v_weapon_staggered_fire_toggle', 'v_weapon_ui_scale_off',
  'v_weapon_ui_scale_on', 'v_weapon_ui_scale_toggle'
]::TEXT[], "updatedAt" = CURRENT_TIMESTAMP
WHERE 'request' = ANY ("operations")
  AND ("actionNames" IS NULL OR cardinality("actionNames") = 0);

-- A grant for actions names at least one action, and a live grant or a
-- history grant names none. The use case createShareGrant removes the
-- duplicates.
ALTER TABLE "ShareGrant" DROP CONSTRAINT IF EXISTS "ShareGrant_action_names_check";
ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_action_names_check" CHECK (
  "actionNames" IS NOT NULL
  AND ('request' = ANY ("operations")) = (cardinality("actionNames") > 0)
);
