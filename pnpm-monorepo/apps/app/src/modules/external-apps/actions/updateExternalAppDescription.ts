"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateExternalApp,
  updateExternalAppInputSchema,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";

/** The only text that the team can change */
export const updateExternalAppDescription = createUseCaseAction({
  name: "updateExternalAppDescription",
  schema: updateExternalAppInputSchema,
  useCase: updateExternalApp,
  parseFormData: (formData) => ({
    external_app_id: formData.get("externalAppId"),
    description: formData.get("description"),
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
