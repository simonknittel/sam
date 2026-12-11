"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";
import { FaSave } from "react-icons/fa";
import { updateInheritingRoles } from "../actions/updateInheritingRoles";
import { updateRoleInheritance } from "../actions/updateRoleInheritance";
import { InheritanceDirection } from "./InheritanceDirection";
import type { RolePickerRole } from "./RolePicker/RolePanel";
import { RolePicker } from "./RolePicker/RolePicker";

const getAction = (direction: InheritanceDirection) => {
  switch (direction) {
    case InheritanceDirection.Inherits:
      return updateRoleInheritance;

    case InheritanceDirection.InheritedBy:
      return updateInheritingRoles;

    default:
      throw new Error(`Unknown direction: ${direction satisfies never}`);
  }
};

interface Props {
  readonly roleId: BadgeRole["id"];
  readonly direction: InheritanceDirection;
  readonly defaultValue: readonly BadgeRole["id"][];
  readonly roles: readonly RolePickerRole[];
}

export const InheritanceForm = ({
  roleId,
  direction,
  defaultValue,
  roles,
}: Props) => {
  const { formAction } = useAction(getAction(direction));

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={roleId} />

      <RolePicker
        mode={ItemPickerMode.Multiple}
        name="roles"
        roles={roles}
        defaultValue={defaultValue}
      />

      <SubmitButton icon={<FaSave />} className="mt-4">
        Speichern
      </SubmitButton>
    </form>
  );
};
