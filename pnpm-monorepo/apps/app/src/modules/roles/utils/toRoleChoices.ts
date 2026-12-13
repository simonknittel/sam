import type { FilterChoice } from "@/modules/common/utils/listFilters";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";

/** The choices of a role filter */
export const toRoleChoices = (
  roles: readonly Pick<BadgeRole, "id" | "name">[],
): FilterChoice[] =>
  roles.map((role) => ({ value: role.id, label: role.name }));
