import type { RoleAssignment } from "@sam-monorepo/database/client";

/**
 * True without a selected role, or if the citizen has one of the selected
 * roles. The role filters of the participants and the invitations accept only
 * the roles that the viewer can see (see `getVisibleRoleChoices`).
 */
export const matchesSelectedRoles = (
  citizen: {
    readonly roleAssignments: readonly Pick<RoleAssignment, "roleId">[];
  },
  selectedRoleIds: ReadonlySet<string>,
) =>
  selectedRoleIds.size === 0 ||
  citizen.roleAssignments.some((assignment) =>
    selectedRoleIds.has(assignment.roleId),
  );
