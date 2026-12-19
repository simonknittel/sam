"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateGameMfdDashboardInputSchema,
  updateGameMfdDashboard as updateGameMfdDashboardUseCase,
} from "@sam-monorepo/application";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";

export const updateGameMfdDashboard = createUseCaseAction({
  name: "updateGameMfdDashboard",
  schema: updateGameMfdDashboardInputSchema,
  useCase: updateGameMfdDashboardUseCase,
  parseFormData: (formData) => ({
    dashboard_id: formData.get("dashboardId"),
    expected_updated_at: formData.get("expectedUpdatedAt"),
    name: formData.get("name"),
    accent_color: formData.get("accentColor"),
    spacing: formData.get("spacing"),
    document: JSON.parse(formData.get("document") as string) as unknown,
  }),
  texts: GAME_MFD_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
