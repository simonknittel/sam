import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import { ChangelogEntryKind } from "../../changelog/changelogEntryKind.js";
import { getQuarterOfDate } from "../../changelog/changelogQuarter.js";
import { PERMISSION_STRING_PATTERN } from "../../permissions/permissionStringPattern.js";
import { defineNotification } from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";

const TITLES_BY_KIND: Readonly<Record<ChangelogEntryKind, string>> = {
  [ChangelogEntryKind.New]: "Neue Funktion",
  [ChangelogEntryKind.Change]: "Änderung",
  [ChangelogEntryKind.Fix]: "Fehlerbehebung",
};

export const CHANGELOG_NOTIFICATIONS = {
  [NotificationKind.ChangelogEntryPublished]: defineNotification({
    appId: AppId.Changelog,
    setting: {
      title: "Neuer Eintrag",
      description: "Wenn es im SAM etwas Neues gibt",
    },
    /**
     * The router does not know the changelog, thus the trigger holds all data
     * of the entry
     */
    trigger: z.object({
      changelogEntryKey: z.string().check(z.minLength(1)),
      title: z.string().check(z.minLength(1)),
      kind: z.enum(ChangelogEntryKind),
      date: z.iso.date(),
      /**
       * Null for an entry for everybody. The key must exist: a trigger that
       * forgets the permission must not notify everybody.
       */
      requiredPermissionString: z.nullable(
        z.string().check(z.regex(PERMISSION_STRING_PATTERN)),
      ),
    }),
    payload: {
      version: 1,
      schema: z.object({
        changelogEntryKey: z.string(),
        title: z.string(),
        kind: z.enum(ChangelogEntryKind),
        date: z.iso.date(),
      }),
    },
    text: ({ title, kind }) => ({ title: TITLES_BY_KIND[kind], body: title }),
    /**
     * The query parameter makes the page mark the entry as read. It also makes
     * a tab that shows this quarter load the page again: a change of only the
     * hash would keep the page without the new entry.
     */
    link: ({ changelogEntryKey, date }) => {
      // The key can have umlauts
      const encodedKey = encodeURIComponent(changelogEntryKey);

      return `/app/changelog/${getQuarterOfDate(date).slug}?entry=${encodedKey}#${encodedKey}`;
    },
  }),
};
