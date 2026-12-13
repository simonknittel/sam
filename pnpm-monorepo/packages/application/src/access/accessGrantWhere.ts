import {
  AccessGrantGranteeKind,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  type AccessItemKindConfiguration,
  type AccessLevel,
  type AccessViewer,
} from "@sam-monorepo/domain";
import { getAccessGrantLevelsFrom } from "./accessGrantRows.js";

/**
 * The database filter of `getGrantedAccessLevel()` for the grantees without
 * an event: the grants of the item with the level or a higher one that name
 * the viewer as a citizen, by one of the effective roles, or as everyone.
 * Like the check, a grant of a level or a grantee kind that the kind does not
 * allow names nobody. The event groups need the event of the item; the
 * callers that need them resolve them in memory.
 *
 * Use it inside the relation filter of the item:
 * `{ accessGrants: { some: buildViewerAccessGrantWhere(...) } }`.
 */
export const buildViewerAccessGrantWhere = (
  configuration: AccessItemKindConfiguration,
  viewer: Pick<AccessViewer, "citizenId" | "roleIds">,
  minimumLevel: AccessLevel,
): Prisma.AccessGrantWhereInput => {
  const isAllowed = (kind: AccessGranteeKind) =>
    configuration.allowedGranteeKinds.includes(kind);

  const granteeConditions: Prisma.AccessGrantWhereInput[] = [];
  if (viewer.citizenId !== null && isAllowed(AccessGranteeKind.Citizen))
    granteeConditions.push({
      granteeKind: AccessGrantGranteeKind.citizen,
      granteeCitizenId: viewer.citizenId,
    });
  if (viewer.roleIds.size > 0 && isAllowed(AccessGranteeKind.Role))
    granteeConditions.push({
      granteeKind: AccessGrantGranteeKind.role,
      granteeRoleId: { in: [...viewer.roleIds] },
    });
  if (isAllowed(AccessGranteeKind.Everyone))
    granteeConditions.push({ granteeKind: AccessGrantGranteeKind.everyone });

  return {
    level: {
      in: getAccessGrantLevelsFrom(minimumLevel, configuration.allowedLevels),
    },
    /** Prisma reads an empty OR as "matches nothing", which is correct here */
    OR: granteeConditions,
  };
};

/**
 * The citizens who hold one of the roles directly or through a role that
 * inherits it. A superset: a Prisma where cannot compare the level of a role
 * assignment with the maximum level of the role (see `docs/architecture/permissions.md`),
 * thus the callers decide with the effective roles.
 */
export const buildRoleHolderWhere = (
  roleWhere: Prisma.RoleWhereInput,
): Prisma.CitizenWhereInput => ({
  roleAssignments: {
    some: {
      role: { OR: [roleWhere, { inherits: { some: roleWhere } }] },
    },
  },
});
