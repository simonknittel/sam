"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateExternalAppTeamInputSchema,
  updateExternalAppTeam as updateExternalAppTeamUseCase,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";

export const updateExternalAppTeam = createUseCaseAction({
  name: "updateExternalAppTeam",
  schema: updateExternalAppTeamInputSchema,
  useCase: updateExternalAppTeamUseCase,
  parseFormData: (formData) => ({
    external_app_id: formData.get("externalAppId"),
    citizen_ids: formData.getAll("citizenId[]"),
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
