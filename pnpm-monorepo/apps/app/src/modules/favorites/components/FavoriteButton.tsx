"use client";

import { runAction } from "@/modules/actions/utils/runAction";
import { Tooltip } from "@/modules/common/components/Tooltip";
import type { FavoriteSubject } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useOptimistic, useTransition } from "react";
import { FaRegStar, FaStar } from "react-icons/fa";
import { updateFavorite } from "../actions/updateFavorite";

export enum FavoriteButtonSize {
  /** Inside a line of text, for example the name of a tile */
  Small = "small",
  /** Next to the other icon buttons of a header or a row */
  Medium = "medium",
}

interface Props {
  readonly className?: string;
  readonly subject: FavoriteSubject;
  readonly subjectId: string;
  readonly isFavorite: boolean;
  /**
   * Names the subject in the accessible name, for a list with one star on
   * each row
   */
  readonly subjectName?: string;
  readonly size?: FavoriteButtonSize;
  /**
   * For a state that other components show too, for example the favorites
   * of the apps menu. Gets the new state at once, and the old state again
   * after a failure.
   */
  readonly onChange?: (isFavorite: boolean) => void;
}

/** Shows the new state at once and goes back to `isFavorite` after a failure */
export const FavoriteButton = ({
  className,
  subject,
  subjectId,
  isFavorite,
  subjectName,
  size = FavoriteButtonSize.Medium,
  onChange,
}: Props) => {
  const [isPending, startTransition] = useTransition();
  const [shownIsFavorite, setShownIsFavorite] = useOptimistic(isFavorite);
  const label = shownIsFavorite ? "Favorit entfernen" : "Als Favorit speichern";
  let accessibleName = label;
  if (subjectName)
    accessibleName = shownIsFavorite
      ? `${subjectName} aus den Favoriten entfernen`
      : `${subjectName} als Favorit speichern`;

  const handleClick = () => {
    if (isPending) return;

    const nextIsFavorite = !shownIsFavorite;
    onChange?.(nextIsFavorite);

    startTransition(async () => {
      setShownIsFavorite(nextIsFavorite);

      const formData = new FormData();
      formData.append("subject", subject);
      formData.append("subjectId", subjectId);
      if (nextIsFavorite) formData.append("isFavorite", "1");

      const succeeded = await runAction(updateFavorite, formData, {
        successToast: false,
      });
      if (!succeeded) onChange?.(!nextIsFavorite);
    });
  };

  return (
    <Tooltip
      asChild
      side="top"
      contentClassName="z-20"
      describesTrigger={accessibleName !== label}
      triggerChildren={
        <button
          type="button"
          onClick={handleClick}
          // Not `disabled`: the button keeps the focus of the keyboard
          aria-disabled={isPending}
          className={clsx(
            "flex-none cursor-pointer rounded-secondary outline-offset-2 outline-interaction-700 transition focus-visible:outline-2 active:scale-95 aria-disabled:cursor-progress",
            {
              "flex min-h-8 min-w-8 items-center justify-center text-sm":
                size === FavoriteButtonSize.Medium,
              "text-amber-400 hover:text-amber-300 focus-visible:text-amber-300":
                shownIsFavorite,
              "text-neutral-500 hover:text-interaction-500 focus-visible:text-interaction-500":
                !shownIsFavorite,
            },
            className,
          )}
        >
          {shownIsFavorite ? <FaStar /> : <FaRegStar />}

          {/* Names the button. The tooltip describes it only when the name
          says more than the tooltip. */}
          <span className="sr-only">{accessibleName}</span>
        </button>
      }
    >
      {label}
    </Tooltip>
  );
};
