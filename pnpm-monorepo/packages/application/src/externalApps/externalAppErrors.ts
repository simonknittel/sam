export enum ExternalAppErrorMessage {
  /** A `NotFoundError` */
  NotFound = "The external app does not exist",
  /** A `ForbiddenError` */
  NotEditable = "The user cannot change the external app",
  /** A `ForbiddenError` */
  OnlyDescriptionEditable = "The team of an external app can change only its description and its image",
  /** A `ValidationError` */
  NameOrSlugTaken = "An external app with this name or slug exists already",
  /** A `ValidationError` */
  UrlOfSam = "The URL of a page cannot be a URL of SAM",
  /** A `ValidationError` */
  PagesMissing = "Give the pages to turn on the iframe",
  /** A `ValidationError` */
  GrantNotAllowed = "Everyone and roles can only open an external app, and citizens can only be in its team",
}
