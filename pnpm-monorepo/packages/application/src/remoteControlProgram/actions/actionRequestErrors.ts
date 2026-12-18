/**
 * The messages of the typed errors of the action requests. A refusal of the
 * remote access layer is not an error: it is the result `refused` of the
 * request (see `requestGameAction()`). The errors of the permissions are in
 * `RemoteControlProgramErrorMessage`.
 */
export enum ActionRequestErrorMessage {
  /** A `NotFoundError`: the owner does not exist or is deleted */
  OwnerNotFound = "The owner of the action request does not exist",
  /** A `ValidationError`: a hold time for an action that is not holdable */
  HoldTimeNotAllowed = "The action does not accept a hold time",
}
