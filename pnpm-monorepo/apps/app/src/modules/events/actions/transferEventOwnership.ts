"use server";

import { ActionRefresh, createUseCaseAction } from "@/modules/application";
import {
  transferAccessOwner,
  transferAccessOwnerInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { EVENT_ERROR_TEXTS } from "../utils/eventErrorTexts";

export const transferEventOwnership = createUseCaseAction({
  name: "transferEventOwnership",
  schema: transferAccessOwnerInputSchema,
  useCase: transferAccessOwner,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.Event,
    item_id: formData.get("itemId"),
    new_owner_id: formData.get("newOwnerId"),
  }),
  texts: EVENT_ERROR_TEXTS,
  /**
   * Also without a change: possibly a different tab or user transferred
   * the event before, and the page must show it.
   */
  refresh: ActionRefresh.Always,
  success: (t) => t("Common.successfullySaved"),
});
