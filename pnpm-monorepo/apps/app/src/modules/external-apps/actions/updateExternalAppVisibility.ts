"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateExternalAppVisibilityInputSchema,
  updateExternalAppVisibility as updateExternalAppVisibilityUseCase,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";
import { ExternalAppVisibilityChoice } from "../utils/externalAppVisibilityChoice";

export const updateExternalAppVisibility = createUseCaseAction({
  name: "updateExternalAppVisibility",
  schema: updateExternalAppVisibilityInputSchema,
  useCase: updateExternalAppVisibilityUseCase,
  parseFormData: (formData) => ({
    external_app_id: formData.get("externalAppId"),
    everyone:
      formData.get("visibility") === ExternalAppVisibilityChoice.Everyone,
    role_ids: formData.getAll("roleId[]"),
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
