"use server";

import { ActionRefresh, createUseCaseAction } from "@/modules/application";
import {
  transferAccessOwner,
  transferAccessOwnerInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { EVENT_TEMPLATE_ERROR_TEXTS } from "../utils/eventTemplateErrorTexts";

export const transferEventTemplateOwnership = createUseCaseAction({
  name: "transferEventTemplateOwnership",
  schema: transferAccessOwnerInputSchema,
  useCase: transferAccessOwner,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.EventTemplate,
    item_id: formData.get("templateId"),
    new_owner_id: formData.get("newOwnerId"),
  }),
  texts: EVENT_TEMPLATE_ERROR_TEXTS,
  /**
   * Also without a change: possibly a different tab or user transferred
   * the template before, and the page must show it.
   */
  refresh: ActionRefresh.Always,
  success: (t) => t("Common.successfullySaved"),
});
