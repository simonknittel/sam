"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateExternalApp,
  updateExternalAppInputSchema,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";

export const updateExternalAppToken = createUseCaseAction({
  name: "updateExternalAppToken",
  schema: updateExternalAppInputSchema,
  useCase: updateExternalApp,
  parseFormData: (formData) => ({
    external_app_id: formData.get("externalAppId"),
    iframe: {
      token:
        formData.get("hasToken") === "true"
          ? {
              audience: formData.get("audience"),
              permission_resources: formData.getAll("permissionResources[]"),
            }
          : null,
    },
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
