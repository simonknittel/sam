import { APP_NAMES, AppId } from "@sam-monorepo/domain";

/**
 * The order of the members is the order of the groups in `tools/list` and in
 * the app KI-Agenten
 */
export enum ToolGroup {
  Users = "users",
  Notifications = "notifications",
  Search = "search",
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
  GameMfd = "game_mfd",
  GamePatches = "game_patches",
  ExternalApps = "external_apps",
}

/**
 * In German, like the lists of the app. A group that is all of an app has the
 * name of the app, the other groups use the words of the pages of the app.
 */
export const TOOL_GROUP_TITLES: Readonly<Record<ToolGroup, string>> = {
  [ToolGroup.Users]: "Benutzer",
  [ToolGroup.Notifications]: "Meine Benachrichtigungen",
  [ToolGroup.Search]: "Suche",
  [ToolGroup.Spynet]: APP_NAMES[AppId.Spynet],
  [ToolGroup.Roles]: "Rollen",
  [ToolGroup.PenaltyPoints]: APP_NAMES[AppId.PenaltyPoints],
  [ToolGroup.Fleet]: APP_NAMES[AppId.Fleet],
  [ToolGroup.Wiki]: APP_NAMES[AppId.Wiki],
  [ToolGroup.Events]: APP_NAMES[AppId.Events],
  [ToolGroup.Lineup]: "Aufstellung",
  [ToolGroup.Tasks]: APP_NAMES[AppId.Tasks],
  [ToolGroup.ManualNotifications]: APP_NAMES[AppId.ManualNotifications],
  [ToolGroup.Changelog]: APP_NAMES[AppId.Changelog],
  [ToolGroup.SystemLog]: APP_NAMES[AppId.SystemLog],
  [ToolGroup.Statistics]: APP_NAMES[AppId.Statistics],
  [ToolGroup.GameMfd]: APP_NAMES[AppId.GameMfd],
  [ToolGroup.GamePatches]: "Patches",
  [ToolGroup.ExternalApps]: "Externe Apps",
};

export const TOOL_GROUP_ORDER: readonly ToolGroup[] = Object.values(ToolGroup);

const TOOL_GROUPS: ReadonlySet<string> = new Set(TOOL_GROUP_ORDER);

export const isToolGroup = (value: string) => TOOL_GROUPS.has(value);
