import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind, getAccessGranteeKey } from "./accessGrantee.js";
import type { AccessItemKindConfiguration } from "./accessItemKind.js";
import { AccessLevel } from "./accessLevel.js";

export enum AccessGrantsProblem {
  LevelNotAllowed = "level_not_allowed",
  GranteeKindNotAllowed = "grantee_kind_not_allowed",
  /** An "everyone" grant gives only View: everyone may never change an item */
  EveryoneAboveView = "everyone_above_view",
  /** A position grant without a position */
  PositionMissing = "position_missing",
  /** Each grantee has one grant: a higher level includes the lower ones */
  DuplicateGrantee = "duplicate_grantee",
  TooManyRoleGrants = "too_many_role_grants",
  TooManyCitizenGrants = "too_many_citizen_grants",
}

/**
 * The first problem of the new grants of one item of the kind, or null. The
 * checks without the database: the existence and the visibility of the
 * roles, citizens and positions are checks of the save use case.
 */
export const findAccessGrantsProblem = (
  configuration: AccessItemKindConfiguration,
  grants: readonly AccessGrant[],
): AccessGrantsProblem | null => {
  const granteeKeys = new Set<string>();
  let roleGrantCount = 0;
  let citizenGrantCount = 0;

  for (const { grantee, level } of grants) {
    if (!configuration.allowedLevels.includes(level))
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
    if (granteeKeys.has(granteeKey))
      return AccessGrantsProblem.DuplicateGrantee;
    granteeKeys.add(granteeKey);

    if (grantee.kind === AccessGranteeKind.Role) roleGrantCount++;
    if (grantee.kind === AccessGranteeKind.Citizen) citizenGrantCount++;
  }

  if (roleGrantCount > configuration.maximumRoleGrants)
    return AccessGrantsProblem.TooManyRoleGrants;
  if (citizenGrantCount > configuration.maximumCitizenGrants)
    return AccessGrantsProblem.TooManyCitizenGrants;

  return null;
};
