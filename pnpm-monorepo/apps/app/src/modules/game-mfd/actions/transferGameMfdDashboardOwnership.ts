"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  transferAccessOwner,
  transferAccessOwnerInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";
import { GAME_MFD_DASHBOARDS_PATH } from "../utils/gameMfdPaths";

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
  /** The previous owner possibly cannot see the dashboard any more */
  redirect: () => GAME_MFD_DASHBOARDS_PATH,
});
