"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  AccessManagersAction,
  updateAccessManagers,
  updateAccessManagersInputSchema,
} from "@sam-monorepo/application";
import { AccessItemKind } from "@sam-monorepo/domain";
import { EVENT_ERROR_TEXTS } from "../utils/eventErrorTexts";

const toIds = (value: FormDataEntryValue | null) => (value ? [value] : []);

export const removeEventManager = createUseCaseAction({
  name: "removeEventManager",
  schema: updateAccessManagersInputSchema,
  useCase: updateAccessManagers,
  parseFormData: (formData) => ({
    item_kind: AccessItemKind.Event,
    item_id: formData.get("itemId"),
    action: AccessManagersAction.Remove,
    role_ids: toIds(formData.get("roleId")),
    citizen_ids: toIds(formData.get("citizenId")),
  }),
  texts: EVENT_ERROR_TEXTS,
  success: (t) => t("Common.successfullyDeleted"),
});
