"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  deleteTaskCompletionInputSchema,
  deleteTaskCompletion as deleteTaskCompletionUseCase,
} from "@sam-monorepo/application";
import { TASK_ERROR_TEXTS } from "../utils/taskErrorTexts";

export const deleteTaskCompletion = createUseCaseAction({
  name: "deleteTaskCompletion",
  schema: deleteTaskCompletionInputSchema,
  useCase: deleteTaskCompletionUseCase,
  parseFormData: (formData) => ({ task_completion_id: formData.get("id") }),
  texts: TASK_ERROR_TEXTS,
  success: () => "Erfüllung zurückgenommen",
});
