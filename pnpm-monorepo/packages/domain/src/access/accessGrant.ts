import { getAccessGranteeKey, type AccessGrantee } from "./accessGrantee.js";
import { getHighestAccessLevel, type AccessLevel } from "./accessLevel.js";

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
