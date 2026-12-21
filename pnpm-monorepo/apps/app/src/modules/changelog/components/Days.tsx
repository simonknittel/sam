import type { ChangelogEntry } from "../types";
import { Day } from "./Day";
import { DayItem } from "./DayItem";

const NO_KEYS: ReadonlySet<string> = new Set();

interface Props {
  /** In the order of the page, the newest first */
  readonly entries: readonly ChangelogEntry[];
  readonly unseenKeys: ReadonlySet<string>;
  /** None for a list of new entries: they are readable */
  readonly redactedKeys?: ReadonlySet<string>;
  /** For a list that is not limited to one quarter */
  readonly showsYear?: boolean;
}

export const Days = ({
  entries,
  unseenKeys,
  redactedKeys = NO_KEYS,
  showsYear = false,
}: Props) => {
  const keyAboveTheFold = entries.find(
    (entry) => entry.images.length > 0 && !redactedKeys.has(entry.key),
  )?.key;

  const entriesByDate = Map.groupBy(entries, (entry) => entry.date);

  return [...entriesByDate].map(([date, entriesOfDate]) => (
    <Day
      key={date}
      heading={new Date(`${date}T00:00:00.000Z`).toLocaleDateString("de-DE", {
        timeZone: "UTC",
        month: "long",
        day: "numeric",
        year: showsYear ? "numeric" : undefined,
      })}
    >
      {entriesOfDate.map((entry) => (
        <DayItem
          key={entry.key}
          entry={entry}
          isUnseen={unseenKeys.has(entry.key)}
          isRedacted={redactedKeys.has(entry.key)}
          isAboveTheFold={entry.key === keyAboveTheFold}
        />
      ))}
    </Day>
  ));
};
