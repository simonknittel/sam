/**
 * The levels of a grant, one ladder for all item kinds. A higher level
 * includes the lower ones. The owner is not a level: the owner column of the
 * item gives Manage plus the transfer of the owner. The values are the
 * values of the database.
 */
export enum AccessLevel {
  /** For event templates also: use the template to create events */
  View = "view",
  Edit = "edit",
  /** Settings, access and delete */
  Manage = "manage",
}

/** From low to high */
export const ACCESS_LEVELS: readonly AccessLevel[] = [
  AccessLevel.View,
  AccessLevel.Edit,
  AccessLevel.Manage,
];

const getAccessLevelRank = (level: AccessLevel) => {
  switch (level) {
    case AccessLevel.View:
      return 1;
    case AccessLevel.Edit:
      return 2;
    case AccessLevel.Manage:
      return 3;
    default:
      throw new Error(`Unknown access level: ${level satisfies never}`);
  }
};

/** Whether the held level includes the required level */
export const includesAccessLevel = (
  heldLevel: AccessLevel | null,
  requiredLevel: AccessLevel,
) =>
  heldLevel !== null &&
  getAccessLevelRank(heldLevel) >= getAccessLevelRank(requiredLevel);

/** Null for no levels */
export const getHighestAccessLevel = (
  levels: Iterable<AccessLevel>,
): AccessLevel | null => {
  let highestLevel: AccessLevel | null = null;

  for (const level of levels)
    if (
      highestLevel === null ||
      getAccessLevelRank(level) > getAccessLevelRank(highestLevel)
    )
      highestLevel = level;

  return highestLevel;
};
