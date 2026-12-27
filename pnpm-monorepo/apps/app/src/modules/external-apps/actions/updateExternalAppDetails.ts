"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateExternalApp,
  updateExternalAppInputSchema,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";

/** The form sends only the fields that the user changed */
export const updateExternalAppDetails = createUseCaseAction({
  name: "updateExternalAppDetails",
  schema: updateExternalAppInputSchema,
  useCase: updateExternalApp,
  parseFormData: (formData) => ({
    ...(JSON.parse(formData.get("changes") as string) as object),
    external_app_id: formData.get("externalAppId"),
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
