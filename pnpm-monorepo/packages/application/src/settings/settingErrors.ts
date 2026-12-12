export enum SettingErrorMessage {
  /** A `ValidationError` */
  KeysOfDifferentScopes = "The keys belong to different scopes",
  /** A `ValidationError` */
  GrantOfWrongScope = "Only a setting of a connected AI client has a grant",
  /** A `ValidationError` */
  GrantMissing = "A setting of a connected AI client needs its grant",
  /** A `NotFoundError` */
  GrantNotFound = "The grant does not exist",
  /** A `NotFoundError`: an id in the value names no row */
  UnknownReference = "A row of the value does not exist",
}
