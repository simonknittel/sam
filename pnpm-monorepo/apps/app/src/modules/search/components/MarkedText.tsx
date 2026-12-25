import { Fragment } from "react";
import { parseSearchMarks } from "../utils/searchMarks";

interface Props {
  /** With `SEARCH_MARK_START` and `SEARCH_MARK_END` around the matches */
  readonly text: string;
}

export const MarkedText = ({ text }: Props) =>
  parseSearchMarks(text).map((segment, index) =>
    segment.isMarked ? (
      <mark key={index} className="bg-transparent font-bold text-white">
        {segment.text}
      </mark>
    ) : (
      <Fragment key={index}>{segment.text}</Fragment>
    ),
  );
