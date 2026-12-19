"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  duplicateGameMfdDashboardInputSchema,
  duplicateGameMfdDashboard as duplicateGameMfdDashboardUseCase,
} from "@sam-monorepo/application";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";
import { getGameMfdDashboardPath } from "../utils/gameMfdPaths";

export const duplicateGameMfdDashboard = createUseCaseAction({
  name: "duplicateGameMfdDashboard",
  schema: duplicateGameMfdDashboardInputSchema,
  useCase: duplicateGameMfdDashboardUseCase,
  parseFormData: (formData) => ({
    source_dashboard_id: formData.get("sourceDashboardId"),
    name: formData.get("name"),
  }),
  texts: GAME_MFD_ERROR_TEXTS,
  redirect: (output) => getGameMfdDashboardPath(output.id),
});
