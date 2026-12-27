import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Days } from "@/modules/changelog/components/Days";
import { Navigation } from "@/modules/changelog/components/Navigation";
import { OpenedEntry } from "@/modules/changelog/components/OpenedEntry";
import { getChangelogEntriesByQuarter } from "@/modules/changelog/queries/getChangelogEntriesByQuarter";
import { getRedactedChangelogEntryKeys } from "@/modules/changelog/queries/getRedactedChangelogEntryKeys";
import { getNewIds } from "@/modules/read-markers/queries/getNewIds";
import { AppId, ReadMarkerSubject } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/changelog/[quarter]">) {
  await authorizeAppPage(AppId.Changelog, "/app/changelog/[quarter]");

  const { quarter } = await params;
  const { entry: openedEntryKey } = await searchParams;

  const quarterEntries = await getChangelogEntriesByQuarter(quarter);
  if (quarterEntries.length === 0) notFound();

  const [unseenKeys, redactedKeys] = await Promise.all([
    getNewIds(
      ReadMarkerSubject.ChangelogEntry,
      quarterEntries.map((entry) => entry.key),
    ),
    getRedactedChangelogEntryKeys(quarterEntries),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <Navigation activeHref={`/app/changelog/${quarter}`} />

      <Days
        entries={quarterEntries}
        unseenKeys={unseenKeys}
        redactedKeys={redactedKeys}
      />

      {typeof openedEntryKey === "string" && (
        <OpenedEntry entryKey={openedEntryKey} />
      )}
    </div>
  );
}
