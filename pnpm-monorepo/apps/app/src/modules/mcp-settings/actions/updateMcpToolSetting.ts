"use server";

import { createUseCaseAction } from "@/modules/application";
import { parseSettingFormData } from "@/modules/settings/utils/settingFormData";
import { saveSetting, saveSettingInputSchema } from "@sam-monorepo/application";
import { resolveSettingKey, SettingFamily } from "@sam-monorepo/domain";
import { isCatalogToolName } from "@sam-monorepo/mcp";

/** Only a tool of the catalog: the registry of the settings does not know it */
export const updateMcpToolSetting = createUseCaseAction({
  name: "updateMcpToolSetting",
  schema: saveSettingInputSchema.refine((input) => {
    const resolved = resolveSettingKey(input.key);

    return (
      resolved?.family === SettingFamily.McpTool &&
      isCatalogToolName(resolved.member)
    );
  }),
  useCase: saveSetting,
  parseFormData: parseSettingFormData,
  success: (t) => t("Common.successfullySaved"),
});
