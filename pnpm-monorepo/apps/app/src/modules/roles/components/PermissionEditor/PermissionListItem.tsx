"use client";

import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import type { PermissionEditorPermission } from "@sam-monorepo/domain";
import clsx from "clsx";
import { usePermissionsContext } from "../PermissionsContext";

interface Props {
  readonly permission: PermissionEditorPermission;
}

export const PermissionListItem = ({ permission }: Props) => {
  const { register } = usePermissionsContext();

  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div>
        <p className="font-bold">{permission.label}</p>

        {permission.description && (
          <p
            className={clsx("text-sm", {
              "text-neutral-400": !permission.isDescriptionWarning,
              "text-yellow-500": permission.isDescriptionWarning,
            })}
          >
            {permission.description}
          </p>
        )}
      </div>

      <YesNoCheckbox
        {...register(permission.permissionString)}
        aria-label={permission.title}
      />
    </div>
  );
};
