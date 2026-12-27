/** The numbers of lines that a text can have. `HudText` cuts it after the last one. */
const LINE_COUNTS = [2, 3, 4, 6, 8] as const;

/** The part of the height that the lines fill */
const LINES_HEIGHT_PERCENT = 96;

/**
 * The widths of the characters in percent of the size of the text. They are a
 * little larger than in the font of the HUD, so that each text fits.
 */
const CHARACTER_WIDTH = 60;
const CAPITAL_WIDTH = 72;
const WIDE_CHARACTER_WIDTH = 90;
const SPACE_WIDTH = 40;

const getCharacterWidth = (character: string) => {
  if (character === " ") return SPACE_WIDTH;
  if (/[MW]/i.test(character)) return WIDE_CHARACTER_WIDTH;
  return /\p{Lu}/u.test(character) ? CAPITAL_WIDTH : CHARACTER_WIDTH;
};

/** In percent of the size of the text */
export const getTextWidth = (text: string) =>
  Array.from(text).reduce(
    (width, character) => width + getCharacterWidth(character),
    0,
  );

/** Also a technical name like `RSI_Apollo_Medivac` can break */
const BREAK_PATTERN = /(?<=[ _-])/u;

interface TextPart {
  readonly width: number;
  /** Without the space at its end, which needs no place at the end of a line */
  readonly widthAtLineEnd: number;
}

const countLines = (parts: readonly TextPart[], lineWidth: number) => {
  let lineCount = 1;
  let usedWidth = 0;
  for (const { width, widthAtLineEnd } of parts) {
    if (usedWidth > 0 && usedWidth + widthAtLineEnd > lineWidth) {
      lineCount++;
      usedWidth = 0;
    }
    usedWidth += width;
  }

  return lineCount;
};

/**
 * The width of the longest line, with the best breaks into this number of
 * lines. For example the width of "Star Runner" for "Mercury Star Runner" in
 * two lines.
 */
export const getLineWidth = (text: string, maximumLineCount: number) => {
  const parts = text.split(BREAK_PATTERN).map((part) => ({
    width: getTextWidth(part),
    widthAtLineEnd: getTextWidth(part.trimEnd()),
  }));

  let minimum = Math.max(...parts.map(({ widthAtLineEnd }) => widthAtLineEnd));
  let maximum = Math.max(minimum, getTextWidth(text));
  while (minimum < maximum) {
    const middle = Math.floor((minimum + maximum) / 2);
    if (countLines(parts, middle) > maximumLineCount) minimum = middle + 1;
    else maximum = middle;
  }

  return minimum;
};

/**
 * The `font-size` that shows the whole text as large as possible in its
 * container: for each number of lines the size that fits into the height and
 * the width, and of these the largest one.
 */
export const getTextFontSize = (text: string) => {
  const sizes = LINE_COUNTS.map(
    (lineCount) =>
      `min(${LINES_HEIGHT_PERCENT / lineCount}cqh, 100cqw / ${getLineWidth(text, lineCount) / 100})`,
  );

  return `max(${sizes.join(", ")})`;
};
