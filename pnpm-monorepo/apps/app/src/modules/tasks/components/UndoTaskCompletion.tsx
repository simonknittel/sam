"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { ConfirmActionButton } from "@/modules/common/components/ConfirmActionButton";
import { TaskRewardType } from "@sam-monorepo/database/browser";
import { FaUndo } from "react-icons/fa";
import { deleteTaskCompletion } from "../actions/deleteTaskCompletion";

interface Props {
  readonly className?: string;
  readonly completionId: string;
  readonly rewardType: TaskRewardType;
}

export const UndoTaskCompletion = ({
  className,
  completionId,
  rewardType,
}: Props) => {
  return (
    <ConfirmActionButton
      className={className}
      action={deleteTaskCompletion}
      hiddenFields={[{ name: "id", value: completionId }]}
      trigger={(isPending) => (
        <Button2
          type="submit"
          variant={Button2Variant.IconOnly}
          disabled={isPending}
          tooltip="Erfüllung zurücknehmen"
        >
          {isPending ? <AsciiSpinner /> : <FaUndo />}
        </Button2>
      )}
      title="Erfüllung zurücknehmen?"
      description={
        rewardType === TaskRewardType.NEW_SILC
          ? "Die Erfüllung zählt danach nicht mehr, und die SILC, die dafür vergeben wurden, werden wieder abgezogen."
          : "Die Erfüllung zählt danach nicht mehr. Um eine bereits übergebene Belohnung musst du dich selbst kümmern."
      }
      confirmLabel="Zurücknehmen"
    />
  );
};
