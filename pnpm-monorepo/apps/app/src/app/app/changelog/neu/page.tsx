import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Days } from "@/modules/changelog/components/Days";
import { MarkAllAsReadForm } from "@/modules/changelog/components/MarkAllAsReadForm";
import { Navigation } from "@/modules/changelog/components/Navigation";
import { getNewChangelogEntries } from "@/modules/changelog/queries/getNewChangelogEntries";
import { EmptyState } from "@/modules/common/components/EmptyState";
import { Tile } from "@/modules/common/components/Tile";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await authorizeAppPage(AppId.Changelog, "/app/changelog/neu");

  const entries = await getNewChangelogEntries();

  return (
    <div className="flex flex-col gap-4">
      <Navigation activeHref="/app/changelog/neu" />

      {entries.length > 0 ? (
        <>
          <MarkAllAsReadForm className="self-end" />

          <Days
            entries={entries}
            unseenKeys={new Set(entries.map((entry) => entry.key))}
            showsYear
          />
        </>
      ) : (
        <Tile>
          <EmptyState>Keine neuen Einträge.</EmptyState>
        </Tile>
      )}
    </div>
  );
}
