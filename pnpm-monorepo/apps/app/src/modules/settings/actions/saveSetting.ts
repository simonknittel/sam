"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  saveSettingInputSchema,
  saveSetting as saveSettingUseCase,
} from "@sam-monorepo/application";
import { parseSettingFormData } from "../utils/settingFormData";

/** See `parseSettingFormData()` for the inputs of the form */
export const saveSetting = createUseCaseAction({
  name: "saveSetting",
  schema: saveSettingInputSchema,
  useCase: saveSettingUseCase,
  parseFormData: parseSettingFormData,
  refresh: (output) => output.changed,
  success: (t) => t("Common.successfullySaved"),
});
