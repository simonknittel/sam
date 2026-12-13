import { EVENT_ACCESS } from "../access/accessItemKind.js";
import { AccessLevel, includesAccessLevel } from "../access/accessLevel.js";
import {
  NO_EVENT_GROUP_MEMBERSHIPS,
  getGrantedAccessLevel,
  type AccessItem,
  type EventGroupMemberships,
} from "../access/resolveAccess.js";

/**
 * The named sets of the members of an event: one definition for all parts of
 * SAM (events, lineup, briefings, mentions, notification recipients and the
 * Remote Control Program). Each set is a list of rules (see
 * `getEventMembershipRules()`): the check of one event below and the
 * database filter of the lists interpret the same rules. A deleted event has
 * no members.
 *
 * The event membership of the Remote Control Program (the grantee kind
 * "event_participants" of its grants) is the union of the managers without
 * `event;manage` and the participants.
 */
export enum EventMembershipSet {
  Owner = "owner",
  /**
   * The owner, the citizens and the roles of the Manage grants and, as an
   * option, the holders of `event;manage`
   */
  Managers = "managers",
  /** The active participants: a Discord RSVP or a sign-up in the app */
  Participants = "participants",
  /**
   * Everyone who may see the event: the managers and the grantees of the
   * View grants. An "everyone" grant makes the event visible to every holder
   * of `event;read` (the callers check that permission).
   */
  Viewers = "viewers",
}

export enum EventMembershipRuleKind {
  /** The viewer is the owner of the event */
  Owner = "owner",
  /** The viewer holds `event;manage` */
  EventManagePermission = "event_manage_permission",
  /** A grant of the event with this level or a higher one names the viewer */
  Grant = "grant",
  /** The viewer has an active participation in the event */
  ActiveParticipation = "active_participation",
}

export type EventMembershipRule =
  | { readonly kind: EventMembershipRuleKind.Owner }
  | { readonly kind: EventMembershipRuleKind.EventManagePermission }
  | {
      readonly kind: EventMembershipRuleKind.Grant;
      readonly minimumLevel: AccessLevel;
    }
  | { readonly kind: EventMembershipRuleKind.ActiveParticipation };

export interface EventMembershipOptions {
  /**
   * `event;manage` counts as a manager everywhere (visibility, lineup,
   * briefing, open decisions, notifications to the citizens with a direct
   * relation to the event), except for the event membership of the Remote
   * Control Program, the notifications of the organizers and the broadcasts
   * to all viewers of an event
   */
  readonly includeEventManagePermission: boolean;
}

/** The owner, the grants and the deletion of the event */
export type EventMembershipSource = AccessItem;

/** The facts of the viewer for one event, resolved by the caller */
export interface EventMembershipViewer {
  /** NULL for a session without a citizen */
  readonly citizenId: string | null;
  /** The effective roles, after the inheritance and the level gate */
  readonly roleIds: ReadonlySet<string>;
  readonly hasEventManage: boolean;
  /**
   * An active participation in this event, found by the citizen or by the
   * Discord id (a Discord RSVP without a citizen)
   */
  readonly isActiveParticipant: boolean;
  /**
   * The positions of this event that the viewer is assigned to, plus their
   * ancestors (see `collectPositionScopeIdsForCitizen()`)
   */
  readonly positionScopeIds: ReadonlySet<string>;
}

/**
 * The rules of a set: a viewer is a member when one rule matches and the
 * event is not deleted
 */
export const getEventMembershipRules = (
  set: EventMembershipSet,
  { includeEventManagePermission }: EventMembershipOptions,
): readonly EventMembershipRule[] => {
  const eventManagePermissionRules: EventMembershipRule[] =
    includeEventManagePermission
      ? [{ kind: EventMembershipRuleKind.EventManagePermission }]
      : [];

  switch (set) {
    case EventMembershipSet.Owner:
      return [{ kind: EventMembershipRuleKind.Owner }];

    case EventMembershipSet.Managers:
      return [
        { kind: EventMembershipRuleKind.Owner },
        {
          kind: EventMembershipRuleKind.Grant,
          minimumLevel: AccessLevel.Manage,
        },
        ...eventManagePermissionRules,
      ];

    case EventMembershipSet.Participants:
      return [{ kind: EventMembershipRuleKind.ActiveParticipation }];

    case EventMembershipSet.Viewers:
      return [
        { kind: EventMembershipRuleKind.Owner },
        {
          kind: EventMembershipRuleKind.Grant,
          minimumLevel: AccessLevel.View,
        },
        ...eventManagePermissionRules,
      ];

    default:
      throw new Error(`Unknown event membership set: ${set satisfies never}`);
  }
};

