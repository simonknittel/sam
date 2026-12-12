"use server";

import { ActionRefresh, createUseCaseAction } from "@/modules/application";
import {
  transferAccessOwner,
  transferAccessOwnerInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { TASK_ERROR_TEXTS } from "../utils/taskErrorTexts";

export const transferTaskOwnership = createUseCaseAction({
  name: "transferTaskOwnership",
  schema: transferAccessOwnerInputSchema,
  useCase: transferAccessOwner,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.Task,
    item_id: formData.get("itemId"),
    new_owner_id: formData.get("newOwnerId"),
  }),
  texts: TASK_ERROR_TEXTS,
  /**
   * Also without a change: possibly a different tab or user transferred
   * the task before, and the page must show it.
   */
  refresh: ActionRefresh.Always,
  success: (t) => t("Common.successfullySaved"),
});
