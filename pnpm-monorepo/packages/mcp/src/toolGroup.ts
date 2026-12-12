import { APP_NAMES, AppId } from "@sam-monorepo/domain";

/**
 * The order of the members is the order of the groups in `tools/list` and in
 * the app KI-Agenten
 */
export enum ToolGroup {
  Users = "users",
  Notifications = "notifications",
  Spynet = "spynet",
  Roles = "roles",
  PenaltyPoints = "penalty_points",
  Fleet = "fleet",
  Wiki = "wiki",
  Events = "events",
  Lineup = "lineup",
  Tasks = "tasks",
  ManualNotifications = "manual_notifications",
  Changelog = "changelog",
  SystemLog = "system_log",
  Statistics = "statistics",
  GamePatches = "game_patches",
}

/** A group that is all of an app has the name of the app */
export const TOOL_GROUP_TITLES: Readonly<Record<ToolGroup, string>> = {
  [ToolGroup.Users]: "Users",
  [ToolGroup.Notifications]: "Notifications",
  [ToolGroup.Spynet]: APP_NAMES[AppId.Spynet],
  [ToolGroup.Roles]: "Roles",
  [ToolGroup.PenaltyPoints]: APP_NAMES[AppId.PenaltyPoints],
  [ToolGroup.Fleet]: APP_NAMES[AppId.Fleet],
  [ToolGroup.Wiki]: APP_NAMES[AppId.Wiki],
  [ToolGroup.Events]: APP_NAMES[AppId.Events],
  [ToolGroup.Lineup]: "Lineup",
  [ToolGroup.Tasks]: APP_NAMES[AppId.Tasks],
  [ToolGroup.ManualNotifications]: APP_NAMES[AppId.ManualNotifications],
  [ToolGroup.Changelog]: APP_NAMES[AppId.Changelog],
  [ToolGroup.SystemLog]: APP_NAMES[AppId.SystemLog],
  [ToolGroup.Statistics]: APP_NAMES[AppId.Statistics],
  [ToolGroup.GamePatches]: "Game patches",
};

export const TOOL_GROUP_ORDER: readonly ToolGroup[] = Object.values(ToolGroup);
