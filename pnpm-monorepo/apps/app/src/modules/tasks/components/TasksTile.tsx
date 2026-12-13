import { CursorPaginationControls } from "@/modules/common/CursorPagination/CursorPaginationControls";
import clsx from "clsx";
import { type SearchParams } from "nuqs/server";
import { getTasks } from "../queries/getTasks";
import { taskListFilters } from "../utils/taskListFilters";
import { Task } from "./Task";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const TasksTile = async ({ className, searchParams }: Props) => {
  const { status, accepted, managed_by, cursor, direction } =
    await taskListFilters.load(searchParams);

  const { tasks, newTaskIds, nextCursor, prevCursor } = await getTasks(
    status,
    accepted,
    managed_by,
    cursor,
    direction,
  );

  if (tasks.length <= 0)
    return (
      <section className={clsx(className)}>
        <div className="rounded-primary bg-secondary p-4 text-center">
          <p>Keine Tasks gefunden</p>
        </div>
      </section>
    );

  return (
    <section className={clsx("flex flex-col gap-px", className)}>
      {tasks.map((task) => (
        <Task key={task.id} task={task} isNew={newTaskIds.has(task.id)} />
      ))}

      <CursorPaginationControls
        nextCursor={nextCursor}
        prevCursor={prevCursor}
        className="mt-4"
      />
    </section>
  );
};
