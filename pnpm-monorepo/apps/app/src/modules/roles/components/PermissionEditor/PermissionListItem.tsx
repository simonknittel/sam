import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import type { PermissionEditorPermission } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useId } from "react";
import { usePermissionsContext } from "../PermissionsContext";

interface Props {
  readonly permission: PermissionEditorPermission;
  /** The heading of the group is part of the accessible name */
  readonly groupHeadingId?: string;
}

export const PermissionListItem = ({ permission, groupHeadingId }: Props) => {
  const { register } = usePermissionsContext();
  const checkboxId = useId();
  const labelId = `${checkboxId}-label`;
  const descriptionId = `${checkboxId}-description`;

  return (
    <div className="flex items-center justify-between gap-2 py-2">
      <div>
        <label
          id={labelId}
          htmlFor={checkboxId}
          className="block cursor-pointer font-bold"
        >
          {permission.label}
        </label>

        {permission.description && (
          <p
            id={descriptionId}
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
        id={checkboxId}
        aria-labelledby={
          groupHeadingId ? `${groupHeadingId} ${labelId}` : labelId
        }
        aria-describedby={permission.description ? descriptionId : undefined}
      />
    </div>
  );
};
