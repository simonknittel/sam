/**
 * The version of a LIVE patch of Star Citizen: numbers with dots, at least
 * the major and the minor number, for example 4.10 or 4.10.3
 */
export const GAME_PATCH_VERSION_PATTERN = /^\d+(?:\.\d+)+$/;

/** A version such as 4.10.3 has less than 10 characters */
export const GAME_PATCH_VERSION_MAXIMUM_LENGTH = 32;

/** A name such as "Vanduul Incursion" has less than 50 characters */
export const GAME_PATCH_NAME_MAXIMUM_LENGTH = 100;
