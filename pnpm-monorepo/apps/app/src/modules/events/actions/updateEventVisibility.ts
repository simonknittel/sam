"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateEventVisibilityInputSchema,
  updateEventVisibility as updateEventVisibilityUseCase,
} from "@sam-monorepo/application";
import { EVENT_ERROR_TEXTS } from "../utils/eventErrorTexts";

export const updateEventVisibility = createUseCaseAction({
  name: "updateEventVisibility",
  schema: updateEventVisibilityInputSchema,
  useCase: updateEventVisibilityUseCase,
  parseFormData: (formData) => ({
    event_id: formData.get("eventId"),
    visibility: formData.get("visibility"),
    visibility_role_ids: formData.getAll("visibilityRole[]"),
  }),
  texts: EVENT_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
