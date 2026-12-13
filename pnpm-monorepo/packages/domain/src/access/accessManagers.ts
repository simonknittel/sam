import {
  toCitizenAccessGrants,
  toRoleAccessGrants,
  type AccessGrant,
} from "./accessGrant.js";
import { AccessGranteeKind, getAccessGranteeKey } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";

/**
 * The managers field of events and tasks: the citizens and the roles of the
 * Manage grants. The owner is not part of it.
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

/** The grants and the owner of an item (see `AccessItem`) */
export interface AccessManagersSource {
  readonly grants: readonly AccessGrant[];
  /** Null: no owner */
  readonly ownerId: string | null;
}

/**
 * Adds a Manage grant for each citizen and role that has none. The other
 * grants stay: on an event, the View grant of a role is its visibility (see
 * `AccessGrantsPerGrantee.OnePerLevel`), and a task has only Manage grants.
 * The owner gets no grant: the owner manages already.
 */
export const addAccessManagers = (
  { grants, ownerId }: AccessManagersSource,
  { citizenIds, roleIds }: AccessManagers,
): AccessGrant[] => {
  const current = getAccessManagers(grants);

  return [
    ...grants,
    ...toCitizenAccessGrants(
      citizenIds.filter(
        (citizenId) =>
          citizenId !== ownerId && !current.citizenIds.includes(citizenId),
      ),
      AccessLevel.Manage,
    ),
    ...toRoleAccessGrants(
      roleIds.filter((roleId) => !current.roleIds.includes(roleId)),
      AccessLevel.Manage,
    ),
  ];
};

/**
 * The owner has full access, thus the owner of an item keeps no own citizen
 * grant on it. Else the grant stays hidden behind the owner (the managers
 * fields leave out the owner) and gives access again after a later transfer.
 * On most kinds the unique index of the grants refuses such a grant, but not
 * on an event (see `AccessGrantsPerGrantee.OnePerLevel`).
 */
export const removeOwnerGrants = (
  grants: readonly AccessGrant[],
  ownerId: string | null,
): AccessGrant[] =>
  grants.filter(
    ({ grantee }) =>
      grantee.kind !== AccessGranteeKind.Citizen ||
      grantee.citizenId !== ownerId,
  );

/**
 * Removes the Manage grants of the citizens and the roles. Their other grants
 * stay (see `AccessGrantsPerGrantee.OnePerLevel`).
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
    (grant) =>
      grant.level !== AccessLevel.Manage ||
      !removedKeys.has(getAccessGranteeKey(grant.grantee)),
  );
};
