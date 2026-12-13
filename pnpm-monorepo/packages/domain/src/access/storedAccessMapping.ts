import {
  EventTemplateAccessType,
  EventVisibility,
  FlowRoleAccessType,
  WikiPageAccessType,
  WikiPageEditability,
  WikiPageEventScope,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import {
  mergeAccessGrants,
  toCitizenAccessGrants,
  toRoleAccessGrants,
  type AccessGrant,
} from "./accessGrant.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";
import {
  BriefingAudienceKind,
  toBriefingPageAccessFields,
  type BriefingAudience,
} from "./briefingPageAccess.js";
import type { WikiPageAccessFields } from "./wikiTreeAccess.js";

/**
 * The grants of the access shapes that the database stores today, for the
 * migration to the grants: the same effective access before and after.
 */

export const mapEventTemplateRoleAccessToGrants = (
  roleAccess: readonly {
    readonly roleId: string;
    readonly type: EventTemplateAccessType;
  }[],
): AccessGrant[] =>
  mergeAccessGrants(
    roleAccess.map(({ roleId, type }) => ({
      grantee: { kind: AccessGranteeKind.Role, roleId },
      level: getLevelOfEventTemplateAccessType(type),
    })),
  );

const getLevelOfEventTemplateAccessType = (type: EventTemplateAccessType) => {
  switch (type) {
    case EventTemplateAccessType.READ:
      return AccessLevel.View;
    case EventTemplateAccessType.EDIT:
      return AccessLevel.Edit;
    default:
      throw new Error(`Unknown template access type: ${type satisfies never}`);
  }
};

/** A flow has one row for each role: READ becomes View, UPDATE becomes Edit */
export const mapFlowRoleAccessToGrants = (
  roleAccess: readonly {
    readonly roleId: string;
    readonly type: FlowRoleAccessType;
  }[],
): AccessGrant[] =>
  roleAccess.map(({ roleId, type }) => ({
    grantee: { kind: AccessGranteeKind.Role, roleId },
    level: getLevelOfFlowRoleAccessType(type),
  }));

const getLevelOfFlowRoleAccessType = (type: FlowRoleAccessType) => {
  switch (type) {
    case FlowRoleAccessType.READ:
      return AccessLevel.View;
    case FlowRoleAccessType.UPDATE:
      return AccessLevel.Edit;
    default:
      throw new Error(`Unknown flow access type: ${type satisfies never}`);
  }
};

/**
 * - READ becomes View, EDIT becomes Edit, ADMIN becomes Manage.
 * - PUBLIC becomes RESTRICTED with an "everyone" View grant.
 * - An EDIT row counts only while the editability is RESTRICTED. As a grant
 *   it would also give View, thus such a row without effect gives no grant.
 */
export const mapWikiPageAccessToFields = (page: {
  readonly visibility: WikiPageVisibility;
  readonly editability: WikiPageEditability;
  readonly roleAccess: readonly {
    readonly roleId: string;
    readonly type: WikiPageAccessType;
  }[];
}): WikiPageAccessFields => {
  const isPublic = page.visibility === WikiPageVisibility.PUBLIC;
  const roleGrants = page.roleAccess.flatMap(
    ({ roleId, type }): AccessGrant[] => {
      const level = getLevelOfWikiPageAccessType(type, page.editability);
      return level
        ? [{ grantee: { kind: AccessGranteeKind.Role, roleId }, level }]
        : [];
    },
  );

  return {
    visibility: isPublic ? WikiPageVisibility.RESTRICTED : page.visibility,
    editability: page.editability,
    grants: mergeAccessGrants([
      ...(isPublic
        ? [
            {
              grantee: { kind: AccessGranteeKind.Everyone },
              level: AccessLevel.View,
            } as const,
          ]
        : []),
      ...roleGrants,
    ]),
  };
};

const getLevelOfWikiPageAccessType = (
  type: WikiPageAccessType,
  editability: WikiPageEditability,
) => {
  switch (type) {
    case WikiPageAccessType.READ:
      return AccessLevel.View;
    case WikiPageAccessType.EDIT:
      return editability === WikiPageEditability.RESTRICTED
        ? AccessLevel.Edit
        : null;
    case WikiPageAccessType.ADMIN:
      return AccessLevel.Manage;
    default:
      throw new Error(`Unknown wiki page access type: ${type satisfies never}`);
  }
};

export const mapEventWikiScopeToBriefingAudience = (
  scope: WikiPageEventScope,
  positionId: string | null,
): BriefingAudience => {
  switch (scope) {
    case WikiPageEventScope.INHERIT:
      return { kind: BriefingAudienceKind.Inherit, positionId: null };
    case WikiPageEventScope.MANAGERS:
      return { kind: BriefingAudienceKind.Managers, positionId: null };
    case WikiPageEventScope.PARTICIPANTS:
      return { kind: BriefingAudienceKind.Participants, positionId: null };
    case WikiPageEventScope.POSITION:
      return { kind: BriefingAudienceKind.Position, positionId };
    case WikiPageEventScope.ALL:
      return { kind: BriefingAudienceKind.All, positionId: null };
    default:
      throw new Error(`Unknown event wiki scope: ${scope satisfies never}`);
  }
};

/** A scope of the old columns of a briefing page */
interface EventWikiScopeSelection {
  readonly scope: WikiPageEventScope;
  readonly positionId: string | null;
}

/**
 * The inverse of `mapEventWikiScopeToBriefingAudience()`: the old scope
 * columns of the transition
 */
export const mapBriefingAudienceToEventWikiScope = (
  audience: BriefingAudience,
): EventWikiScopeSelection => {
  switch (audience.kind) {
    case BriefingAudienceKind.Inherit:
      return { scope: WikiPageEventScope.INHERIT, positionId: null };
    case BriefingAudienceKind.Managers:
      return { scope: WikiPageEventScope.MANAGERS, positionId: null };
    case BriefingAudienceKind.Participants:
      return { scope: WikiPageEventScope.PARTICIPANTS, positionId: null };
    case BriefingAudienceKind.Position:
      return {
        scope: WikiPageEventScope.POSITION,
        positionId: audience.positionId,
      };
    case BriefingAudienceKind.All:
      return { scope: WikiPageEventScope.ALL, positionId: null };
    default:
      throw new Error(
        `Unknown briefing audience: ${audience.kind satisfies never}`,
      );
  }
};

/**
 * The read scope becomes the visibility with a View grant, the edit scope
 * the editability with an Edit grant (see `toBriefingPageAccessFields()`). A
 * POSITION scope of a deleted position becomes a position grant without a
 * position, which gives only the managers access, as before.
 */
export const mapEventWikiScopesToFields = (page: {
  readonly eventReadScope: WikiPageEventScope;
  readonly eventReadScopePositionId: string | null;
  readonly eventEditScope: WikiPageEventScope;
  readonly eventEditScopePositionId: string | null;
}): WikiPageAccessFields =>
  toBriefingPageAccessFields(
    mapEventWikiScopeToBriefingAudience(
      page.eventReadScope,
      page.eventReadScopePositionId,
    ),
    mapEventWikiScopeToBriefingAudience(
      page.eventEditScope,
      page.eventEditScopePositionId,
    ),
  );

/**
 * PUBLIC becomes an "everyone" View grant, each role a View grant. Also the
 * prefill of an event template (its visibility and roles) becomes the grants
 * of the events that it creates. The roles of a public event stay as grants:
 * they take effect when the event becomes restricted, as before.
 */
export const mapEventVisibilityToGrants = (
  visibility: EventVisibility,
  visibilityRoleIds: readonly string[],
): AccessGrant[] =>
  mergeAccessGrants([
    ...(visibility === EventVisibility.PUBLIC
      ? [
          {
            grantee: { kind: AccessGranteeKind.Everyone },
            level: AccessLevel.View,
          } as const,
        ]
      : []),
    ...toRoleAccessGrants(visibilityRoleIds, AccessLevel.View),
  ]);

/** The owner gets no grant: the owner manages already */
export const mapEventManagersToGrants = (
  managerIds: readonly string[],
  ownerId: string | null,
): AccessGrant[] =>
  toCitizenAccessGrants(
    managerIds.filter((managerId) => managerId !== ownerId),
    AccessLevel.Manage,
  );

/**
 * The creator, or for an event from Discord without one, the citizen whose
 * Discord id is the Discord creator. The Discord creator gives no rights by
 * itself any more.
 */
export const getMigratedEventOwnerId = (
  event: {
    readonly createdById: string | null;
    readonly discordCreatorId: string | null;
  },
  citizenIdsByDiscordId: ReadonlyMap<string, string>,
): string | null => {
  if (event.createdById !== null) return event.createdById;
  if (event.discordCreatorId === null) return null;

  return citizenIdsByDiscordId.get(event.discordCreatorId) ?? null;
};
