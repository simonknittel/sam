/** The HUD shows this for a value that the game does not give */
export const NO_VALUE_TEXT = "---";

/** The terms of the HUD are English, thus its numbers are too */
const HUD_LOCALE = "en-US";

export const formatHudNumber = (value: number | null, fractionDigits = 0) => {
  if (value === null) return NO_VALUE_TEXT;

  // No "-0"
  const factor = 10 ** fractionDigits;
  const rounded = Math.round(value * factor) / factor || 0;
  return rounded.toLocaleString(HUD_LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
};
