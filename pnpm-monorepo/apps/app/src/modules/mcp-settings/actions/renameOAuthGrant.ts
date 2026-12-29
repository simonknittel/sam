"use server";

import { createUseCaseAction } from "@/modules/application";
import { renameOwnGrantInputSchema } from "@sam-monorepo/api-contract";
import { renameOwnGrantRoute } from "@sam-monorepo/api-contract/routes";

export const renameOAuthGrant = createUseCaseAction({
  name: "renameOAuthGrant",
  schema: renameOwnGrantInputSchema,
  apiRequest: (api, { grant_id, custom_name }) =>
    api.request(renameOwnGrantRoute, {
      params: { grant_id },
      body: { custom_name },
    }),
  parseFormData: (formData) => ({
    grant_id: formData.get("grantId"),
    custom_name: formData.get("customName"),
  }),
  success: (t) => t("Common.successfullySaved"),
});
