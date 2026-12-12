import {
  completeTask,
  completeTaskInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  isTaskWriteToolVisible,
  taskOutputSchema,
} from "./taskOutputSchemas.js";

export const completeTaskTool = defineTool({
  name: "complete_task",
  group: ToolGroup.Tasks,
  title: "Complete a task",
  description:
    "Records a completion of an open task (task_id from list_tasks or get_task) and gives the reward to each citizen of completionist_ids: a new_silc reward is new SILC. A repeatable task stays open until it has `repeatable` completions; until then, the completionists of a public task lose their assignment. Only the owner and the managers of the task (see get_task) and task;manage can complete it; an assignee can complete a task for its assignees when the task permits it. The receivers of SILC and the owner and the managers of the task are notified. Gives the task in the format of get_task.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: completeTaskInputSchema,
  outputSchema: taskOutputSchema,
  isVisible: isTaskWriteToolVisible,
  handler: completeTask,
});
