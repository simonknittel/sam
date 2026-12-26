import type { SearchContentStatus } from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ReactElement, ReactNode } from "react";
import { FaTag } from "react-icons/fa";
import { removeSearchMarks, startNearSearchMark } from "../utils/searchMarks";
import { MarkedText } from "./MarkedText";
import { SearchStatusBadge } from "./SearchStatusBadge";

interface Props {
  readonly icon: ReactElement | null;
  /** In the line of the title, like the avatar of `CitizenLink` */
  readonly avatar?: ReactNode;
  /** With marks around the matches, like the preview */
  readonly title: string;
  /** Where the hit comes from. Null when all hits have the same source. */
  readonly source: string | null;
  /** What tells similar hits apart */
  readonly details: readonly string[];
  readonly preview: string | null;
  /** Shows the complete preview instead of one line */
  readonly hasLongPreview?: boolean;
  readonly matchedTags: readonly string[];
  /** Dims a past or closed hit and shows its badge. Null for a current hit. */
  readonly status: SearchContentStatus | null;
}

/** The look of a hit in all searches. The parent is the link or the option. */
export const SearchHitLayout = ({
  icon,
  avatar,
  title,
  source,
  details,
  preview,
  hasLongPreview = false,
  matchedTags,
  status,
}: Props) => {
  const detailsText = details.join(" · ");
  /** Not on the parent, because the badge keeps its colour */
  const dimmedClassName = clsx({ "opacity-60": status !== null });

  return (
    <span className="flex w-full min-w-0 flex-col gap-0.5">
      <span
        className={clsx("flex min-w-0 items-center gap-2", dimmedClassName)}
      >
        {icon && (
          <span className="flex-none text-sm text-neutral-500">{icon}</span>
        )}

        <span className="min-w-0 truncate" title={removeSearchMarks(title)}>
          {avatar}
          <MarkedText text={title} />
        </span>

        {source && (
          <span className="ml-auto flex-none text-xs text-neutral-500">
            {source}
          </span>
        )}
      </span>

      {(status !== null || detailsText) && (
        <span className="flex min-w-0 items-center gap-1.5">
          {status !== null && <SearchStatusBadge status={status} />}

          {detailsText && (
            <span
              className={clsx(
                "min-w-0 truncate text-xs text-neutral-500",
                dimmedClassName,
              )}
              title={detailsText}
            >
              {detailsText}
            </span>
          )}
        </span>
      )}

      {preview && hasLongPreview && (
        <span
          className={clsx(
            "block text-sm wrap-anywhere text-neutral-400",
            dimmedClassName,
          )}
        >
          <MarkedText text={preview} />
        </span>
      )}

      {preview && !hasLongPreview && (
        <span
          className={clsx(
            "block truncate text-xs text-neutral-400",
            dimmedClassName,
          )}
          title={removeSearchMarks(preview)}
        >
          <MarkedText text={startNearSearchMark(preview)} />
        </span>
      )}

      {matchedTags.length > 0 && (
        <span className={clsx("flex flex-wrap gap-1", dimmedClassName)}>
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
