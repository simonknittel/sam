/** The id of the dashboard that this browser opened last, as JSON */
export const LAST_DASHBOARD_STORAGE_KEY = "game_mfd_last_dashboard_id";

/** Undefined when the last dashboard is not one of the given dashboards */
export const findLastDashboardId = (dashboardIds: readonly string[]) => {
  const storedText = localStorage.getItem(LAST_DASHBOARD_STORAGE_KEY);

  return dashboardIds.find(
    (dashboardId) => JSON.stringify(dashboardId) === storedText,
  );
};
