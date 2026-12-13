"use client";

import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { FilterFrame } from "@/modules/common/components/layouts/SidebarLayout/Filters/FilterFrame";
import { useListFilterUpdate } from "@/modules/common/components/layouts/SidebarLayout/Filters/useListFilterUpdate";
import {
  getFilterParser,
  type MultiChoiceFilterField,
} from "@/modules/common/utils/listFilters";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";
import { useQueryState } from "nuqs";
import { useState } from "react";
import { toRoleChoices } from "../utils/toRoleChoices";
import { useRolesContext } from "./RolesContext";

interface Props {
  readonly filter: MultiChoiceFilterField;
}

/**
 * The choices are the visible roles, like on the server (see
 * `getVisibleRoleChoices`). A change in the open popover applies when the
 * popover closes.
 */
export const RoleFilter = ({ filter }: Props) => {
  const { options, resetPagination } = useListFilterUpdate(filter);
  const { roles } = useRolesContext();
  const [roleIds, setRoleIds] = useQueryState(
    filter.name,
    getFilterParser(filter, toRoleChoices(roles)).withOptions(options),
  );

  const appliedRoleIds = [...new Set(roleIds)];

  /** Null while the popover is closed */
  const [draftRoleIds, setDraftRoleIds] = useState<BadgeRole["id"][] | null>(
    null,
  );

  const applyRoleIds = (newRoleIds: readonly BadgeRole["id"][]) => {
    const roleIdSet = new Set(newRoleIds);
    if (
      roleIdSet.size === appliedRoleIds.length &&
      appliedRoleIds.every((roleId) => roleIdSet.has(roleId))
    )
      return;

    void setRoleIds([...roleIdSet]);
    resetPagination();
  };

  const handleChange = (newRoleIds: BadgeRole["id"][]) => {
    if (draftRoleIds !== null) {
      setDraftRoleIds(newRoleIds);
    } else {
      applyRoleIds(newRoleIds);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (open) {
      setDraftRoleIds(appliedRoleIds);
      return;
    }

    if (draftRoleIds) applyRoleIds(draftRoleIds);
    setDraftRoleIds(null);
  };

  return (
    <FilterFrame label={filter.label}>
      <RolePicker
        className="mt-1"
        mode={ItemPickerMode.Multiple}
        value={draftRoleIds ?? appliedRoleIds}
        onChange={handleChange}
        onOpenChange={handleOpenChange}
        max={filter.maxValues}
      />
    </FilterFrame>
  );
};
