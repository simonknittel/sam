"use client";

import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import type { VisibleTask } from "@sam-monorepo/application";
import { TaskRewardType } from "@sam-monorepo/database/browser";
import { FaCheck } from "react-icons/fa";
import { completeTask } from "../actions/completeTask";

interface Props {
  readonly className?: string;
  readonly task: Pick<VisibleTask, "id" | "rewardType" | "assignments">;
  readonly completionCount: number;
}

export const CompleteTask = ({ className, task, completionCount }: Props) => (
  <DialogForm
    trigger={
      <Button2 variant={Button2Variant.Secondary} className={className}>
        Erfüllung bestätigen <FaCheck />
      </Button2>
    }
    heading="Erfüllung bestätigen"
    action={completeTask}
    hiddenFields={[
      { name: "id", value: task.id },
      // A second submit of the same form then fails
      { name: "expectedCompletionCount", value: String(completionCount) },
    ]}
  >
    <CitizenInput
      name="completionistId"
      multiple
      autoFocus
      defaultValue={task.assignments.map((assignment) => assignment.citizenId)}
    />

    {task.rewardType === TaskRewardType.TEXT && (
      <p className="mt-4">
        Bitte denke daran den Citizen ihre Belohnung zu geben.
      </p>
    )}
    {task.rewardType === TaskRewardType.NEW_SILC && (
      <p className="mt-4">
        Die ausgewählten Citizens bekommen ihre SILC automatisch.
      </p>
    )}
  </DialogForm>
);
