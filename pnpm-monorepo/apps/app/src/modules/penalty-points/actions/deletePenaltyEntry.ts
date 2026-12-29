"use server";

import { createUseCaseAction } from "@/modules/application";
import { deletePenaltyEntryInputSchema } from "@sam-monorepo/api-contract";
import { deletePenaltyEntryRoute } from "@sam-monorepo/api-contract/routes";

export const deletePenaltyEntry = createUseCaseAction({
  name: "deletePenaltyEntry",
  schema: deletePenaltyEntryInputSchema,
  apiRequest: (api, input) =>
    api.request(deletePenaltyEntryRoute, { params: input }),
  parseFormData: (formData) => ({
    penalty_entry_id: formData.get("id"),
  }),
  success: (t) => t("Common.successfullyDeleted"),
});
