import clsx from "clsx";
import type { ReactElement } from "react";
import { FaTag } from "react-icons/fa";
import { removeSearchMarks, startNearSearchMark } from "../utils/searchMarks";
import { MarkedText } from "./MarkedText";

interface Props {
  readonly icon: ReactElement | null;
  /** With marks around the matches, like the preview */
  readonly title: string;
  /** Where the hit comes from. Null when all hits have the same source. */
  readonly source: string | null;
  /** What tells similar hits apart */
  readonly details: readonly string[];
  readonly preview: string | null;
  readonly matchedTags: readonly string[];
  readonly isDimmed: boolean;
}

/** The look of a hit in all searches. The parent is the link or the option. */
export const SearchHitLayout = ({
  icon,
  title,
  source,
  details,
  preview,
  matchedTags,
  isDimmed,
}: Props) => {
  const detailsText = details.join(" · ");

  return (
    <span
      className={clsx("flex w-full min-w-0 flex-col gap-0.5", {
        "opacity-60": isDimmed,
      })}
    >
      <span className="flex min-w-0 items-center gap-2">
        {icon && (
          <span className="flex-none text-sm text-neutral-500">{icon}</span>
        )}

        <span className="min-w-0 truncate" title={removeSearchMarks(title)}>
          <MarkedText text={title} />
        </span>

        {source && (
          <span className="ml-auto flex-none text-xs text-neutral-500">
            {source}
          </span>
        )}
      </span>

      {detailsText && (
        <span
          className="block truncate text-xs text-neutral-500"
          title={detailsText}
        >
          {detailsText}
        </span>
      )}

      {preview && (
        <span
          className="block truncate text-xs text-neutral-400"
          title={removeSearchMarks(preview)}
        >
          <MarkedText text={startNearSearchMark(preview)} />
        </span>
      )}

      {matchedTags.length > 0 && (
        <span className="flex flex-wrap gap-1">
          {matchedTags.map((name) => (
            <span
              key={name}
              className="flex items-center gap-1 rounded-secondary bg-neutral-700/50 px-1.5 py-0.5 text-xs text-neutral-300"
            >
              <FaTag className="size-2.5 flex-none text-neutral-500" />
              {name}
            </span>
          ))}
        </span>
      )}
    </span>
  );
};
