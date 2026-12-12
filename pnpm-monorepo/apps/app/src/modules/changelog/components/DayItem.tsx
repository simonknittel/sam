import { requireAuthenticationPage } from "@/modules/auth/server";
import { APP_NAMES } from "@sam-monorepo/domain";
import type { ChangelogEntry } from "../types";
import { CHANGELOG_ENTRY_KIND_LABELS } from "../utils/changelogEntryKindLabels";
import { ChangelogEntryText } from "./ChangelogEntryText";
import { DayItemContainer } from "./DayItemContainer";
import { RedactedDayItemContent } from "./RedactedDayItemContent";

interface Props {
  readonly entry: ChangelogEntry;
  readonly isUnseen?: boolean;
  /** See `ChangelogEntryText` */
  readonly hasFirstImageOfPage?: boolean;
}

export const DayItem = async ({
  entry,
  isUnseen = false,
  hasFirstImageOfPage = false,
}: Props) => {
  if (entry.requiresPermission) {
    const authentication = await requireAuthenticationPage();
    const authorized = await authentication.authorize(
      entry.requiresPermission.resource,
      entry.requiresPermission.action,
    );

    if (!authorized)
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
  }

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
      <ChangelogEntryText
        entry={entry}
        hasFirstImageOfPage={hasFirstImageOfPage}
      />
    </DayItemContainer>
  );
};
