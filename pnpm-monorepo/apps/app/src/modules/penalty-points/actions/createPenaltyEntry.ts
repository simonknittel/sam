"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  createPenaltyEntryInputSchema,
  PenaltyEntryErrorMessage,
} from "@sam-monorepo/api-contract";
import { createPenaltyEntryRoute } from "@sam-monorepo/api-contract/routes";

export const createPenaltyEntry = createUseCaseAction({
  name: "createPenaltyEntry",
  schema: createPenaltyEntryInputSchema,
  apiRequest: (api, input) =>
    api.request(createPenaltyEntryRoute, { body: input }),
  parseFormData: (formData) => ({
    citizen_id: formData.get("citizenId"),
    points: Number(formData.get("points")),
    reason: formData.has("reason") ? formData.get("reason") : undefined,
    expires_at: formData.get("expiresAt") || undefined,
  }),
  texts: {
    [PenaltyEntryErrorMessage.CitizenDeleted]: "Der Citizen ist gelöscht.",
  },
  success: (t) => t("Common.successfullySaved"),
});
