"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  createGameMfdDashboardInputSchema,
  createGameMfdDashboard as createGameMfdDashboardUseCase,
} from "@sam-monorepo/application";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";
import { parseGameMfdDashboardFormData } from "../utils/gameMfdFormData";
import { getGameMfdDashboardPath } from "../utils/gameMfdPaths";

export const createGameMfdDashboard = createUseCaseAction({
  name: "createGameMfdDashboard",
  schema: createGameMfdDashboardInputSchema,
  useCase: createGameMfdDashboardUseCase,
  parseFormData: parseGameMfdDashboardFormData,
  texts: GAME_MFD_ERROR_TEXTS,
  redirect: (output) => getGameMfdDashboardPath(output.id),
});
