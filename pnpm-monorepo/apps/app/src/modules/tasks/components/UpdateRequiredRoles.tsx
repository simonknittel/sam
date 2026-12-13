"use client";

import Button from "@/modules/common/components/Button";
import { DialogForm } from "@/modules/common/components/DialogForm";
import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import type { VisibleTask } from "@sam-monorepo/application";
import clsx from "clsx";
import { FaPen } from "react-icons/fa";
import { updateRequiredRoles } from "../actions/updateRequiredRoles";
import { RequiredRoles } from "./CreateTask/RequiredRoles";

interface Props {
  readonly className?: string;
  readonly task: Pick<
    VisibleTask,
    "id" | "requiredRoles" | "hiddenForOtherRoles"
  >;
}

export const UpdateRequiredRoles = ({ className, task }: Props) => (
  <DialogForm
    trigger={
      <Button
        variant="tertiary"
        className={clsx("h-auto", className)}
        title="Erforderliche Rolle bearbeiten"
      >
        <FaPen />
      </Button>
    }
    heading="Erforderliche Rolle bearbeiten"
    action={updateRequiredRoles}
    hiddenFields={[{ name: "id", value: task.id }]}
  >
    <RequiredRoles defaultValue={task.requiredRoles.map((role) => role.id)} />

    <label className="mt-4 mb-2 block">
      Soll dieser Task für die anderen Rollen versteckt werden?
    </label>
    <YesNoCheckbox
      name="hiddenForOtherRoles"
      defaultChecked={task.hiddenForOtherRoles}
    />
  </DialogForm>
);
