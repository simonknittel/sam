import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { canChooseCitizens } from "@/modules/citizen/utils/canChooseCitizens";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { MarkAsReadOnMount } from "@/modules/read-markers/components/MarkAsReadOnMount";
import { TaskDetail } from "@/modules/tasks/components/TaskDetail";
import { getTaskById } from "@/modules/tasks/queries/getTaskById";
import { getTaskAccess } from "@/modules/tasks/utils/getTaskAccess";
import {
  isAllowedToDeleteTask,
  isAllowedToManageTask,
  isAllowedToUndoTaskCompletion,
} from "@/modules/tasks/utils/isAllowedToTask";
import { isTaskUpdatable } from "@/modules/tasks/utils/isTaskUpdatable";
import { getTaskStatus } from "@sam-monorepo/application";
import { AppId, ReadMarkerSubject } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/tasks/[id]">) => {
    const task = await getTaskById((await props.params).id);
    if (!task) notFound();

    return {
      title: task.title,
    };
  },
);

export default async function Page({ params }: PageProps<"/app/tasks/[id]">) {
  const authentication = await authorizeAppPage(AppId.Tasks, "/app/tasks/[id]");

  const task = await getTaskById((await params).id);
  if (!task) notFound();
  const access = await getTaskAccess(task);

  return (
    <>
      <TaskDetail
        task={task}
        status={getTaskStatus(task, new Date())}
        currentCitizenId={authentication.session.entity?.id ?? null}
        isAllowedToManageTask={await isAllowedToManageTask(task)}
        isAllowedToDeleteTask={await isAllowedToDeleteTask(task)}
        isAllowedToUndoTaskCompletion={await isAllowedToUndoTaskCompletion(
          task,
        )}
        isAllowedToChangeManagers={access.canChangeAccess}
        isAllowedToTransferOwner={
          access.canTransferOwner && (await canChooseCitizens())
        }
        isTaskUpdatable={isTaskUpdatable(task)}
      />

      <MarkAsReadOnMount subject={ReadMarkerSubject.Task} subjectId={task.id} />
    </>
  );
}
