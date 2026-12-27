import type { PermissionSet } from "../permissions/PermissionSet.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";

/** The values are the values of the database */
export enum AccessItemKind {
  EventTemplate = "event_template",
  /** A page of the global wiki (namespace WIKI) */
  WikiPage = "wiki_page",
  /**
   * A page of the briefing of an event or of an event template (namespace
   * EVENT). It shares the storage of the wiki pages, but has its own rules:
   * the override permission, the managers of the event in place of an owner
   * and the event groups as grantees.
   */
  BriefingPage = "briefing_page",
  Event = "event",
  Task = "task",
  /** A career flow */
  Flow = "flow",
  GameMfdDashboard = "game_mfd_dashboard",
  ExternalApp = "external_app",
}

export enum DeletedItemAccess {
  /** The deletion does not change the access, for example for a trash */
  Unchanged = "unchanged",
  /**
   * The grants give nothing. The owner and the holders of the override
   * permission keep their access, for example for the restore.
   */
  OwnerAndOverride = "owner_and_override",
  /** Nobody has access, also not the owner and the override holders */
  Nobody = "nobody",
}

/** How many grants one grantee may have on one item */
export enum AccessGrantsPerGrantee {
  /**
   * One grant with the highest level: a higher level includes the lower ones
   */
  One = "one",
  /**
   * One grant for each level. Each level is a field of its own (for example
   * the visibility and the managers of an event): a change of one level
   * never changes the grants of the other levels. Thus a role can have a
   * View grant and a Manage grant, and the removal of a manager removes only
   * its Manage grant. The highest level of the grants of a grantee gives the
   * access.
   */
  OnePerLevel = "one_per_level",
}

export type AccessPermission = Readonly<
  Pick<PermissionSet, "resource" | "operation">
>;

export interface AccessItemKindConfiguration {
  readonly kind: AccessItemKind;
  /**
   * Gives Manage on every item of the kind, the change of the access and the
   * transfer of the owner. Null: no permission gives access to the items,
   * also not the admin mode.
   */
  readonly overridePermission: AccessPermission | null;
  /**
   * The owner and the managers also need this permission to change the
   * access. Null: Manage is enough.
   */
  readonly sharePermission: AccessPermission | null;
  /**
   * The engine ignores a grant of another level. A kind with an owner allows
   * `AccessLevel.Owner` (see `hasAccessOwner()`).
   */
  readonly allowedLevels: readonly AccessLevel[];
  /** The engine ignores a grant of another grantee kind */
  readonly allowedGranteeKinds: readonly AccessGranteeKind[];
  readonly grantsPerGrantee: AccessGrantsPerGrantee;
  /**
   * The most role grants of one item. With `OnePerLevel` the limit is for
   * each level.
   */
  readonly maximumRoleGrants: number;
  /**
   * The most citizen grants of one item. With `OnePerLevel` the limit is for
   * each level.
   */
  readonly maximumCitizenGrants: number;
  readonly deletedItemAccess: DeletedItemAccess;
}

/** Whether the items of the kind have an owner */
export const hasAccessOwner = (configuration: AccessItemKindConfiguration) =>
  configuration.allowedLevels.includes(AccessLevel.Owner);

/** The limit of the role grants of each item kind */
export const DEFAULT_MAXIMUM_ROLE_GRANTS = 50;

/** The limit of the citizen grants of each item kind */
export const DEFAULT_MAXIMUM_CITIZEN_GRANTS = 100;

/**
 * The limit of the role grants of a career flow. More than the default: a
 * flow can have more than 50 role grants, and it must stay savable.
 */
const MAXIMUM_FLOW_ROLE_GRANTS = 250;

/**
 * The grants share a template for viewing and using, for editing, or for
 * managing. The change of the access also needs `eventTemplateShare;manage`.
 * A deleted template is only for its owner and the `event;manage` holders,
 * thus a grant cannot keep it alive in other lists or in the create-event
 * picker.
 */
