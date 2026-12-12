"use client";

import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { Tooltip } from "@/modules/common/components/Tooltip";
import type { PermissionEditorPermission } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaInfoCircle } from "react-icons/fa";
import { usePermissionsContext } from "../PermissionsContext";

interface Props {
  readonly permission: PermissionEditorPermission;
}

export const PermissionGridItem = ({ permission }: Props) => {
  const { register } = usePermissionsContext();

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <p className="font-bold">{permission.label}</p>

        {permission.description && (
          <Tooltip triggerChildren={<FaInfoCircle />}>
            <span
              className={clsx({
                "text-yellow-300": permission.isDescriptionWarning,
              })}
            >
              {permission.description}
            </span>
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
