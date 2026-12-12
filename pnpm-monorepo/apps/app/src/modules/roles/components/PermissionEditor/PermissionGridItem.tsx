"use client";

import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { Tooltip } from "@/modules/common/components/Tooltip";
import type { CatalogPermission } from "@sam-monorepo/domain";
import { FaInfoCircle } from "react-icons/fa";
import { usePermissionsContext } from "../PermissionsContext";

interface Props {
  readonly permission: CatalogPermission;
}

export const PermissionGridItem = ({ permission }: Props) => {
  const { register } = usePermissionsContext();

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <p className="font-bold">{permission.shortLabel ?? permission.title}</p>

        {permission.description && (
          <Tooltip triggerChildren={<FaInfoCircle />}>
            {permission.description}
          </Tooltip>
        )}
      </div>

      <YesNoCheckbox
        {...register(permission.permissionString)}
        aria-label={permission.title}
      />
    </div>
  );
};
