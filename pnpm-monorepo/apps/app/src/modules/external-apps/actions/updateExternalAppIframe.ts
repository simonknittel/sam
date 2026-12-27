"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateExternalApp,
  updateExternalAppInputSchema,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";

/** Turns the feature on when it is off. The token has its own form. */
export const updateExternalAppIframe = createUseCaseAction({
  name: "updateExternalAppIframe",
  schema: updateExternalAppInputSchema,
  useCase: updateExternalApp,
  parseFormData: (formData) => ({
    external_app_id: formData.get("externalAppId"),
    iframe: {
      allow: formData.get("allow"),
      sandbox: formData.get("sandbox"),
      pages: JSON.parse(formData.get("pages") as string) as unknown,
    },
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
