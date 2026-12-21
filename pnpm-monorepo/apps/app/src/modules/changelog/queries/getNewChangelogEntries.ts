import { getNewIds } from "@/modules/read-markers/queries/getNewIds";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { ReadMarkerSubject } from "@sam-monorepo/domain";
import { CHANGELOG_ENTRIES } from "../changelogEntries";

const TRACKED_ENTRIES = CHANGELOG_ENTRIES.filter((entry) => entry.isTracked);

/** Of all quarters, the newest first */
export const getNewChangelogEntries = withTrace(
  "getNewChangelogEntries",
  async () => {
    const newKeys = await getNewIds(
      ReadMarkerSubject.ChangelogEntry,
      TRACKED_ENTRIES.map((entry) => entry.key),
    );

    return TRACKED_ENTRIES.filter((entry) => newKeys.has(entry.key));
  },
);
