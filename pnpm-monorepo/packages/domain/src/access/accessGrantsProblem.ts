import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind, getAccessGranteeKey } from "./accessGrantee.js";
import {
  AccessGrantsPerGrantee,
  type AccessItemKindConfiguration,
} from "./accessItemKind.js";
import { AccessLevel } from "./accessLevel.js";

export enum AccessGrantsProblem {
  /**
   * Also the level Owner: the owner is not part of the grants that a change
   * writes (see `AccessItem.ownerId`)
   */
  LevelNotAllowed = "level_not_allowed",
  GranteeKindNotAllowed = "grantee_kind_not_allowed",
  /** An "everyone" grant gives only View: everyone may never change an item */
  EveryoneAboveView = "everyone_above_view",
  /** A position grant without a position */
  PositionMissing = "position_missing",
  /**
   * A second grant of a grantee, or of a grantee and a level (see
   * `AccessGrantsPerGrantee`)
   */
  DuplicateGrantee = "duplicate_grantee",
  TooManyRoleGrants = "too_many_role_grants",
  TooManyCitizenGrants = "too_many_citizen_grants",
}

/**
 * The first problem of the new grants of one item of the kind, without the
 * owner, or null. The checks without the database: the existence and the
 * visibility of the roles, citizens and positions are checks of the save use
 * case.
 */
export const findAccessGrantsProblem = (
  configuration: AccessItemKindConfiguration,
  grants: readonly AccessGrant[],
): AccessGrantsProblem | null => {
  const isOnePerLevel =
    configuration.grantsPerGrantee === AccessGrantsPerGrantee.OnePerLevel;
  const grantKeys = new Set<string>();
  /** The limits count the grants of each level, or of all levels */
  const roleGrantCounts = new Map<AccessLevel | null, number>();
  const citizenGrantCounts = new Map<AccessLevel | null, number>();

  for (const { grantee, level } of grants) {
    if (
      level === AccessLevel.Owner ||
      !configuration.allowedLevels.includes(level)
    )
      return AccessGrantsProblem.LevelNotAllowed;

    if (!configuration.allowedGranteeKinds.includes(grantee.kind))
      return AccessGrantsProblem.GranteeKindNotAllowed;

    if (
      grantee.kind === AccessGranteeKind.Everyone &&
      level !== AccessLevel.View
    )
      return AccessGrantsProblem.EveryoneAboveView;

    if (grantee.kind === AccessGranteeKind.Position && !grantee.positionId)
      return AccessGrantsProblem.PositionMissing;

    const granteeKey = getAccessGranteeKey(grantee);
    const grantKey = isOnePerLevel ? `${granteeKey}=${level}` : granteeKey;
    if (grantKeys.has(grantKey)) return AccessGrantsProblem.DuplicateGrantee;
    grantKeys.add(grantKey);

    const limitKey = isOnePerLevel ? level : null;
    if (grantee.kind === AccessGranteeKind.Role)
      roleGrantCounts.set(limitKey, (roleGrantCounts.get(limitKey) ?? 0) + 1);
    if (grantee.kind === AccessGranteeKind.Citizen)
      citizenGrantCounts.set(
        limitKey,
        (citizenGrantCounts.get(limitKey) ?? 0) + 1,
      );
  }

  if (
    Math.max(0, ...roleGrantCounts.values()) > configuration.maximumRoleGrants
  )
    return AccessGrantsProblem.TooManyRoleGrants;
  if (
    Math.max(0, ...citizenGrantCounts.values()) >
    configuration.maximumCitizenGrants
  )
    return AccessGrantsProblem.TooManyCitizenGrants;

  return null;
};
