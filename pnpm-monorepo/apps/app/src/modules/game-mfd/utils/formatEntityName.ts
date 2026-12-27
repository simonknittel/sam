import { GAUGE_TEXT_SEPARATOR } from "@sam-monorepo/domain";

/** The entity id of the game at the end of the name */
const ENTITY_ID_PATTERN = /_\d+$/;

/** The maker, for example "KLWE" of "KLWE_LaserRepeater_S4" */
const MAKER_PATTERN = /^[A-Z]{2,5}_/;

/**
 * For example "LASER REPEATER S4" for `KLWE_LaserRepeater_S4_100000000013`.
 * The game gives no display name for a weapon and for a seat.
 */
export const formatEntityName = (name: string) =>
  name
    .replace(ENTITY_ID_PATTERN, "")
    .replace(MAKER_PATTERN, "")
    .replaceAll("_", " ")
    .replaceAll(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .toUpperCase();

/** For example "2x LASER REPEATER S4, TURRET" for the value of the names of the weapons */
export const formatEntityNames = (names: string) => {
  const counts = new Map<string, number>();
  for (const name of names.split(GAUGE_TEXT_SEPARATOR).map(formatEntityName))
    counts.set(name, (counts.get(name) ?? 0) + 1);

  return Array.from(counts, ([name, count]) =>
    count > 1 ? `${count}x ${name}` : name,
  ).join(GAUGE_TEXT_SEPARATOR);
};
