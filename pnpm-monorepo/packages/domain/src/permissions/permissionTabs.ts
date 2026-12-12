/** The tabs of the permission editor of the role page */
export enum PermissionTab {
  Citizen = "citizen",
  Documents = "documents",
  Events = "events",
  Fleet = "fleet",
  Organizations = "organizations",
  RemoteControlProgram = "remote_control_program",
  Silc = "silc",
  PenaltyPoints = "penalty_points",
  Tasks = "tasks",
  Wiki = "wiki",
  Other = "other",
}

export interface PermissionTabDefinition {
  readonly tab: PermissionTab;
  /** German */
  readonly title: string;
  /** German. The editor shows it above the permissions of the tab. */
  readonly hint?: string;
}

/** In the order of the editor */
export const PERMISSION_TABS: readonly PermissionTabDefinition[] = [
  { tab: PermissionTab.Citizen, title: "Citizen" },
  {
    tab: PermissionTab.Documents,
    title: "Dokumente",
    hint: "Diese Berechtigungen verhindern nicht, dass Benutzer die Dateien herunterladen und weitergeben.",
  },
  { tab: PermissionTab.Events, title: "Events" },
  { tab: PermissionTab.Fleet, title: "Flotte" },
  { tab: PermissionTab.Organizations, title: "Organisationen" },
  {
    tab: PermissionTab.RemoteControlProgram,
    title: "Remote Control Program",
  },
  { tab: PermissionTab.Silc, title: "SILC" },
  { tab: PermissionTab.PenaltyPoints, title: "Strafpunkte" },
  { tab: PermissionTab.Tasks, title: "Tasks" },
  { tab: PermissionTab.Wiki, title: "Wiki" },
  { tab: PermissionTab.Other, title: "Sonstiges" },
];

export enum PermissionGroupLayout {
  /** One row for each permission, with the label and the description */
  List = "list",
  /**
   * The permissions side by side, for example the operations on one
   * resource. The description shows in a tooltip.
   */
  Grid = "grid",
}

/** The groups of permissions in a tab of the permission editor */
export enum PermissionGroup {
  NoteSettings = "note_settings",
  Citizen = "citizen",
  Handle = "handle",
  CommunityMoniker = "community_moniker",
  CitizenId = "citizen_id",
  DiscordId = "discord_id",
  TeamspeakId = "teamspeak_id",
  LastSeen = "last_seen",
  Documents = "documents",
  Events = "events",
  Fleet = "fleet",
  Organization = "organization",
  OrganizationMembership = "organization_membership",
  RemoteControlProgram = "remote_control_program",
  Silc = "silc",
  PenaltyPoints = "penalty_points",
  TaskRead = "task_read",
  TaskCreate = "task_create",
  TaskManage = "task_manage",
  Wiki = "wiki",
  Other = "other",
  Spynet = "spynet",
}

export interface PermissionGroupDefinition {
  /** The tab of all permissions of the group */
  readonly tab: PermissionTab;
  /** German. A group without a title shows its permissions without a frame. */
  readonly title?: string;
  readonly layout: PermissionGroupLayout;
}

export const PERMISSION_GROUPS: Readonly<
  Record<PermissionGroup, PermissionGroupDefinition>
> = {
  [PermissionGroup.NoteSettings]: {
    tab: PermissionTab.Citizen,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Citizen]: {
    tab: PermissionTab.Citizen,
    title: "Citizen",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.Handle]: {
    tab: PermissionTab.Citizen,
    title: "Handles",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.CommunityMoniker]: {
    tab: PermissionTab.Citizen,
    title: "Community Monikers",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.CitizenId]: {
    tab: PermissionTab.Citizen,
    title: "Citizen IDs",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.DiscordId]: {
    tab: PermissionTab.Citizen,
    title: "Discord IDs",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.TeamspeakId]: {
    tab: PermissionTab.Citizen,
    title: "TeamSpeak IDs",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.LastSeen]: {
    tab: PermissionTab.Citizen,
    title: "Zuletzt gesehen",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.Documents]: {
    tab: PermissionTab.Documents,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Events]: {
    tab: PermissionTab.Events,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Fleet]: {
    tab: PermissionTab.Fleet,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Organization]: {
    tab: PermissionTab.Organizations,
    title: "Organisationen",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.OrganizationMembership]: {
    tab: PermissionTab.Organizations,
    title: "Mitglieder",
    layout: PermissionGroupLayout.Grid,
  },
  [PermissionGroup.RemoteControlProgram]: {
    tab: PermissionTab.RemoteControlProgram,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Silc]: {
    tab: PermissionTab.Silc,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.PenaltyPoints]: {
    tab: PermissionTab.PenaltyPoints,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.TaskRead]: {
    tab: PermissionTab.Tasks,
    title: "Task lesen",
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.TaskCreate]: {
    tab: PermissionTab.Tasks,
    title: "Task erstellen",
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.TaskManage]: {
    tab: PermissionTab.Tasks,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Wiki]: {
    tab: PermissionTab.Wiki,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Other]: {
    tab: PermissionTab.Other,
    layout: PermissionGroupLayout.List,
  },
  [PermissionGroup.Spynet]: {
    tab: PermissionTab.Other,
    title: "Spynet",
    layout: PermissionGroupLayout.Grid,
  },
};
