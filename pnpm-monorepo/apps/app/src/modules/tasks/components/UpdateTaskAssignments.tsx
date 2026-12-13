"use client";

import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import Button from "@/modules/common/components/Button";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { NumberInput } from "@/modules/common/components/form/NumberInput";
import type { VisibleTask } from "@sam-monorepo/application";
import clsx from "clsx";
import { FaPen } from "react-icons/fa";
import { updateTaskAssignments } from "../actions/updateTaskAssignments";

interface Props {
  readonly className?: string;
  readonly task: Pick<VisibleTask, "id" | "assignmentLimit" | "assignments">;
}

export const UpdateTaskAssignments = ({ className, task }: Props) => (
  <DialogForm
    trigger={
      <Button
        variant="tertiary"
        className={clsx("h-auto", className)}
        title="Zuordnung bearbeiten"
      >
        <FaPen />
      </Button>
    }
    heading="Zuordnung bearbeiten"
    action={updateTaskAssignments}
    hiddenFields={[{ name: "id", value: task.id }]}
  >
    <NumberInput
      name="assignmentLimit"
      label="Von wie vielen Citizen kann der Task angenommen werden?"
      hint="optional"
      defaultValue={task.assignmentLimit || undefined}
      min={0}
    />

    <CitizenInput
      name="assignedToId"
      multiple
      autoFocus
      defaultValue={task.assignments.map((assignment) => assignment.citizenId)}
      className="mt-4"
    />
  </DialogForm>
);
