"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { useCanChooseCitizens } from "@/modules/citizen/hooks/useCanChooseCitizens";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import { useRolesContext } from "@/modules/roles/components/RolesContext";
import { FaPlus } from "react-icons/fa";
import { Button2, Button2Variant } from "../Button2";
import { DialogForm } from "../DialogForm";
import { ItemPickerMode } from "../ItemPicker/ItemPickerMode";

interface Props {
  readonly className?: string;
  /** Gets the fields `itemId`, `managerRoleId[]` and `managerCitizenId[]` */
  readonly action: (formData: FormData) => Promise<ActionResponse>;
  readonly itemId: string;
}

/**
 * The managers of an event or a task: roles and citizens. Hidden when the
 * user can choose neither.
 */
export const AddManagersButton = ({ className, action, itemId }: Props) => {
  const canChooseCitizens = useCanChooseCitizens();
  const canChooseRoles = useRolesContext().roles.length > 0;

  if (!canChooseRoles && !canChooseCitizens) return null;

  return (
    <DialogForm
      trigger={
        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          className={className}
          title="Manager hinzufügen"
        >
          <FaPlus />
          <span className="hidden md:inline">Hinzufügen</span>
        </Button2>
      }
      heading="Manager hinzufügen"
      action={action}
      hiddenFields={[{ name: "itemId", value: itemId }]}
    >
      {canChooseRoles && (
        <RolePicker
          mode={ItemPickerMode.Multiple}
          name="managerRoleId[]"
          label="Rollen"
          helpText="Alle Mitglieder dieser Rollen werden Manager, auch alle, die später dazukommen."
          className="mb-4"
        />
      )}

      {canChooseCitizens && <CitizenInput name="managerCitizenId" multiple />}
    </DialogForm>
  );
};
