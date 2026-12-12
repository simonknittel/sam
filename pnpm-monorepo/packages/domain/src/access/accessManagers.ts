import {
  mergeAccessGrants,
  toCitizenAccessGrants,
  toRoleAccessGrants,
  type AccessGrant,
} from "./accessGrant.js";
import { AccessGranteeKind, getAccessGranteeKey } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";

/**
 * The managers field of events and tasks: the citizens and the roles of the
 * Manage grants. The owner is not a grant, thus not part of it.
 */
export interface AccessManagers {
  readonly citizenIds: readonly string[];
  readonly roleIds: readonly string[];
}

export const getAccessManagers = (
  grants: readonly AccessGrant[],
): AccessManagers => {
  const citizenIds: string[] = [];
  const roleIds: string[] = [];
  for (const { grantee, level } of grants) {
    if (level !== AccessLevel.Manage) continue;
    if (grantee.kind === AccessGranteeKind.Citizen)
      citizenIds.push(grantee.citizenId);
    if (grantee.kind === AccessGranteeKind.Role) roleIds.push(grantee.roleId);
  }

  return { citizenIds, roleIds };
};

/**
 * A grantee with a lower grant (for example a role that sees the event) gets
 * Manage, because each grantee has one grant
 */
export const addAccessManagers = (
  grants: readonly AccessGrant[],
  { citizenIds, roleIds }: AccessManagers,
): AccessGrant[] =>
  mergeAccessGrants([
    ...grants,
    ...toCitizenAccessGrants(citizenIds, AccessLevel.Manage),
    ...toRoleAccessGrants(roleIds, AccessLevel.Manage),
  ]);

/**
 * Removes the Manage grant of the citizens and the roles. The grantee keeps
 * no lower level: the grant had only one level.
 */
export const removeAccessManagers = (
  grants: readonly AccessGrant[],
  { citizenIds, roleIds }: AccessManagers,
): AccessGrant[] => {
  const removedKeys = new Set(
    [
      ...toCitizenAccessGrants(citizenIds, AccessLevel.Manage),
      ...toRoleAccessGrants(roleIds, AccessLevel.Manage),
    ].map(({ grantee }) => getAccessGranteeKey(grantee)),
  );

  return grants.filter(
    ({ grantee, level }) =>
      level !== AccessLevel.Manage ||
      !removedKeys.has(getAccessGranteeKey(grantee)),
  );
};
