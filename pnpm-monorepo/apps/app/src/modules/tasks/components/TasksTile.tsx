import { CursorPaginationControls } from "@/modules/common/CursorPagination/CursorPaginationControls";
import { EmptyState } from "@/modules/common/components/EmptyState";
import { Tile } from "@/modules/common/components/Tile";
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
  const filters = await taskListFilters.load(searchParams);
  const { status, accepted, managed_by, cursor, direction } = filters;

  const { tasks, newTaskIds, nextCursor, prevCursor } = await getTasks(
    status,
    accepted,
    managed_by,
    cursor,
    direction,
  );

  if (tasks.length <= 0)
    return (
      <Tile className={className}>
        <EmptyState
          activeFilters={taskListFilters.getActiveFilters(filters)}
          filteredMessage="Keine Tasks für diese Filter."
        >
          Keine Tasks gefunden
        </EmptyState>
      </Tile>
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
