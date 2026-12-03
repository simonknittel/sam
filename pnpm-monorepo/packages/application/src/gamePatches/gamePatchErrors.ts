export enum GamePatchErrorMessage {
  /** A `NotFoundError` */
  NotFound = "The game patch does not exist",
  /** A `ValidationError` */
  VersionTaken = "A game patch with this version exists already",
}
