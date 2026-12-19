export const GAME_MFD_PATH = "/app/game-mfd";

export const getGameMfdDashboardPath = (dashboardId: string) =>
  `${GAME_MFD_PATH}/${dashboardId}`;
