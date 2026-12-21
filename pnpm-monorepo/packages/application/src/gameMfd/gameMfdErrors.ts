export enum GameMfdErrorMessage {
  /**
   * A `NotFoundError`: the dashboard does not exist, is deleted, or the actor
   * cannot see it
   */
  DashboardNotFound = "The Game MFD dashboard does not exist",
  /** A `ConflictError`: the dashboard changed after the editor read it */
  DashboardChanged = "The Game MFD dashboard changed in the meantime",
  /** A `ConflictError` */
  TooManyDashboards = "The citizen owns the maximum number of Game MFD dashboards",
  /** A `ConflictError` of the transfer of the owner */
  NewOwnerHasTooManyDashboards = "The new owner owns the maximum number of Game MFD dashboards",
  /**
   * A `ValidationError`: a new or changed widget has an unknown type,
   * settings or a size that its type does not allow, or a new selected
   * citizen that does not exist
   */
  WidgetNotAllowed = "A widget of the Game MFD dashboard is not valid",
}
