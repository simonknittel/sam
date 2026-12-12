import { APP_NAMES } from "@sam-monorepo/domain";
import type { ChangelogEntry } from "../types";
import { CHANGELOG_ENTRY_KIND_LABELS } from "../utils/changelogEntryKindLabels";
import { ChangelogEntryText } from "./ChangelogEntryText";
import { DayItemContainer } from "./DayItemContainer";
import { RedactedDayItemContent } from "./RedactedDayItemContent";

interface Props {
  readonly entry: ChangelogEntry;
  readonly isUnseen: boolean;
  /** For a viewer without the permission of the entry */
  readonly isRedacted: boolean;
  /** See `ChangelogEntryText` */
  readonly isAboveTheFold: boolean;
}

export const DayItem = ({
  entry,
  isUnseen,
  isRedacted,
  isAboveTheFold,
}: Props) => {
  if (isRedacted)
    return (
      <DayItemContainer
        entryKey={entry.key}
        isTracked={entry.isTracked}
        isUnseenOnServer={isUnseen}
        isRedacted
        title="Lorem ipsum"
      >
        <RedactedDayItemContent />
      </DayItemContainer>
    );

  return (
    <DayItemContainer
      entryKey={entry.key}
      isTracked={entry.isTracked}
      isUnseenOnServer={isUnseen}
      title={entry.title}
      labels={[
        CHANGELOG_ENTRY_KIND_LABELS[entry.kind],
        ...entry.apps.map((appId) => APP_NAMES[appId]),
      ]}
    >
      <ChangelogEntryText entry={entry} isAboveTheFold={isAboveTheFold} />
    </DayItemContainer>
  );
};
