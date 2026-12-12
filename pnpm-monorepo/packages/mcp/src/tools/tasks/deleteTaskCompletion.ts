import {
  deleteTaskCompletion,
  deleteTaskCompletionInputSchema,
} from "@sam-monorepo/application";
import { defineTool } from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import {
  isTaskWriteToolVisible,
  taskOutputSchema,
} from "./taskOutputSchemas.js";

export const deleteTaskCompletionTool = defineTool({
  name: "delete_task_completion",
  group: ToolGroup.Tasks,
  title: "Undo a task completion",
  description:
    "Undoes a wrong completion of a task (task_completion_id from the completions of get_task): the completion no longer counts, and its new SILC rewards are deleted. A completed task that then has fewer completions than repeatable is open again, unless it is expired. Only the owner and the managers of the task (see get_task) and task;manage can undo a completion; for a task with a new_silc reward, the user also needs the permission to create new SILC. Gives the task in the format of get_task.",
  annotations: {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: false,
    openWorldHint: false,
  },
  inputSchema: deleteTaskCompletionInputSchema,
  outputSchema: taskOutputSchema,
  isVisible: isTaskWriteToolVisible,
  handler: deleteTaskCompletion,
});
