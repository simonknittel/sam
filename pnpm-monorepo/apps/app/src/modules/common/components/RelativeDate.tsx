"use client";

import clsx from "clsx";
import { useFormatter, useNow } from "next-intl";
import { formatAge } from "../utils/formatAge";
import { formatDate } from "../utils/formatDate";

export enum RelativeDateVariant {
  /** The text of next-intl, for example "vor 5 Minuten" or "jetzt" */
  Natural = "natural",
  /**
   * See `formatAge()`. For a text that counts each second, thus the digits
   * have equal widths.
   */
  Age = "age",
}

interface Props {
  readonly date: Date;
  /** Ignored when the caller gives `now` */
  readonly updateInterval?: number;
  /**
   * The time of a clock which the caller owns, for example one clock for all
   * rows of a table. The component then starts no interval of its own.
   */
  readonly now?: Date;
  readonly variant?: RelativeDateVariant;
  readonly className?: string;
}

export const RelativeDate = ({
  date,
  updateInterval = 60_000,
  now,
  variant = RelativeDateVariant.Natural,
  className,
}: Props) => {
  /** `useNow` starts no interval without an `updateInterval` */
  const ownNow = useNow({
    updateInterval: now ? undefined : updateInterval,
  });
  const format = useFormatter();

  const getText = () => {
    switch (variant) {
      case RelativeDateVariant.Natural:
        return format.relativeTime(new Date(date), now ?? ownNow);

      case RelativeDateVariant.Age:
        return formatAge(new Date(date), now ?? ownNow);

      default:
        throw new Error(
          `Unknown relative date variant: ${variant satisfies never}`,
        );
    }
  };

  return (
    <time
      dateTime={new Date(date).toISOString()}
      title={formatDate(date) || undefined}
      className={clsx(className, {
        "tabular-nums": variant === RelativeDateVariant.Age,
      })}
    >
      {getText()}
    </time>
  );
};
