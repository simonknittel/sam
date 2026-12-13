"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  AccessManagersAction,
  updateAccessManagers,
  updateAccessManagersInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { TASK_ERROR_TEXTS } from "../utils/taskErrorTexts";

const toIds = (value: FormDataEntryValue | null) => (value ? [value] : []);

export const removeTaskManager = createUseCaseAction({
  name: "removeTaskManager",
  schema: updateAccessManagersInputSchema,
  useCase: updateAccessManagers,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.Task,
    item_id: formData.get("itemId"),
    action: AccessManagersAction.Remove,
    role_ids: toIds(formData.get("roleId")),
    citizen_ids: toIds(formData.get("citizenId")),
  }),
  texts: TASK_ERROR_TEXTS,
  success: (t) => t("Common.successfullyDeleted"),
});
