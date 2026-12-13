/**
 * The levels of a grant, one ladder for all item kinds. A higher level
 * includes the lower ones. The values are the values of the database.
 */
export enum AccessLevel {
  /** For event templates also: use the template to create events */
  View = "view",
  Edit = "edit",
  /** Settings, access and delete */
  Manage = "manage",
  /**
   * Manage plus the transfer of the owner. The owner grant names one
   * citizen, at most one for each item. The changes of the other grants keep
   * it: only the creation of the item and the transfer write it (see
   * `AccessItem.ownerId`).
   */
  Owner = "owner",
}

/** From low to high */
export const ACCESS_LEVELS: readonly AccessLevel[] = [
  AccessLevel.View,
  AccessLevel.Edit,
  AccessLevel.Manage,
  AccessLevel.Owner,
];

const getAccessLevelRank = (level: AccessLevel) => ACCESS_LEVELS.indexOf(level);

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
