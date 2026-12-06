"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import Modal from "@/modules/common/components/Modal";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import type { VisibleTask } from "@sam-monorepo/application";
import { TaskRewardType } from "@sam-monorepo/database/browser";
import { useState } from "react";
import { FaCheck, FaSave } from "react-icons/fa";
import { completeTask } from "../actions/completeTask";

interface Props {
  readonly className?: string;
  readonly task: Pick<VisibleTask, "id" | "rewardType" | "assignments">;
  readonly completionCount: number;
}

export const CompleteTask = ({ className, task, completionCount }: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const { formAction } = useAction(completeTask, {
    onSuccess: () => setIsOpen(false),
  });

  const handleClick = () => {
    setIsOpen(true);
  };

  const handleRequestClose = () => {
    setIsOpen(false);
  };

  return (
    <>
      <Button2
        variant={Button2Variant.Secondary}
        onClick={handleClick}
        className={className}
      >
        Erfüllung bestätigen <FaCheck />
      </Button2>

      <Modal
        isOpen={isOpen}
        onRequestClose={handleRequestClose}
        className="w-120"
        heading={<h2>Erfüllung bestätigen</h2>}
      >
        <form action={formAction}>
          <input type="hidden" name="id" value={task.id} />
          {/* A second submit of the same form then fails */}
          <input
            type="hidden"
            name="expectedCompletionCount"
            value={completionCount}
          />

          <CitizenInput
            name="completionistId"
            multiple
            autoFocus
            defaultValue={task.assignments.map(
              (assignment) => assignment.citizenId,
            )}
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

          <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
            Speichern
          </SubmitButton>
        </form>
      </Modal>
    </>
  );
};
