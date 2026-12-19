"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  deleteGameMfdDashboardInputSchema,
  deleteGameMfdDashboard as deleteGameMfdDashboardUseCase,
} from "@sam-monorepo/application";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";
import { GAME_MFD_DASHBOARDS_PATH } from "../utils/gameMfdPaths";

export const deleteGameMfdDashboard = createUseCaseAction({
  name: "deleteGameMfdDashboard",
  schema: deleteGameMfdDashboardInputSchema,
  useCase: deleteGameMfdDashboardUseCase,
  parseFormData: (formData) => ({
    dashboard_id: formData.get("dashboardId"),
  }),
  texts: GAME_MFD_ERROR_TEXTS,
  /** The page of the deleted dashboard no longer exists */
  redirect: () => GAME_MFD_DASHBOARDS_PATH,
});
