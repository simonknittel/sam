"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { NumberInput } from "@/modules/common/components/form/NumberInput";
import Modal from "@/modules/common/components/Modal";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import type { VisibleTask } from "@sam-monorepo/application";
import clsx from "clsx";
import { useState } from "react";
import { FaPen, FaSave } from "react-icons/fa";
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
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const { formAction, getDefaultValueWithFallback } = useAction(
    updateTaskRepeatable,
    {
      onSuccess: () => setIsOpen(false),
    },
  );

  const handleClick = () => {
    setIsOpen(true);
  };

  const handleRequestClose = () => {
    setIsOpen(false);
  };

  return (
    <>
      <button
        onClick={handleClick}
        type="button"
        title="Bearbeiten"
        className={clsx(
          "text-brand-red-500 hover:text-brand-red-300 focus-visible:text-brand-red-300 active:scale-95",
          className,
        )}
      >
        <FaPen />
      </button>

      <Modal
        isOpen={isOpen}
        onRequestClose={handleRequestClose}
        className="w-120"
        heading={<h2>Bearbeiten</h2>}
      >
        <form action={formAction}>
          <input type="hidden" name="id" value={task.id} />

          <NumberInput
            name="repeatable"
            label="Wie oft kann dieser Task insgesamt erfüllt werden?"
            hint={
              completionCount > 0
                ? `Bisher wurde er ${completionCount}× erfüllt. Trägst du diese Zahl ein, ist der Task damit erfüllt.`
                : undefined
            }
            defaultValue={getDefaultValueWithFallback(
              "repeatable",
              task.repeatable,
            )}
            required
            min={Math.max(completionCount, 1)}
          />

          <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
            Speichern
          </SubmitButton>
        </form>
      </Modal>
    </>
  );
};
