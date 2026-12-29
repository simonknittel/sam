# Notifications and reminders

## How to add a notification kind

One definition in `domain` describes each kind: [`notificationDefinitions.ts`](../../pnpm-monorepo/packages/domain/src/notifications/notificationDefinitions.ts) lists them, and `definitions/` holds them by app. The router, the notification center and the settings page read it. The recipients registry ([`notificationRecipients.ts`](../../pnpm-monorepo/packages/application/src/notifications/notificationRecipients.ts)) maps each kind to its recipients.

1. Add the kind to `NotificationKind`. The value is the stored key: the column `OnSiteNotification.notificationType`, the last segment of the setting `notifications.web_push.<kind>` and the name of the trigger. It must never change. The sequence of the enum is the sequence of the settings page.
2. Write the definition with `defineNotification()` in the record of its app in `definitions/`. A new file of `definitions/` needs its record in `NOTIFICATION_DEFINITIONS`. The parts of the definition:
   - `appId` and `setting`: the notification center shows the name of the app, and the settings page lists the switch under it. A kind without a setting (`null`) cannot be switched off.
   - `trigger`: the Zod schema of the payload of the trigger. An id needs `z.cuid()` or `z.cuid2()`, like the default of its model. An array needs a `max` (`MAXIMUM_TRIGGER_ITEM_COUNT`). For a change of an existing trigger, see the comment of `trigger` in [`notificationDefinition.ts`](../../pnpm-monorepo/packages/domain/src/notifications/notificationDefinition.ts).
   - `payload`: the version and the Zod schema of the payload of the on-site notification. The rows stay forever, thus a change must accept the stored payloads: add only optional fields. A row with an unknown version or an invalid payload gets the generic rendering of the notification center.
   - `text` and `link`: the title, the body and the target of the notification center and of web push. The texts are German.
   - Optional: `pushExpiresAt` (the end of the web push lifetime, the default is one day), `pushUrgency`, `relevanceMinutes` (the archive job archives the notification after this time) and `greeting` (the decoration of a personal greeting, without the name of the app).
3. Write the recipient rule in `application/src/notifications/recipients/` and add its function to `NOTIFICATION_RECIPIENTS`. The function gets the parsed trigger and gives the drafts: the receiver, the kind and the payload. Import the other modules of `application` by file.
4. Trigger the kind after the save in the use case: `triggerNotificationsAfterSave(context, [{ type: NotificationKind.<Kind>, payload }])`. The compiler checks the payload against the trigger schema.
5. Add a case to the test of the definitions (`notificationDefinitions.test.ts`): a stored payload and the expected text and link.

To rename a trigger or to remove a field of a trigger schema, the router must accept the old and the new form for one release (see [Notification triggers](../development/releasing.md#notification-triggers)).

## Changelog entries

Each tracked changelog entry (`tracked: true`) notifies the citizens one time, at most 15 minutes after its release is live. The entries are files of the app, and the Lambda functions deploy independently of it. Thus the job `changelogEntries` of `frequent-automations` asks the live app for its tracked entries (`/api/changelog/tracked-entries`), and announces the entries without a row in `AnnouncedChangelogEntry` ([`announceChangelogEntries.ts`](../../pnpm-monorepo/packages/application/src/changelog/announceChangelogEntries.ts)).

- The function needs the environment variable `BASE_URL` with the address of the app. The firewall of the app must not stop its request (see [Set up the app](../development/setup-test-and-production.md#7-set-up-the-app)).
- An entry from before the start date (`ANNOUNCED_SINCE`) does not notify.
- An entry notifies only the citizens for whom the changelog shows it as new: they have the permission of `requires_permission`, confirmed their email on the day of the entry or before, and have not read the entry.
- The notification and the entry are one read state. The link of the notification has the parameter `entry`, thus the page also shows the entry and marks it as read after a click on a web push.
- An on-site notification keeps the title of the entry. A later change of the title does not change it.
- A rollback keeps the rows, thus the next release does not announce its entries again.

## How to add a reminder

A reminder is a notification at a time of a dated item (for example 24 hours before the deadline of a task). The table `SentReminder` holds one row for each sent reminder: the source (one column for each source table), the reminder key and the occurrence (the date of the item that the reminder is for, thus a moved date gives a new reminder). The job writes the row before the trigger: the unique indexes let two overlapping runs send a reminder only once, and a failed trigger deletes its row, thus a later run tries again. A reminder stays due for one hour after its time (`REMINDER_CATCH_UP_MILLISECONDS`). After that time, it does not go out. The exception is the start of an event: it is due only before the start (`eventStartingReminder`).

1. Add the notification kind (see [How to add a notification kind](#how-to-add-a-notification-kind)).
2. Add the key to `ReminderKey` ([`reminders.ts`](../../pnpm-monorepo/packages/application/src/reminders/reminders.ts)). The rows store it, thus it must never change. A new source table needs a column of `SentReminder` with a foreign key (`ON DELETE CASCADE`), a unique index over the column, the reminder key and the occurrence, and the column in the CHECK `SentReminder_source_check`.
3. Write the entry next to the use cases of its feature (for example [`taskDeadlineReminder.ts`](../../pnpm-monorepo/packages/application/src/tasks/taskDeadlineReminder.ts)): `findDue` gives the items whose reminder time is in the catch-up time (`getDueDateRange()`, or `isInCatchUpTime()` for a wall time), also the items with a sent row: `sendReminders()` skips the reminders whose row exists. Add it to `SCHEDULED_REMINDERS` ([`reminderRegistry.ts`](../../pnpm-monorepo/packages/application/src/reminders/reminderRegistry.ts)): the frequent automations run each entry as its own job. A reminder with a different trigger calls `sendReminders()` (see `sendDueFleetUpdateReminder()`). Its context must throw a failed trigger, else the sent row stays and the reminder does not go out again: in the app, use `getAfterResponseApplicationContext()` in an `after()` callback, not the deferred trigger of `getApplicationContext()`.
4. A reminder of existing items needs a migration that marks the reminders that must not go out, with the occurrence keys of the entry (see the migration `sent_reminders`): for a new reminder, the reminders whose time has passed; for a reminder that replaces a job, only the reminders that the job surely sent. Else the first runs send them.
