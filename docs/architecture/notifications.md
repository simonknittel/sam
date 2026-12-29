# Notifications and reminders

To add a notification kind or a reminder, see [Extend the features](../development/extending-features.md#add-a-notification-kind).

## Notifications

A use case sends a trigger with the ids of the change. The notification router finds the recipients, stores the notification for the inbox and sends it to the open tabs and to the web push services (see [Lambda functions](./systems.md#lambda-functions)).

- Each kind of notification has one definition in `domain`: its app, its setting, the schemas of its trigger and its payload, its text and its link. The router, the inbox and the settings page read it.
- Each kind has one recipient rule in `application`. The rule gets the trigger and gives the recipients with their payload.
- A stored notification keeps its payload forever. The inbox makes the text and the link from the payload with the definition of today.
- A change does not wait for its notifications, and a failure of them does not undo it.

## Changelog entries

Each tracked changelog entry (`tracked: true`) notifies the citizens one time, at most 15 minutes after its release is live. The entries are files of the app, and the Lambda functions deploy independently of it. Thus a job asks the live app for its tracked entries (`/api/changelog/tracked-entries`), and announces the entries that it did not announce before ([`announceChangelogEntries.ts`](../../pnpm-monorepo/packages/application/src/changelog/announceChangelogEntries.ts)).

- An entry notifies only the citizens for whom the changelog shows it as new.
- The notification and the entry are one read state.
- A notification keeps the title that the entry had at its announcement.
- A rollback does not forget the announced entries, thus the next release does not announce them again.

## Reminders

A reminder is a notification at a time of a dated item, for example 24 hours before the deadline of a task. A job looks for the due reminders at each run.

- The table `SentReminder` has one row for each sent reminder: the item, the kind of the reminder and the date of the item. Thus a reminder goes out only once, and a moved date gives a new reminder.
- The job writes the row before the trigger, and deletes it after a failed trigger. Thus two overlapping runs do not send a reminder twice, and a later run tries a failed one again.
- A reminder that is more than one hour late does not go out. Exception: the reminder of the start of an event goes out only before the start.
