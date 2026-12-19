"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateGameMfdDashboardInputSchema,
  updateGameMfdDashboard as updateGameMfdDashboardUseCase,
} from "@sam-monorepo/application";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";
import { parseGameMfdDashboardFormData } from "../utils/gameMfdFormData";

export const updateGameMfdDashboard = createUseCaseAction({
  name: "updateGameMfdDashboard",
  schema: updateGameMfdDashboardInputSchema,
  useCase: updateGameMfdDashboardUseCase,
  parseFormData: (formData) => ({
    ...parseGameMfdDashboardFormData(formData),
    dashboard_id: formData.get("dashboardId"),
    expected_updated_at: formData.get("expectedUpdatedAt"),
  }),
  texts: GAME_MFD_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
  /** The editor sends it with its next save */
  responseFields: (output) => ({ updatedAt: output.updatedAt.toISOString() }),
});
