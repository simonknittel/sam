"use server";

import { createUseCaseAction } from "@/modules/application";
import { revokeOwnGrantInputSchema } from "@sam-monorepo/api-contract";
import { revokeOwnGrantRoute } from "@sam-monorepo/api-contract/routes";

export const revokeOAuthGrant = createUseCaseAction({
  name: "revokeOAuthGrant",
  schema: revokeOwnGrantInputSchema,
  apiRequest: (api, input) =>
    api.request(revokeOwnGrantRoute, { params: input }),
  parseFormData: (formData) => ({ grant_id: formData.get("grantId") }),
  success: (t) => t("Common.successfullyDeleted"),
});
