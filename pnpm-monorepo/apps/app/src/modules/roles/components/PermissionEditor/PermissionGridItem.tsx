import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { Tooltip } from "@/modules/common/components/Tooltip";
import type { PermissionEditorPermission } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useId } from "react";
import { FaInfoCircle } from "react-icons/fa";
import { usePermissionsContext } from "../PermissionsContext";

interface Props {
  readonly permission: PermissionEditorPermission;
  /** The heading of the group is part of the accessible name */
  readonly groupHeadingId?: string;
}

export const PermissionGridItem = ({ permission, groupHeadingId }: Props) => {
  const { register } = usePermissionsContext();
  const checkboxId = useId();
  const labelId = `${checkboxId}-label`;

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <label
          id={labelId}
          htmlFor={checkboxId}
          className="cursor-pointer font-bold"
        >
          {permission.label}
        </label>

        {permission.description && (
          <Tooltip triggerChildren={<FaInfoCircle />} aria-label="Beschreibung">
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
        id={checkboxId}
        aria-labelledby={
          groupHeadingId ? `${groupHeadingId} ${labelId}` : labelId
        }
      />
    </div>
  );
};
