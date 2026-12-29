"use server";

import { createUseCaseAction } from "@/modules/application";
import { setOwnGrantAdminModeInputSchema } from "@sam-monorepo/api-contract";
import { setOwnGrantAdminModeRoute } from "@sam-monorepo/api-contract/routes";
import * as z from "zod";

export const updateOAuthGrantAdminMode = createUseCaseAction({
  name: "updateOAuthGrantAdminMode",
  schema: setOwnGrantAdminModeInputSchema,
  apiRequest: (api, { grant_id, enabled }) =>
    api.request(setOwnGrantAdminModeRoute, {
      params: { grant_id },
      body: { enabled },
    }),
  parseFormData: (formData) => ({
    grant_id: formData.get("grantId"),
    enabled: z.stringbool().parse(formData.get("enabled")),
  }),
  success: (t) => t("Common.successfullySaved"),
});
