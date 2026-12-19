import type { AuditAccessGrant } from "../AuditEventTypes.js";
import {
  AccessGranteeKind,
  getAccessGranteeKey,
  type AccessGrantee,
} from "./accessGrantee.js";
import { AccessLevel, getHighestAccessLevel } from "./accessLevel.js";

export interface AccessGrant {
  readonly grantee: AccessGrantee;
  readonly level: AccessLevel;
}

/**
 * One grant for each grantee, with the highest level of its grants. A higher
 * level includes the lower ones, thus the merge does not change the access.
 * The order of the first grant of each grantee stays.
 */
export const mergeAccessGrants = (
  grants: readonly AccessGrant[],
): AccessGrant[] => {
  const grantsByGranteeKey = new Map<string, AccessGrant>();

  for (const grant of grants) {
    const granteeKey = getAccessGranteeKey(grant.grantee);
    const mergedGrant = grantsByGranteeKey.get(granteeKey);
    const level = mergedGrant
      ? (getHighestAccessLevel([mergedGrant.level, grant.level]) ?? grant.level)
      : grant.level;

    grantsByGranteeKey.set(granteeKey, {
      grantee: mergedGrant?.grantee ?? grant.grantee,
      level,
    });
  }

  return [...grantsByGranteeKey.values()];
};

const toAccessGrantKeys = (grants: readonly AccessGrant[]) =>
  new Set(
    grants.map(
      ({ grantee, level }) => `${getAccessGranteeKey(grantee)}=${level}`,
    ),
  );

export const isEveryoneGrant = ({ grantee }: AccessGrant) =>
  grantee.kind === AccessGranteeKind.Everyone;

/** The same grantees with the same levels, in any order */
export const isSameAccessGrants = (
  first: readonly AccessGrant[],
  second: readonly AccessGrant[],
) => {
  const firstKeys = toAccessGrantKeys(first);
  const secondKeys = toAccessGrantKeys(second);

  return (
    firstKeys.size === secondKeys.size &&
    [...firstKeys].every((key) => secondKeys.has(key))
  );
};

/** The grants as the system log stores them */
export const toAuditAccessGrants = (
  grants: readonly AccessGrant[],
): AuditAccessGrant[] =>
  grants.map(({ grantee, level }) => ({
    granteeKind: grantee.kind,
    citizenId:
      grantee.kind === AccessGranteeKind.Citizen ? grantee.citizenId : null,
    roleId: grantee.kind === AccessGranteeKind.Role ? grantee.roleId : null,
    positionId:
      grantee.kind === AccessGranteeKind.Position ? grantee.positionId : null,
    level,
  }));

/** One grant of the level for each role */
export const toRoleAccessGrants = (
  roleIds: readonly string[],
  level: AccessLevel,
): AccessGrant[] =>
  mergeAccessGrants(
    roleIds.map((roleId) => ({
      grantee: { kind: AccessGranteeKind.Role, roleId },
      level,
    })),
  );

/** A role grant as the role id and the level */
export interface RoleAccessGrant {
  readonly roleId: string;
  readonly level: AccessLevel;
}

/**
 * The role grants among the grants, for the editors that show only the
 * roles. The grants of the other grantees stay out.
 */
export const getRoleAccessGrants = (
  grants: readonly AccessGrant[],
): RoleAccessGrant[] =>
  grants.flatMap(({ grantee, level }) =>
    grantee.kind === AccessGranteeKind.Role
      ? [{ roleId: grantee.roleId, level }]
      : [],
  );

/** One grant of the level for each citizen */
export const toCitizenAccessGrants = (
  citizenIds: readonly string[],
  level: AccessLevel,
): AccessGrant[] =>
  mergeAccessGrants(
    citizenIds.map((citizenId) => ({
      grantee: { kind: AccessGranteeKind.Citizen, citizenId },
      level,
    })),
  );

interface ViewGrantees {
  readonly isEveryone: boolean;
  readonly roleIds: readonly string[];
  readonly citizenIds: readonly string[];
}

/** The View grants for an item that the others only use */
export const toViewAccessGrants = ({
  isEveryone,
  roleIds,
  citizenIds,
}: ViewGrantees): AccessGrant[] => [
  ...(isEveryone
    ? [
        {
          grantee: { kind: AccessGranteeKind.Everyone } as const,
          level: AccessLevel.View,
        },
      ]
    : []),
  ...toRoleAccessGrants(roleIds, AccessLevel.View),
  ...toCitizenAccessGrants(citizenIds, AccessLevel.View),
];
