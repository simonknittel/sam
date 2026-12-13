import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind, type AccessGrantee } from "./accessGrantee.js";
import {
  DeletedItemAccess,
  hasAccessOwner,
  type AccessItemKindConfiguration,
} from "./accessItemKind.js";
import {
  AccessLevel,
  getHighestAccessLevel,
  includesAccessLevel,
} from "./accessLevel.js";

export interface AccessViewer {
  /**
   * NULL for a session without a citizen: it is never the owner and never a
   * citizen grantee
   */
  readonly citizenId: string | null;
  /** The effective roles, after the inheritance and the level gate */
  readonly roleIds: ReadonlySet<string>;
  /** Holds the override permission of the item kind */
  readonly hasOverridePermission: boolean;
  /** Holds the share permission of the item kind. Ignored without one. */
  readonly hasSharePermission: boolean;
}

/**
 * The memberships of the viewer in the event groups of one item: on an
 * event the groups of this event, on a briefing page the groups of the event
 * that contains the page. The caller resolves them (see
 * `getEventGroupMemberships()`), thus the engine stays pure.
 */
export interface EventGroupMemberships {
  readonly isEventViewer: boolean;
  readonly isEventParticipant: boolean;
  readonly isEventManager: boolean;
  /**
   * The positions of the viewer plus all of their ancestors (see
   * `collectPositionScopeIdsForCitizen()`): a position grant names the
   * citizens of the whole subtree of the position
   */
  readonly positionScopeIds: ReadonlySet<string>;
}

/** For the items that do not belong to an event */
export const NO_EVENT_GROUP_MEMBERSHIPS: EventGroupMemberships = {
  isEventViewer: false,
  isEventParticipant: false,
  isEventManager: false,
  positionScopeIds: new Set(),
};

export interface AccessItem {
  /**
   * The citizen of the owner grant (the grant of the level Owner). Null: no
   * owner.
   */
  readonly ownerId: string | null;
  /** The other grants */
  readonly grants: readonly AccessGrant[];
  readonly deletedAt: Date | null;
}

export interface AccessCapabilities {
  /**
   * The highest level of the viewer: Owner for the owner, Manage for the
   * holders of the override permission. Null: no access.
   */
  readonly level: AccessLevel | null;
  /** The viewer is the owner, and the item lets the owner in */
  readonly isOwner: boolean;
  /** For event templates also: use the template to create events */
  readonly canView: boolean;
  readonly canEdit: boolean;
  /** Settings and delete */
  readonly canManage: boolean;
  /** Replace the grants of the item */
  readonly canChangeAccess: boolean;
  readonly canTransferOwner: boolean;
}

export const NO_ACCESS: AccessCapabilities = {
  level: null,
  isOwner: false,
  canView: false,
  canEdit: false,
  canManage: false,
  canChangeAccess: false,
  canTransferOwner: false,
};

/** Whether the grantee names the viewer */
export const isAccessGrantee = (
  grantee: AccessGrantee,
  viewer: Pick<AccessViewer, "citizenId" | "roleIds">,
  memberships: EventGroupMemberships,
): boolean => {
  switch (grantee.kind) {
    case AccessGranteeKind.Citizen:
      return (
        viewer.citizenId !== null && grantee.citizenId === viewer.citizenId
      );

    case AccessGranteeKind.Role:
      return viewer.roleIds.has(grantee.roleId);

    case AccessGranteeKind.Everyone:
      return true;

    case AccessGranteeKind.EventViewers:
      return memberships.isEventViewer;

    case AccessGranteeKind.EventParticipants:
      return memberships.isEventParticipant;

    case AccessGranteeKind.Position:
      return (
        grantee.positionId !== null &&
        memberships.positionScopeIds.has(grantee.positionId)
      );

    default:
      throw new Error(
        `Unknown grantee: ${JSON.stringify(grantee satisfies never)}`,
      );
  }
};

/**
 * The highest level of the grants that name the viewer. A grant with a level
 * or a grantee kind that the kind does not allow gives nothing (fail
 * closed): the save use case refuses such grants.
 */
