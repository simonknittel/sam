"use server";

import { createUseCaseAction } from "@/modules/application";
import { parseSettingFormData } from "@/modules/settings/utils/settingFormData";
import {
  saveHostCheckedSettingInputSchema,
  saveSetting,
} from "@sam-monorepo/application";
import { resolveSettingKey, SettingFamily } from "@sam-monorepo/domain";
import { isCatalogToolName } from "@sam-monorepo/mcp";

/**
 * Only a tool of the catalog: the registry of the settings does not know the
 * tools, thus the generic actions refuse their switches
 */
export const updateMcpToolSetting = createUseCaseAction({
  name: "updateMcpToolSetting",
  schema: saveHostCheckedSettingInputSchema.refine((input) => {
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
