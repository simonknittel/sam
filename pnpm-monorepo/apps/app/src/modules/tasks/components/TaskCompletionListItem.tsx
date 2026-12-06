import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { formatDate } from "@/modules/common/utils/formatDate";
import type { VisibleTask } from "@sam-monorepo/application";
import type { TaskRewardType } from "@sam-monorepo/database/browser";
import clsx from "clsx";
import { UndoTaskCompletion } from "./UndoTaskCompletion";

interface Props {
  readonly className?: string;
  readonly completion: VisibleTask["completions"][number];
  readonly rewardType: TaskRewardType;
  readonly isUndoAllowed: boolean;
}

export const TaskCompletionListItem = ({
  className,
  completion,
  rewardType,
  isUndoAllowed,
}: Props) => {
  return (
    <li
      className={clsx(
        "flex items-start gap-2 rounded-secondary bg-white/5 px-3 py-2",
        className,
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-sm text-neutral-400">
          <time dateTime={completion.createdAt.toISOString()}>
            {formatDate(completion.createdAt)}
          </time>{" "}
          · bestätigt von <CitizenLink citizen={completion.createdBy} />
        </p>

        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {completion.completionists.map((completionist) => (
            <li
              key={completionist.citizen.id}
              className="min-w-0 wrap-break-word"
            >
              <CitizenLink citizen={completionist.citizen} />
            </li>
          ))}
        </ul>
      </div>

      {isUndoAllowed && (
        <UndoTaskCompletion
          completionId={completion.id}
          rewardType={rewardType}
          className="flex-none"
        />
      )}
    </li>
  );
};
