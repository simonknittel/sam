/** Opens the last dashboard of the browser, or the list without one */
export const GAME_MFD_PATH = "/app/game-mfd";

/** Always the list */
export const GAME_MFD_DASHBOARDS_PATH = `${GAME_MFD_PATH}/dashboards`;

export const getGameMfdDashboardPath = (dashboardId: string) =>
  `${GAME_MFD_PATH}/${dashboardId}`;

export const getGameMfdDashboardEditPath = (dashboardId: string) =>
  `${getGameMfdDashboardPath(dashboardId)}/edit`;

export const getGameMfdDashboardSharingPath = (dashboardId: string) =>
  `${getGameMfdDashboardPath(dashboardId)}/sharing`;
