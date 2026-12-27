import {
  addDaysToLocalDate,
  fromDateColumnValue,
  getStartOfLocalDay,
  ORGANIZATION_TIMEZONE,
  transformPermissionStringToPermissionSet,
} from "@sam-monorepo/domain";
import { findCitizenIdsWithPermissions } from "../../auth/effectivePermissionsOfCitizens.js";
import type { ApplicationContext } from "../../context.js";
import type { Recipient } from "./recipient.js";

export interface FindChangelogEntryPublishedRecipientsInput {
  readonly changelogEntryKey: string;
  /** `YYYY-MM-DD` */
  readonly date: string;
  /** Null for an entry for everybody */
  readonly requiredPermissionString: string | null;
}

/**
 * Only the citizens for whom the changelog shows the entry as new:
 * - Not a citizen who confirmed the email after the day of the entry (see
 *   `findTrackedKeysSince()`).
 * - Not a citizen who has already read the entry: the notification goes out
 *   some minutes after the release.
 *
 * The store of the on-site notifications
 * adds `login;manage` (see `storeOnSiteNotifications()`).
 */
export const findChangelogEntryPublishedRecipients = async (
  context: ApplicationContext,
  input: FindChangelogEntryPublishedRecipientsInput,
): Promise<Recipient[]> => {
  const endOfEntryDay = getStartOfLocalDay(
    addDaysToLocalDate(fromDateColumnValue(new Date(input.date)), 1),
    ORGANIZATION_TIMEZONE,
  );
  const recipientIds = await findCitizenIdsWithPermissions(
    context,
    {
      user: { is: { emailVerified: { lt: endOfEntryDay } } },
      readMarkers: { none: { changelogEntryKey: input.changelogEntryKey } },
    },
    input.requiredPermissionString === null
      ? []
      : [
          transformPermissionStringToPermissionSet(
            input.requiredPermissionString,
          ),
        ],
  );

  return Array.from(recipientIds, (citizenId) => ({ citizenId }));
};
