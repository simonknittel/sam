"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  saveSettingSwitchesInputSchema,
  saveSettingSwitches as saveSettingSwitchesUseCase,
} from "@sam-monorepo/application";
import { parseSettingSwitchesFormData } from "../utils/settingFormData";

/** See `SettingSwitch` for the inputs of the form */
export const saveSettingSwitches = createUseCaseAction({
  name: "saveSettingSwitches",
  schema: saveSettingSwitchesInputSchema,
  useCase: saveSettingSwitchesUseCase,
  parseFormData: parseSettingSwitchesFormData,
  refresh: (output) => output.changed_keys.length > 0,
  success: (t) => t("Common.successfullySaved"),
});
