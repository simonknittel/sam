"use client";

import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { useListFilterUpdate } from "@/modules/common/components/layouts/SidebarLayout/Filters/useListFilterUpdate";
import type { MultiChoiceFilterField } from "@/modules/common/utils/listFilters";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";
import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { useState } from "react";

interface Props {
  readonly filter: MultiChoiceFilterField;
  readonly max?: number;
}

/** A change in the open popover applies when the popover closes */
export const RoleFilter = ({ filter, max }: Props) => {
  const { options, resetPagination } = useListFilterUpdate(filter);
  const [roleIds, setRoleIds] = useQueryState(
    filter.name,
    parseAsArrayOf(parseAsString).withDefault([]).withOptions(options),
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
    <div className="corners-secondary bg-secondary p-2">
      <p className="font-mono text-sm text-white/40 uppercase">
        {filter.label}
      </p>

      <RolePicker
        className="mt-1"
        mode={ItemPickerMode.Multiple}
        value={draftRoleIds ?? appliedRoleIds}
        onChange={handleChange}
        onOpenChange={handleOpenChange}
        max={max}
      />
    </div>
  );
};
