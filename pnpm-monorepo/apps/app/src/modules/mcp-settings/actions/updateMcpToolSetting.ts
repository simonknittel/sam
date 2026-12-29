"use server";

import { createUseCaseAction } from "@/modules/application";
import { setOwnGrantToolInputSchema } from "@sam-monorepo/api-contract";
import { setOwnGrantToolRoute } from "@sam-monorepo/api-contract/routes";
import * as z from "zod";

export const updateMcpToolSetting = createUseCaseAction({
  name: "updateMcpToolSetting",
  schema: setOwnGrantToolInputSchema,
  apiRequest: (api, { grant_id, tool_name, enabled }) =>
    api.request(setOwnGrantToolRoute, {
      params: { grant_id, tool_name },
      body: { enabled },
    }),
  parseFormData: (formData) => ({
    grant_id: formData.get("grantId"),
    tool_name: formData.get("toolName"),
    enabled: z.stringbool().parse(formData.get("enabled")),
  }),
  success: (t) => t("Common.successfullySaved"),
});
