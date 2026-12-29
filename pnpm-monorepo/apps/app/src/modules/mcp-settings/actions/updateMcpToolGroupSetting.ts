"use server";

import { createUseCaseAction } from "@/modules/application";
import { setOwnGrantToolGroupInputSchema } from "@sam-monorepo/api-contract";
import { setOwnGrantToolGroupRoute } from "@sam-monorepo/api-contract/routes";
import * as z from "zod";

export const updateMcpToolGroupSetting = createUseCaseAction({
  name: "updateMcpToolGroupSetting",
  schema: setOwnGrantToolGroupInputSchema,
  apiRequest: (api, { grant_id, tool_group, enabled }) =>
    api.request(setOwnGrantToolGroupRoute, {
      params: { grant_id, tool_group },
      body: { enabled },
    }),
  parseFormData: (formData) => ({
    grant_id: formData.get("grantId"),
    tool_group: formData.get("toolGroup"),
    enabled: z.stringbool().parse(formData.get("enabled")),
  }),
  success: (t) => t("Common.successfullySaved"),
});
