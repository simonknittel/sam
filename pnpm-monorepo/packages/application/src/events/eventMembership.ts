import {
  AccessGrantGranteeKind,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  EVENT_ACCESS,
  EventMembershipRuleKind,
  EventMembershipSet,
  collectPositionScopeIdsForCitizen,
  comparePermissionSets,
  getEventGroupMemberships,
  getEventMembershipRules,
  isInEventMembershipSet,
  type EventGroupMemberships,
  type EventMembershipOptions,
  type EventMembershipRule,
  type EventMembershipSource,
  type EventMembershipViewer,
  type PermissionSet,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  getAccessGrantLevelsFrom,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import { buildViewerAccessGrantWhere } from "../access/accessGrantWhere.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";

/**
 * The named sets of the members of an event (owner, managers, participants,
 * viewers, see `EventMembershipSet`) for the application: the check of one
 * event and the database filter of the lists, both from the rules of
 * `getEventMembershipRules()`. All parts of SAM use this module: the events,
 * the lineup, the briefings, the mentions, the notification recipients and
 * the Remote Control Program.
 */

export const EVENT_MEMBERSHIP_SELECT = {
  ownerId: true,
  deletedAt: true,
  accessGrants: { select: ACCESS_GRANT_SELECT },
} as const satisfies Prisma.EventSelect;

export type EventMembershipRow = Prisma.EventGetPayload<{
  select: typeof EVENT_MEMBERSHIP_SELECT;
}>;

/** `event;manage` counts as a manager everywhere */
export const WITH_EVENT_MANAGE_PERMISSION: EventMembershipOptions = {
  includeEventManagePermission: true,
};

/** Only for the event membership of the Remote Control Program */
export const WITHOUT_EVENT_MANAGE_PERMISSION: EventMembershipOptions = {
  includeEventManagePermission: false,
};

export const toEventMembershipSource = (
  event: EventMembershipRow,
): EventMembershipSource => ({
  ownerId: event.ownerId,
  deletedAt: event.deletedAt,
  grants: toAccessGrants(event.accessGrants),
});

/**
 * Who a citizen is for the sets: the facts that do not depend on the event.
 * The participation is a fact of one event (see `EventParticipationFacts`).
 */
export interface EventMemberIdentity {
  /** NULL for a session without a citizen */
  readonly citizenId: string | null;
  /** A Discord RSVP without a citizen matches the Discord id */
  readonly discordUserId: string | null;
  /** The effective roles, after the inheritance and the level gate */
  readonly roleIds: ReadonlySet<string>;
  readonly hasEventManage: boolean;
}

export const toEventMemberIdentity = (
  actor: Pick<Actor, "citizen" | "discordUserId" | "roleIds" | "authorize">,
): EventMemberIdentity => ({
  citizenId: actor.citizen?.id ?? null,
  discordUserId: actor.discordUserId,
  roleIds: actor.roleIds,
  hasEventManage: actor.authorize("event", "manage"),
});

/**
 * A citizen who is not the actor, from the effective permissions (see
 * `loadEffectivePermissionsOfCitizens()`). Without the Discord id: the
 * participations of such a citizen are not needed.
 */
export const toEventMemberIdentityOfCitizen = (
  citizenId: string,
  {
    roleIds,
    permissionSets,
  }: {
    readonly roleIds: ReadonlySet<string>;
    readonly permissionSets: readonly PermissionSet[];
  },
): EventMemberIdentity => ({
  citizenId,
  discordUserId: null,
  roleIds,
  hasEventManage: comparePermissionSets(EVENT_MANAGE_PERMISSION_SET, [
    ...permissionSets,
  ]),
});

const EVENT_MANAGE_PERMISSION_SET = {
  resource: "event",
  operation: "manage",
} as const satisfies PermissionSet;

/** The participation of a citizen in one event */
export interface EventParticipationFacts {
  readonly isActiveParticipant: boolean;
  /**
   * The positions of the event that the citizen is assigned to, plus their
   * ancestors (see `collectPositionScopeIdsForCitizen()`)
   */
  readonly positionScopeIds: ReadonlySet<string>;
}

/** For the sets without the participants */
export const NO_EVENT_PARTICIPATION: EventParticipationFacts = {
  isActiveParticipant: false,
  positionScopeIds: new Set(),
};

export const toEventMembershipViewer = (
  identity: EventMemberIdentity,
  participation: EventParticipationFacts = NO_EVENT_PARTICIPATION,
): EventMembershipViewer => ({
  citizenId: identity.citizenId,
  roleIds: identity.roleIds,
  hasEventManage: identity.hasEventManage,
  isActiveParticipant: participation.isActiveParticipant,
  positionScopeIds: participation.positionScopeIds,
});

/**
 * Whether the citizen is in the set of the event. The set "participants"
 * needs the participation (see `loadEventParticipation()`), the other sets
 * do not.
 */
export const isInEventSet = (
  set: EventMembershipSet,
  event: EventMembershipRow,
  identity: EventMemberIdentity,
  {
    options = WITH_EVENT_MANAGE_PERMISSION,
    participation = NO_EVENT_PARTICIPATION,
  }: {
    readonly options?: EventMembershipOptions;
    readonly participation?: EventParticipationFacts;
  } = {},
): boolean =>
  isInEventMembershipSet(
    set,
    toEventMembershipSource(event),
    toEventMembershipViewer(identity, participation),
    options,
  );

export const isEventOwner = (
  actor: Pick<Actor, "citizen">,
  event: Pick<EventMembershipRow, "ownerId" | "deletedAt">,
): boolean =>
  event.deletedAt === null &&
  actor.citizen !== null &&
  event.ownerId === actor.citizen.id;

/** The owner, the Manage grants and `event;manage` */
export const isEventManager = (
  actor: Actor,
  event: EventMembershipRow,
): boolean =>
  isInEventSet(
    EventMembershipSet.Managers,
    event,
    toEventMemberIdentity(actor),
  );

/**
 * Whether the actor may see the event. The callers check `event;read` and
 * treat a `false` as "does not exist", thus restricted events stay fully
 * invisible.
 */
export const isEventViewer = (
  actor: Actor,
  event: EventMembershipRow,
): boolean =>
  isInEventSet(EventMembershipSet.Viewers, event, toEventMemberIdentity(actor));

/**
 * The memberships in the event groups of the briefing pages of the event.
 * `event;manage` counts as a manager.
 */
export const toEventGroupMemberships = (
  event: EventMembershipRow,
  identity: EventMemberIdentity,
  participation: EventParticipationFacts,
): EventGroupMemberships =>
  getEventGroupMemberships(
    toEventMembershipSource(event),
    toEventMembershipViewer(identity, participation),
  );

/**
 * The active participations of the citizen in events: an app sign-up by the
 * citizen, a Discord RSVP by the citizen or, before the Discord sync found the
 * citizen, by the Discord id. Null for nobody.
 */
export const buildOwnActiveParticipationWhere = (
  identity: Pick<EventMemberIdentity, "citizenId" | "discordUserId">,
): Prisma.EventParticipantWhereInput | null => {
  const conditions: Prisma.EventParticipantWhereInput[] = [];
  if (identity.citizenId !== null)
    conditions.push({ citizenId: identity.citizenId });
  if (identity.discordUserId !== null)
    conditions.push({ citizenId: null, discordUserId: identity.discordUserId });

  return conditions.length > 0 ? { cancelledAt: null, OR: conditions } : null;
};

/** The participation of the citizen in one event, for the set "participants" */
export const loadEventParticipation = async (
  context: Pick<ApplicationContext, "prisma">,
  eventId: string,
  identity: Pick<EventMemberIdentity, "citizenId" | "discordUserId">,
): Promise<EventParticipationFacts> => {
  const participationWhere = buildOwnActiveParticipationWhere(identity);
  if (participationWhere === null) return NO_EVENT_PARTICIPATION;

  const [participation, positions] = await Promise.all([
    context.prisma.eventParticipant.findFirst({
      where: { eventId, ...participationWhere },
      select: { id: true },
    }),
    identity.citizenId === null
      ? []
      : context.prisma.eventPosition.findMany({
          where: { eventId },
          select: { id: true, parentPositionId: true, citizenId: true },
        }),
  ]);

  return {
    isActiveParticipant: participation !== null,
    positionScopeIds: collectPositionScopeIdsForCitizen(
      positions,
      identity.citizenId,
    ),
  };
};

/**
 * The database filter of one rule. Null: the rule matches no event. An empty
 * object: the rule matches every event.
 */
const buildEventMembershipRuleWhere = (
  rule: EventMembershipRule,
  identity: EventMemberIdentity,
): Prisma.EventWhereInput | null => {
  switch (rule.kind) {
    case EventMembershipRuleKind.Owner:
      return identity.citizenId === null
        ? null
        : { ownerId: identity.citizenId };

    case EventMembershipRuleKind.EventManagePermission:
      return identity.hasEventManage ? {} : null;

    case EventMembershipRuleKind.Grant:
      return {
        accessGrants: {
          some: buildViewerAccessGrantWhere(
            EVENT_ACCESS,
            identity,
            rule.minimumLevel,
          ),
        },
      };

    case EventMembershipRuleKind.ActiveParticipation: {
      const participationWhere = buildOwnActiveParticipationWhere(identity);
      return participationWhere === null
        ? null
        : { participants: { some: participationWhere } };
    }

    default:
      throw new Error(
        `Unknown event membership rule: ${JSON.stringify(rule satisfies never)}`,
      );
  }
};

/**
 * The events where the citizen is in one of the sets: the database filter of
 * `isInEventSet()`, from the same rules. Each list of events must AND it in
 * (with `AND`, so that an own `OR` of the caller cannot overwrite it). A
 * deleted event has no members.
 */
export const buildEventMembershipWhere = (
  sets: readonly EventMembershipSet[],
  identity: EventMemberIdentity,
  options: EventMembershipOptions = WITH_EVENT_MANAGE_PERMISSION,
): Prisma.EventWhereInput => {
  const conditions = sets
    .flatMap((set) => getEventMembershipRules(set, options))
    .map((rule) => buildEventMembershipRuleWhere(rule, identity))
    .filter((condition) => condition !== null);

  if (conditions.some((condition) => Object.keys(condition).length === 0))
    return { deletedAt: null };

  /** Prisma reads an empty OR as "matches nothing", which is correct here */
  return { deletedAt: null, OR: conditions };
};

/** The events that the actor may see. The callers check `event;read`. */
export const buildVisibleEventsWhere = (actor: Actor): Prisma.EventWhereInput =>
  buildEventMembershipWhere(
    [EventMembershipSet.Viewers],
    toEventMemberIdentity(actor),
  );

/** The events that the actor manages, also through `event;manage` */
export const buildManagedEventsWhere = (actor: Actor): Prisma.EventWhereInput =>
  buildEventMembershipWhere(
    [EventMembershipSet.Managers],
    toEventMemberIdentity(actor),
  );

/** The roles that hold the permission directly or by an inherited role */
const buildRoleHolderWhere = (
  roleWhere: Prisma.RoleWhereInput,
): Prisma.CitizenWhereInput => ({
  roleAssignments: {
    some: {
      role: { OR: [roleWhere, { inherits: { some: roleWhere } }] },
    },
  },
});

const EVENT_MANAGE_ROLE_WHERE: Prisma.RoleWhereInput = {
  permissionStrings: { some: { permissionString: "event;manage" } },
};

/**
 * The citizen filter of one rule. Null: the rule names no citizen. An empty
 * object: the rule names every citizen.
 */
const buildEventMembershipRuleCandidateWhere = (
  rule: EventMembershipRule,
  event: EventMembershipRow,
): Prisma.CitizenWhereInput | null => {
  switch (rule.kind) {
    case EventMembershipRuleKind.Owner:
      return event.ownerId === null ? null : { id: event.ownerId };

    case EventMembershipRuleKind.EventManagePermission:
      return buildRoleHolderWhere(EVENT_MANAGE_ROLE_WHERE);

    case EventMembershipRuleKind.Grant: {
      const levels = new Set(
        getAccessGrantLevelsFrom(rule.minimumLevel, EVENT_ACCESS.allowedLevels),
      );
      const grants = event.accessGrants.filter(({ level }) =>
        levels.has(level),
      );
      if (
        EVENT_ACCESS.allowedGranteeKinds.includes(AccessGranteeKind.Everyone) &&
        grants.some(
          ({ granteeKind }) => granteeKind === AccessGrantGranteeKind.everyone,
        )
      )
        return {};

      const citizenIds = grants.flatMap(({ granteeKind, granteeCitizenId }) =>
        granteeKind === AccessGrantGranteeKind.citizen && granteeCitizenId
          ? [granteeCitizenId]
          : [],
      );
      const roleIds = grants.flatMap(({ granteeKind, granteeRoleId }) =>
        granteeKind === AccessGrantGranteeKind.role && granteeRoleId
          ? [granteeRoleId]
          : [],
      );

      return {
        OR: [
          { id: { in: citizenIds } },
          buildRoleHolderWhere({ id: { in: roleIds } }),
        ],
      };
    }

    case EventMembershipRuleKind.ActiveParticipation:
      throw new Error(
        "The participants need the participations of the event, not a citizen filter",
      );

    default:
      throw new Error(
        `Unknown event membership rule: ${JSON.stringify(rule satisfies never)}`,
      );
  }
};

/**
 * The citizens who can be in the set of the event: the reverse of
 * `buildEventMembershipWhere()`. A superset: a Prisma where cannot compare the
 * level of a role assignment with the maximum level of the role, and the
 * roles expand one level through the inheritance like
 * `resolveEffectiveRoles()`. Decide in memory with `isInEventSet()`. Not for
 * the participants, which come from the participations.
 */
export const buildEventMemberCandidatesWhere = (
  set:
    | EventMembershipSet.Owner
    | EventMembershipSet.Managers
    | EventMembershipSet.Viewers,
  event: EventMembershipRow,
  options: EventMembershipOptions = WITH_EVENT_MANAGE_PERMISSION,
): Prisma.CitizenWhereInput => {
  /** A where that matches nothing */
  if (event.deletedAt !== null) return { id: { in: [] } };

  const conditions = getEventMembershipRules(set, options)
    .map((rule) => buildEventMembershipRuleCandidateWhere(rule, event))
    .filter((condition) => condition !== null);

  if (conditions.some((condition) => Object.keys(condition).length === 0))
    return {};

  return { OR: conditions };
};
