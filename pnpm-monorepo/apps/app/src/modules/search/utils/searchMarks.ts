import { SEARCH_MARK_END, SEARCH_MARK_START } from "@sam-monorepo/domain";

interface MarkedTextSegment {
  readonly text: string;
  readonly isMarked: boolean;
}

export const hasSearchMark = (text: string) => text.includes(SEARCH_MARK_START);

export const removeSearchMarks = (text: string) =>
  text.replaceAll(SEARCH_MARK_START, "").replaceAll(SEARCH_MARK_END, "");

/** Enough to understand the match, and short enough for a narrow list */
const WORDS_BEFORE_MATCH = 3;

/** A preview has one line, thus the line starts shortly before the match */
export const startNearSearchMark = (markedText: string) => {
  const [before = "", ...rest] = markedText.split(SEARCH_MARK_START);
  // The last item is the start of the word with the match, or empty
  const words = before.split(/\s+/);
  if (rest.length === 0 || words.length <= WORDS_BEFORE_MATCH + 1)
    return markedText;

  return [
    `…${words.slice(-WORDS_BEFORE_MATCH - 1).join(" ")}`,
    ...rest,
  ].join(SEARCH_MARK_START);
};

export const parseSearchMarks = (markedText: string): MarkedTextSegment[] => {
  const [start = "", ...parts] = markedText.split(SEARCH_MARK_START);

  return [
    { text: start, isMarked: false },
    ...parts.flatMap((part) => {
      const [match = "", rest = ""] = part.split(SEARCH_MARK_END);

      return [
        { text: match, isMarked: true },
        { text: rest, isMarked: false },
      ];
    }),
  ].filter(({ text }) => text !== "");
};
