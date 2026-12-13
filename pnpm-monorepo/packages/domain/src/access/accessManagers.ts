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

/** The grants and the owner of an item */
export interface AccessManagersSource {
  readonly grants: readonly AccessGrant[];
  /** Null: no owner */
  readonly ownerId: string | null;
}

/**
 * A grantee with a lower grant (for example a role that sees the event) gets
 * Manage, because each grantee has one grant. The owner gets no grant: the
 * owner manages already.
 */
export const addAccessManagers = (
  { grants, ownerId }: AccessManagersSource,
  { citizenIds, roleIds }: AccessManagers,
): AccessGrant[] =>
  mergeAccessGrants([
    ...grants,
    ...toCitizenAccessGrants(
      citizenIds.filter((citizenId) => citizenId !== ownerId),
      AccessLevel.Manage,
    ),
    ...toRoleAccessGrants(roleIds, AccessLevel.Manage),
  ]);

/**
 * Removes the Manage grant of the citizens and the roles. A citizen keeps no
 * lower level: the grant had only one level. A role keeps
 * `remainingRoleLevel`, for example View on a restricted event, so that its
 * members keep seeing the event; null removes the grant.
 */
export const removeAccessManagers = (
  grants: readonly AccessGrant[],
  { citizenIds, roleIds }: AccessManagers,
  remainingRoleLevel: AccessLevel | null,
): AccessGrant[] => {
  const removedKeys = new Set(
    [
      ...toCitizenAccessGrants(citizenIds, AccessLevel.Manage),
      ...toRoleAccessGrants(roleIds, AccessLevel.Manage),
    ].map(({ grantee }) => getAccessGranteeKey(grantee)),
  );

  return grants.flatMap((grant) => {
    if (
      grant.level !== AccessLevel.Manage ||
      !removedKeys.has(getAccessGranteeKey(grant.grantee))
    )
      return [grant];

    return grant.grantee.kind === AccessGranteeKind.Role &&
      remainingRoleLevel !== null
      ? [{ grantee: grant.grantee, level: remainingRoleLevel }]
      : [];
  });
};
