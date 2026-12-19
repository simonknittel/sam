"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  createGameMfdDashboardInputSchema,
  createGameMfdDashboard as createGameMfdDashboardUseCase,
} from "@sam-monorepo/application";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";
import { getGameMfdDashboardPath } from "../utils/gameMfdPaths";

export const createGameMfdDashboard = createUseCaseAction({
  name: "createGameMfdDashboard",
  schema: createGameMfdDashboardInputSchema,
  useCase: createGameMfdDashboardUseCase,
  parseFormData: (formData) => ({
    name: formData.get("name"),
    template_id: formData.get("templateId"),
  }),
  texts: GAME_MFD_ERROR_TEXTS,
  redirect: (output) => getGameMfdDashboardPath(output.id),
});
