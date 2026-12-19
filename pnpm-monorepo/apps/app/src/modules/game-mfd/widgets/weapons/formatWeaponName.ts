/** The entity id of the game at the end of the name */
const ENTITY_ID_PATTERN = /_\d+$/;

/** The maker, for example "KLWE" of "KLWE_LaserRepeater_S4" */
const MAKER_PATTERN = /^[A-Z]{2,5}_/;

/**
 * For example "LASER REPEATER S4" for `KLWE_LaserRepeater_S4_100000000013`.
 * The game gives no display name.
 */
export const formatWeaponName = (name: string) =>
  name
    .replace(ENTITY_ID_PATTERN, "")
    .replace(MAKER_PATTERN, "")
    .replaceAll("_", " ")
    .replaceAll(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .toUpperCase();
