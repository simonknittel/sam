/**
 * For example "Apollo Medivac" for `RSI Apollo Medivac`. The first word of the
 * name of the game is always the manufacturer. A name with only one word
 * stays.
 */
export const formatShipName = (name: string) =>
  name.trim().replace(/^\S+\s+/, "");
