"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  AccessManagersAction,
  updateAccessManagers,
  updateAccessManagersInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { TASK_ERROR_TEXTS } from "../utils/taskErrorTexts";

export const addTaskManagers = createUseCaseAction({
  name: "addTaskManagers",
  schema: updateAccessManagersInputSchema,
  useCase: updateAccessManagers,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.Task,
    item_id: formData.get("itemId"),
    action: AccessManagersAction.Add,
    role_ids: formData.getAll("managerRoleId[]"),
    citizen_ids: formData.getAll("managerCitizenId[]"),
  }),
  texts: TASK_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
