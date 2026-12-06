import { Tile } from "@/modules/common/components/Tile";
import type { VisibleTask } from "@sam-monorepo/application";
import { TaskCompletionListItem } from "./TaskCompletionListItem";

interface Props {
  readonly className?: string;
  readonly task: Pick<VisibleTask, "completions" | "repeatable" | "rewardType">;
  readonly isUndoAllowed: boolean;
}

/** The newest completion comes first (see `TASK_DETAILS_SELECT`) */
export const TaskCompletions = ({ className, task, isUndoAllowed }: Props) => {
  if (task.completions.length <= 0) return null;

  return (
    <Tile
      heading={`Erfüllungen · ${task.completions.length} / ${task.repeatable}`}
      className={className}
      /** A long list scrolls, like the list of the participants */
      childrenClassName="max-h-96 overflow-y-auto overscroll-contain"
    >
      <ul className="flex flex-col gap-1">
        {task.completions.map((completion) => (
          <TaskCompletionListItem
            key={completion.id}
            completion={completion}
            rewardType={task.rewardType}
            isUndoAllowed={isUndoAllowed}
          />
        ))}
      </ul>
    </Tile>
  );
};
