"use client";

import { DialogForm } from "@/modules/common/components/DialogForm";
import { NumberInput } from "@/modules/common/components/form/NumberInput";
import type { VisibleTask } from "@sam-monorepo/application";
import clsx from "clsx";
import { FaPen } from "react-icons/fa";
import { updateTaskRepeatable } from "../actions/updateTaskRepeatable";

interface Props {
  readonly className?: string;
  readonly task: Pick<VisibleTask, "id" | "repeatable">;
  readonly completionCount: number;
}

export const UpdateTaskRepeatable = ({
  className,
  task,
  completionCount,
}: Props) => (
  <DialogForm
    trigger={
      <button
        type="button"
        title="Bearbeiten"
        className={clsx(
          "text-brand-red-500 hover:text-brand-red-300 focus-visible:text-brand-red-300 active:scale-95",
          className,
        )}
      >
        <FaPen />
      </button>
    }
    heading="Bearbeiten"
    action={updateTaskRepeatable}
    hiddenFields={[{ name: "id", value: task.id }]}
  >
    <NumberInput
      name="repeatable"
      label="Wie oft kann dieser Task insgesamt erfüllt werden?"
      hint={
        completionCount > 0
          ? `Bisher wurde er ${completionCount}× erfüllt. Trägst du diese Zahl ein, ist der Task damit erfüllt.`
          : undefined
      }
      defaultValue={task.repeatable}
      required
      min={Math.max(completionCount, 1)}
    />
  </DialogForm>
);