export const getGrantedAccessLevel = (
  configuration: AccessItemKindConfiguration,
  grants: readonly AccessGrant[],
  viewer: Pick<AccessViewer, "citizenId" | "roleIds">,
  memberships: EventGroupMemberships,
): AccessLevel | null =>
  getHighestAccessLevel(
    grants
      .filter(
        ({ grantee, level }) =>
          configuration.allowedLevels.includes(level) &&
          configuration.allowedGranteeKinds.includes(grantee.kind) &&
          isAccessGrantee(grantee, viewer, memberships),
      )
      .map(({ level }) => level),
  );

export interface AccessCapabilitiesInput {
  readonly configuration: AccessItemKindConfiguration;
  readonly viewer: Pick<
    AccessViewer,
    "hasOverridePermission" | "hasSharePermission"
  >;
  /** The viewer is the owner and the item lets the owner in */
  readonly isOwner: boolean;
  readonly grantedLevel: AccessLevel | null;
}

const getAccessLevel = (
  isOwner: boolean,
  hasOverride: boolean,
  grantedLevel: AccessLevel | null,
) => {
  if (isOwner) return AccessLevel.Owner;
  if (hasOverride) return AccessLevel.Manage;

  return grantedLevel;
};

/**
 * The capabilities of a level. The owner has Owner, the holders of the
 * override permission have Manage. Only they can transfer the owner, and the
 * managers cannot. Where the kind has a share permission, the owner and the
 * managers also need it to change the access; the override holders do not.
 * The transfer of the owner does not need it.
 */
export const toAccessCapabilities = ({
  configuration,
  viewer,
  isOwner,
  grantedLevel,
}: AccessCapabilitiesInput): AccessCapabilities => {
  const hasOverride = viewer.hasOverridePermission;
  const level = getAccessLevel(isOwner, hasOverride, grantedLevel);
  const canManage = includesAccessLevel(level, AccessLevel.Manage);
  const hasSharePermission =
    configuration.sharePermission === null || viewer.hasSharePermission;

  return {
    level,
    isOwner,
    canView: level !== null,
    canEdit: includesAccessLevel(level, AccessLevel.Edit),
    canManage,
    canChangeAccess: hasOverride || (canManage && hasSharePermission),
    canTransferOwner: hasOverride || isOwner,
  };
};

export interface ResolveAccessInput {
  readonly configuration: AccessItemKindConfiguration;
  readonly item: AccessItem;
  readonly viewer: AccessViewer;
  /** Omit it for the items that do not belong to an event */
  readonly memberships?: EventGroupMemberships;
}

/**
 * The capabilities of the viewer on one item of a kind without a tree. The
 * wiki and the briefings add their page tree (see
 * `createWikiPageAccessResolver()` and `createBriefingPageAccessResolver()`).
 * `createdById` gives no rights: after a transfer the creator is an ordinary
 * viewer.
 */
export const resolveAccess = ({
  configuration,
  item,
  viewer,
  memberships = NO_EVENT_GROUP_MEMBERSHIPS,
}: ResolveAccessInput): AccessCapabilities => {
  const isOwner =
    hasAccessOwner(configuration) &&
    viewer.citizenId !== null &&
    item.ownerId === viewer.citizenId;

  if (item.deletedAt !== null)
    switch (configuration.deletedItemAccess) {
      case DeletedItemAccess.Unchanged:
        break;

      case DeletedItemAccess.OwnerAndOverride:
        return toAccessCapabilities({
          configuration,
          viewer,
          isOwner,
          grantedLevel: null,
        });

      case DeletedItemAccess.Nobody:
        return NO_ACCESS;

      default:
        throw new Error(
          `Unknown deleted item access: ${configuration.deletedItemAccess satisfies never}`,
        );
    }

  return toAccessCapabilities({
    configuration,
    viewer,
    isOwner,
    grantedLevel: getGrantedAccessLevel(
      configuration,
      item.grants,
      viewer,
      memberships,
    ),
  });
};
