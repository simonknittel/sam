"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  AccessManagersAction,
  updateAccessManagers,
  updateAccessManagersInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { EVENT_ERROR_TEXTS } from "../utils/eventErrorTexts";

export const addEventManagers = createUseCaseAction({
  name: "addEventManagers",
  schema: updateAccessManagersInputSchema,
  useCase: updateAccessManagers,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.Event,
    item_id: formData.get("itemId"),
    action: AccessManagersAction.Add,
    role_ids: formData.getAll("managerRoleId[]"),
    citizen_ids: formData.getAll("managerCitizenId[]"),
  }),
  texts: EVENT_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
