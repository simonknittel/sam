"use server";

import { ActionRefresh, createUseCaseAction } from "@/modules/application";
import {
  transferAccessOwner,
  transferAccessOwnerInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";

export const transferGameMfdDashboardOwnership = createUseCaseAction({
  name: "transferGameMfdDashboardOwnership",
  schema: transferAccessOwnerInputSchema,
  useCase: transferAccessOwner,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.GameMfdDashboard,
    item_id: formData.get("itemId"),
    new_owner_id: formData.get("newOwnerId"),
  }),
  texts: GAME_MFD_ERROR_TEXTS,
  /**
   * Also without a change: possibly a different tab or user transferred
   * the dashboard before, and the page must show it.
   */
  refresh: ActionRefresh.Always,
  success: (t) => t("Common.successfullySaved"),
});