const isEventMembershipRuleMatched = (
  rule: EventMembershipRule,
  event: EventMembershipSource,
  viewer: EventMembershipViewer,
) => {
  switch (rule.kind) {
    case EventMembershipRuleKind.Owner:
      return viewer.citizenId !== null && event.ownerId === viewer.citizenId;

    case EventMembershipRuleKind.EventManagePermission:
      return viewer.hasEventManage;

    /**
     * The grantees of an event are citizens, roles and everyone (see
     * `EVENT_ACCESS`), thus the grants need no event groups
     */
    case EventMembershipRuleKind.Grant:
      return includesAccessLevel(
        getGrantedAccessLevel(
          EVENT_ACCESS,
          event.grants,
          viewer,
          NO_EVENT_GROUP_MEMBERSHIPS,
        ),
        rule.minimumLevel,
      );

    case EventMembershipRuleKind.ActiveParticipation:
      return viewer.isActiveParticipant;

    default:
      throw new Error(
        `Unknown event membership rule: ${JSON.stringify(rule satisfies never)}`,
      );
  }
};

export const isInEventMembershipSet = (
  set: EventMembershipSet,
  event: EventMembershipSource,
  viewer: EventMembershipViewer,
  options: EventMembershipOptions,
) =>
  event.deletedAt === null &&
  getEventMembershipRules(set, options).some((rule) =>
    isEventMembershipRuleMatched(rule, event, viewer),
  );

/**
 * The memberships of the viewer in the event groups of the event, for the
 * grants of its briefing pages. `event;manage` counts as a manager here. The
 * participation setting of the event is a rule of the briefings (see
 * `createBriefingPageAccessResolver()`).
 */
export const getEventGroupMemberships = (
  event: EventMembershipSource,
  viewer: EventMembershipViewer,
): EventGroupMemberships => {
  if (event.deletedAt !== null) return NO_EVENT_GROUP_MEMBERSHIPS;

  const options: EventMembershipOptions = {
    includeEventManagePermission: true,
  };

  return {
    isEventViewer: isInEventMembershipSet(
      EventMembershipSet.Viewers,
      event,
      viewer,
      options,
    ),
    isEventParticipant: isInEventMembershipSet(
      EventMembershipSet.Participants,
      event,
      viewer,
      options,
    ),
    isEventManager: isInEventMembershipSet(
      EventMembershipSet.Managers,
      event,
      viewer,
      options,
    ),
    positionScopeIds: viewer.positionScopeIds,
  };
};

interface FlatPositionAssignment {
  readonly id: string;
  readonly parentPositionId: string | null;
  readonly citizenId: string | null;
}

/**
 * The positions the citizen is assigned to plus all of their ancestors. A
 * grant to position P names the assignments anywhere in the subtree of P,
 * which is the same as P being an ancestor-or-self of an assigned position.
 * The visited set keeps a corrupted lineup from looping forever.
 */
export const collectPositionScopeIdsForCitizen = (
  positions: readonly FlatPositionAssignment[],
  citizenId: string | null,
): Set<string> => {
  const scopeIds = new Set<string>();
  if (!citizenId) return scopeIds;

  const parentIdsById = new Map(
    positions.map((position) => [position.id, position.parentPositionId]),
  );

  for (const position of positions) {
    if (position.citizenId !== citizenId) continue;

    let currentId: string | null = position.id;
    while (currentId && !scopeIds.has(currentId)) {
      scopeIds.add(currentId);
      currentId = parentIdsById.get(currentId) ?? null;
    }
  }

  return scopeIds;
};
