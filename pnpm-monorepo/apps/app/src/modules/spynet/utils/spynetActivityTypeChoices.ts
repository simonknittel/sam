import type { FilterChoice } from "@/modules/common/utils/listFilters";
import { ORGANIZATION_ACTIVITY_TYPE_LABELS } from "@/modules/organizations/activity/organizationActivityTypes";
import { ROLE_ACTIVITY_TYPE_LABELS } from "@/modules/roles/activity/roleActivityTypes";

export const SPYNET_ACTIVITY_TYPE_CHOICES: readonly FilterChoice[] = [
  ...Object.entries(ORGANIZATION_ACTIVITY_TYPE_LABELS).map(
    ([value, label]) => ({ value, label, group: "Organisationen" }),
  ),
  ...Object.entries(ROLE_ACTIVITY_TYPE_LABELS).map(([value, label]) => ({
    value,
    label,
    group: "Rollen",
  })),
];