export const EVENT_TEMPLATE_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.EventTemplate,
  overridePermission: { resource: "event", operation: "manage" },
  sharePermission: { resource: "eventTemplateShare", operation: "manage" },
  allowedLevels: [
    AccessLevel.View,
    AccessLevel.Edit,
    AccessLevel.Manage,
    AccessLevel.Owner,
  ],
  allowedGranteeKinds: [
    AccessGranteeKind.Citizen,
    AccessGranteeKind.Role,
    AccessGranteeKind.Everyone,
  ],
  grantsPerGrantee: AccessGrantsPerGrantee.One,
  maximumRoleGrants: DEFAULT_MAXIMUM_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.OwnerAndOverride,
};

/**
 * The page tree adds its own rules (see `createWikiPageAccessResolver()`).
 * The trash needs the permissions of deleted pages.
 */
export const WIKI_PAGE_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.WikiPage,
  overridePermission: { resource: "wiki", operation: "manage" },
  sharePermission: null,
  allowedLevels: [
    AccessLevel.View,
    AccessLevel.Edit,
    AccessLevel.Manage,
    AccessLevel.Owner,
  ],
  allowedGranteeKinds: [
    AccessGranteeKind.Citizen,
    AccessGranteeKind.Role,
    AccessGranteeKind.Everyone,
  ],
  grantsPerGrantee: AccessGrantsPerGrantee.One,
  maximumRoleGrants: DEFAULT_MAXIMUM_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.Unchanged,
};

/**
 * The managers of the event manage all pages of its briefing; the pages have
 * no own owner and no own managers. A page names one audience for viewing
 * and one for editing (see `createBriefingPageAccessResolver()`), thus only
 * the event groups are grantees: the rule "the edit audience stays inside
 * the view audience" compares these groups. "Everyone" is not a grantee,
 * because the event viewers are everyone who reaches the briefing.
 */
export const BRIEFING_PAGE_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.BriefingPage,
  overridePermission: { resource: "event", operation: "manage" },
  sharePermission: null,
  allowedLevels: [AccessLevel.View, AccessLevel.Edit],
  allowedGranteeKinds: [
    AccessGranteeKind.EventViewers,
    AccessGranteeKind.EventParticipants,
    AccessGranteeKind.Position,
  ],
  grantsPerGrantee: AccessGrantsPerGrantee.One,
  maximumRoleGrants: DEFAULT_MAXIMUM_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.Unchanged,
};

/**
 * View grants decide who sees the event (an "everyone" grant makes it
 * public), Manage grants name its managers (see
 * `AccessGrantsPerGrantee.OnePerLevel`). The event groups are not grantees
 * of the event itself: the grants of the event define the viewers and the
 * managers, and the event lists would need the lineup tree in their database
 * filters. A deleted event is invisible to everyone, because there is no
 * trash for events.
 */
export const EVENT_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.Event,
  overridePermission: { resource: "event", operation: "manage" },
  sharePermission: null,
  allowedLevels: [AccessLevel.View, AccessLevel.Manage, AccessLevel.Owner],
  allowedGranteeKinds: [
    AccessGranteeKind.Citizen,
    AccessGranteeKind.Role,
    AccessGranteeKind.Everyone,
  ],
  grantsPerGrantee: AccessGrantsPerGrantee.OnePerLevel,
  maximumRoleGrants: DEFAULT_MAXIMUM_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.Nobody,
};

/**
 * A task only has an owner and managers; the managers do everything that the
 * owner does, except the transfer. The task audience (public, personal or
 * group, the required roles) stays a rule of the tasks: it decides who else
 * may see and accept a task. A change of the SILC reward still needs its own
 * permission.
 */
export const TASK_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.Task,
  overridePermission: { resource: "task", operation: "manage" },
  sharePermission: null,
  allowedLevels: [AccessLevel.Manage, AccessLevel.Owner],
  allowedGranteeKinds: [AccessGranteeKind.Citizen, AccessGranteeKind.Role],
  grantsPerGrantee: AccessGrantsPerGrantee.One,
  maximumRoleGrants: DEFAULT_MAXIMUM_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.Nobody,
};

