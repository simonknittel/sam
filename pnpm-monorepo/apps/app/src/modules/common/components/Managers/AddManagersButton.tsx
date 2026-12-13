"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { runAction } from "@/modules/actions/utils/runAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { useCanChooseCitizens } from "@/modules/citizen/hooks/useCanChooseCitizens";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import { useRolesContext } from "@/modules/roles/components/RolesContext";
import { useState } from "react";
import { FaPlus, FaSave } from "react-icons/fa";
import { Button2, Button2Variant } from "../Button2";
import { ItemPickerMode } from "../ItemPicker/ItemPickerMode";
import Modal from "../Modal";
import { SubmitButton } from "../SubmitButton";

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
  const [isOpen, setIsOpen] = useState(false);
  const canChooseCitizens = useCanChooseCitizens();
  const canChooseRoles = useRolesContext().roles.length > 0;

  if (!canChooseRoles && !canChooseCitizens) return null;

  const formAction = async (formData: FormData) => {
    if (await runAction(action, formData)) setIsOpen(false);
  };

  return (
    <>
      <Button2
        onClick={() => setIsOpen(true)}
        variant={Button2Variant.Secondary}
        className={className}
        title="Manager hinzufügen"
      >
        <FaPlus />
        <span className="hidden md:inline">Hinzufügen</span>
      </Button2>

      <Modal
        isOpen={isOpen}
        onRequestClose={() => setIsOpen(false)}
        className="w-120"
        heading={<h2>Manager hinzufügen</h2>}
      >
        <form action={formAction}>
          <input type="hidden" name="itemId" value={itemId} />

          {canChooseRoles && (
            <RolePicker
              mode={ItemPickerMode.Multiple}
              name="managerRoleId[]"
              label="Rollen"
              helpText="Alle Mitglieder dieser Rollen werden Manager, auch alle, die später dazukommen."
              className="mb-4"
            />
          )}

          {canChooseCitizens && (
            <CitizenInput name="managerCitizenId" multiple />
          )}

          <div className="mt-4 flex flex-col gap-2">
            <SubmitButton icon={<FaSave />}>Speichern</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
};
