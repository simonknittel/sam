"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateExternalApp,
  updateExternalAppInputSchema,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";

export const turnOffExternalAppIframe = createUseCaseAction({
  name: "turnOffExternalAppIframe",
  schema: updateExternalAppInputSchema,
  useCase: updateExternalApp,
  parseFormData: (formData) => ({
    external_app_id: formData.get("externalAppId"),
    iframe: null,
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