/**
 * Roles view or edit a career flow. `career;manage` gives Manage on all flows
 * and is the only way to change the access: the flows have no owner and no
 * managers. A deleted flow is invisible to everyone; the restore and the
 * deletion check `career;manage` itself.
 */
export const FLOW_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.Flow,
  overridePermission: { resource: "career", operation: "manage" },
  sharePermission: null,
  allowedLevels: [AccessLevel.View, AccessLevel.Edit],
  allowedGranteeKinds: [AccessGranteeKind.Role],
  grantsPerGrantee: AccessGrantsPerGrantee.One,
  maximumRoleGrants: MAXIMUM_FLOW_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.Nobody,
};

/**
 * The grants share the configuration of a dashboard for viewing and
 * duplicating, never the data of the game: each viewer sees the own data in
 * it, and in its group widgets the citizens who share their data with this
 * viewer. Only the owner changes a dashboard: no permission gives access to
 * the dashboards of others. Each user of the app shares the own dashboards
 * without a share permission. There is no trash.
 */
export const GAME_MFD_DASHBOARD_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.GameMfdDashboard,
  overridePermission: null,
  sharePermission: null,
  allowedLevels: [AccessLevel.View, AccessLevel.Owner],
  allowedGranteeKinds: [
    AccessGranteeKind.Citizen,
    AccessGranteeKind.Role,
    AccessGranteeKind.Everyone,
  ],
  grantsPerGrantee: AccessGrantsPerGrantee.One,
  maximumRoleGrants: DEFAULT_MAXIMUM_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.Nobody,
};

/**
 * The View grants of everyone and of roles name who can open an app. The Edit
 * grants of citizens name its team ("Verantwortliche"), which changes the
 * description and the image. `externalApp;manage` gives Manage on all apps
 * and is the only way to change the access: the apps have no owner. The save
 * refuses the other combinations of a level and a grantee (see
 * `loadExternalAppAccessTarget()`). There is no trash.
 */
export const EXTERNAL_APP_ACCESS: AccessItemKindConfiguration = {
  kind: AccessItemKind.ExternalApp,
  overridePermission: { resource: "externalApp", operation: "manage" },
  sharePermission: null,
  allowedLevels: [AccessLevel.View, AccessLevel.Edit],
  allowedGranteeKinds: [
    AccessGranteeKind.Citizen,
    AccessGranteeKind.Role,
    AccessGranteeKind.Everyone,
  ],
  grantsPerGrantee: AccessGrantsPerGrantee.One,
  maximumRoleGrants: DEFAULT_MAXIMUM_ROLE_GRANTS,
  maximumCitizenGrants: DEFAULT_MAXIMUM_CITIZEN_GRANTS,
  deletedItemAccess: DeletedItemAccess.Nobody,
};

export const getAccessItemKindConfiguration = (
  kind: AccessItemKind,
): AccessItemKindConfiguration => {
  switch (kind) {
    case AccessItemKind.EventTemplate:
      return EVENT_TEMPLATE_ACCESS;
    case AccessItemKind.WikiPage:
      return WIKI_PAGE_ACCESS;
    case AccessItemKind.BriefingPage:
      return BRIEFING_PAGE_ACCESS;
    case AccessItemKind.Event:
      return EVENT_ACCESS;
    case AccessItemKind.Task:
      return TASK_ACCESS;
    case AccessItemKind.Flow:
      return FLOW_ACCESS;
    case AccessItemKind.GameMfdDashboard:
      return GAME_MFD_DASHBOARD_ACCESS;
    case AccessItemKind.ExternalApp:
      return EXTERNAL_APP_ACCESS;
    default:
      throw new Error(`Unknown access item kind: ${kind satisfies never}`);
  }
};
