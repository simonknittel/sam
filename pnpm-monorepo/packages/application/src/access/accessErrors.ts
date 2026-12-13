import { AccessGrantsProblem } from "@sam-monorepo/domain";

export enum AccessErrorMessage {
  LevelNotAllowed = "The item does not allow the level of a grant",
  GranteeKindNotAllowed = "The item does not allow the grantee of a grant",
  EveryoneAboveView = "An everyone grant can only give View",
  PositionMissing = "A grant of a position needs a position",
  DuplicateGrantee = "A grantee has more than one grant",
  TooManyRoleGrants = "The item has too many grants of roles",
  TooManyCitizenGrants = "The item has too many grants of citizens",
  UnknownRole = "A role does not exist or is not visible",
  UnknownCitizen = "A citizen does not exist",
  OwnerNotFound = "The new owner does not exist",
  /** A `ValidationError` */
  NoManagerSelected = "Give at least one citizen or role",
  /** A `ConflictError` */
  NotManager = "At least one citizen or role is not a manager of the item",
  /** A `ConflictError`: transfer the owner instead */
  OwnerNotRemovable = "The owner of the item cannot be removed as a manager",
  /** A different tab or user transferred the item in the meantime */
  OwnerChanged = "The owner of the item changed in the meantime",
}

export const getAccessGrantsProblemMessage = (
  problem: AccessGrantsProblem,
): AccessErrorMessage => {
  switch (problem) {
    case AccessGrantsProblem.LevelNotAllowed:
      return AccessErrorMessage.LevelNotAllowed;
    case AccessGrantsProblem.GranteeKindNotAllowed:
      return AccessErrorMessage.GranteeKindNotAllowed;
    case AccessGrantsProblem.EveryoneAboveView:
      return AccessErrorMessage.EveryoneAboveView;
    case AccessGrantsProblem.PositionMissing:
      return AccessErrorMessage.PositionMissing;
    case AccessGrantsProblem.DuplicateGrantee:
      return AccessErrorMessage.DuplicateGrantee;
    case AccessGrantsProblem.TooManyRoleGrants:
      return AccessErrorMessage.TooManyRoleGrants;
    case AccessGrantsProblem.TooManyCitizenGrants:
      return AccessErrorMessage.TooManyCitizenGrants;
    default:
      throw new Error(
        `Unknown access grants problem: ${problem satisfies never}`,
      );
  }
};
