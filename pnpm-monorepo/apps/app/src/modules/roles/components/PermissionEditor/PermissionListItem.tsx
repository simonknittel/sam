"use client";

import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import type { CatalogPermission } from "@sam-monorepo/domain";
import { usePermissionsContext } from "../PermissionsContext";

interface Props {
  readonly permission: CatalogPermission;
}

export const PermissionListItem = ({ permission }: Props) => {
  const { register } = usePermissionsContext();

  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div>
        <p className="font-bold">{permission.shortLabel ?? permission.title}</p>

        {permission.description && (
          <p className="text-sm text-neutral-400">{permission.description}</p>
        )}
      </div>

      <YesNoCheckbox
        {...register(permission.permissionString)}
        aria-label={permission.title}
      />
    </div>
  );
};
