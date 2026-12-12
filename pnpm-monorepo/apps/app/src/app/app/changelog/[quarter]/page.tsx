import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Day } from "@/modules/changelog/components/Day";
import { DayItem } from "@/modules/changelog/components/DayItem";
import { Navigation } from "@/modules/changelog/components/Navigation";
import { getChangelogEntriesByQuarter } from "@/modules/changelog/queries/getChangelogEntriesByQuarter";
import { getNewIds } from "@/modules/read-markers/queries/getNewIds";
import { AppId, ReadMarkerSubject } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export default async function Page({
  params,
}: PageProps<"/app/changelog/[quarter]">) {
  await authorizeAppPage(AppId.Changelog, "/app/changelog/[quarter]");

  const { quarter } = await params;

  const quarterEntries = await getChangelogEntriesByQuarter(quarter);
  if (quarterEntries.length === 0) notFound();

  const unseenKeys = await getNewIds(
    ReadMarkerSubject.ChangelogEntry,
    quarterEntries.map((entry) => entry.key),
  );

  /** The entries are in the order of the page, the newest first */
  const keyOfFirstImage = quarterEntries.find(
    (entry) => entry.images.length > 0,
  )?.key;

  const grouped = Map.groupBy(quarterEntries, (entry) => entry.date);
  const dates = [...grouped.keys()].toSorted(
    (a, b) => new Date(b).getTime() - new Date(a).getTime(),
  );

  return (
    <div className="flex flex-col gap-4">
      <Navigation activeQuarterSlug={quarter} />

      {dates.map((date) => {
        const parsedDate = new Date(`${date}T00:00:00.000Z`);

        return (
          <Day
            key={date}
            heading={parsedDate.toLocaleDateString("de-DE", {
              timeZone: "UTC",
              month: "long",
              day: "numeric",
            })}
          >
            {grouped.get(date)!.map((entry) => (
              <DayItem
                key={entry.key}
                entry={entry}
                isUnseen={unseenKeys.has(entry.key)}
                hasFirstImageOfPage={entry.key === keyOfFirstImage}
              />
            ))}
          </Day>
        );
      })}
    </div>
  );
}
