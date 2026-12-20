/** The HUD shows this for a value that the game does not give */
export const NO_VALUE_TEXT = "---";

/** The terms of the HUD are English, thus its numbers are too */
const HUD_LOCALE = "en-US";

/** Gives 0 and never -0, which would show as "-0" */
export const roundHudNumber = (value: number, fractionDigits: number) => {
  const factor = 10 ** fractionDigits;
  return Math.round(value * factor) / factor || 0;
};

/**
 * By the number of the fraction digits. A new formatter costs much more than
 * the format of a number, and the HUD shows many numbers in each update.
 */
const formatters = new Map<number, Intl.NumberFormat>();

const getFormatter = (fractionDigits: number) => {
  let formatter = formatters.get(fractionDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat(HUD_LOCALE, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    formatters.set(fractionDigits, formatter);
  }

  return formatter;
};

export const formatHudNumber = (value: number | null, fractionDigits = 0) =>
  value === null
    ? NO_VALUE_TEXT
    : getFormatter(fractionDigits).format(
        roundHudNumber(value, fractionDigits),
      );
