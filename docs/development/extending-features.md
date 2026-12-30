# Extend the features

The steps to add to an existing part of SAM. For a new use case, see [Add a feature](../../pnpm-monorepo/packages/application/README.md#add-a-feature). For the Game MFD, see [Extend the Game MFD](./extending-game-mfd.md).

## Add a permission

Add one entry to `PERMISSION_CATALOG` in [permissionCatalog.ts](../../pnpm-monorepo/packages/domain/src/permissions/permissionCatalog.ts). The interface `CatalogPermission` describes the fields. The permission editor, the permission matrix and the MCP server show the entry. The catalog only offers the checkbox: the code that the permission controls must check it.

- [permissionEditorTabs.fixture.json](../../pnpm-monorepo/packages/domain/src/permissions/permissionEditorTabs.fixture.json) holds the strings that each tab of the editor must keep, because roles have these strings. A new entry needs no change of the fixture. If you remove a permission or move it to a different tab, change the fixture too.
- If the permission requires the two-factor authentication, also add it to `TWO_FACTOR_AUTHENTICATION_PERMISSION_SETS` ([twoFactorAuthentication.ts](../../pnpm-monorepo/packages/domain/src/users/twoFactorAuthentication.ts)).
- A new tab in `PERMISSION_TABS` ([permissionTabs.ts](../../pnpm-monorepo/packages/domain/src/permissions/permissionTabs.ts)) also needs an icon in `PERMISSION_TAB_ICONS` ([permissionTabIcons.ts](../../pnpm-monorepo/apps/app/src/modules/roles/components/PermissionEditor/permissionTabIcons.ts)).

## Add a setting

For the scopes, see [Settings](../architecture/settings.md).

1. Select the key: lowercase snake_case segments with dots, the app first (`silc.auec_conversion_rate`). A family has one key for each member (`notifications.web_push.<kind>`), with an underscore instead of a dash in the last segment. The rows and the audit events store the key, thus it must never change.
2. Add the key to `SettingKey` and `SETTINGS`, or the family to `SettingFamily` and `SETTING_FAMILIES` ([settingRegistry.ts](../../pnpm-monorepo/packages/domain/src/settings/settingRegistry.ts)). An array schema needs a `max`. A read gives the default for a stored value that the schema refuses, thus a changed schema must accept the stored values.
3. Read and write the setting through the use cases of `application/src/settings`.
4. Show the setting:
   - A personal setting that is a switch: use `SettingSwitch` in a `SettingSwitchesForm`.
   - An admin setting: give it a `tile`. An admin setting without a matching input type needs its own tile, which saves through `SettingSaveForm`.
5. For a family without a closed list of members (`members.all` is null), the generic saves refuse the keys. Its host must check that the member exists before it calls `saveSetting()` (example: `setOwnGrantToolRoute` in [mcpGrants.ts](../../pnpm-monorepo/apps/api/src/routes/mcpGrants.ts)).

## Add a notification kind

For the design, see [Notifications and reminders](../architecture/notifications.md).

1. Add the kind to `NotificationKind`. The rows, the settings and the triggers store the value, thus it must never change. The sequence of the enum is the sequence of the settings page.
2. Write the definition with `defineNotification()` in `definitions/` of [`packages/domain/src/notifications`](../../pnpm-monorepo/packages/domain/src/notifications). [`notificationDefinition.ts`](../../pnpm-monorepo/packages/domain/src/notifications/notificationDefinition.ts) describes the fields. A new file needs its record in `NOTIFICATION_DEFINITIONS`. The texts are German.
3. Write the recipient rule in `application/src/notifications/recipients/`, and add its function to `NOTIFICATION_RECIPIENTS`. Import the other modules of `application` by file: thus the bundle of the notification router stays small.
4. Trigger the kind after the save in the use case with `triggerNotificationsAfterSave()`.
5. Add a case to `notificationDefinitions.test.ts`: a stored payload, and the expected text and link.

The rows stay forever, thus a changed payload must accept the stored payloads: add only optional fields. For a change of a trigger, see [Notification triggers](./releasing.md#notification-triggers).

## Add a reminder

1. [Add the notification kind](#add-a-notification-kind).
2. Add the key to `ReminderKey` ([`reminders.ts`](../../pnpm-monorepo/packages/application/src/reminders/reminders.ts)). The rows store it, thus it must never change. A new source table needs a column of `SentReminder` with a foreign key (`ON DELETE CASCADE`), a unique index over the column, the reminder key and the occurrence, and the column in the CHECK `SentReminder_source_check`.
3. Write the entry next to the use cases of its feature (example: [`taskDeadlineReminder.ts`](../../pnpm-monorepo/packages/application/src/tasks/taskDeadlineReminder.ts)), and add it to `SCHEDULED_REMINDERS` ([`reminderRegistry.ts`](../../pnpm-monorepo/packages/application/src/reminders/reminderRegistry.ts)).
4. A reminder with a different trigger than the scheduled job calls `sendReminders()` (example: `sendDueFleetUpdateReminder()`). Its context must throw a failed trigger, else the row stays and the reminder does not go out again: in the app, use `getAfterResponseApplicationContext()` in an `after()` callback.
5. Write a migration that marks the reminders of the existing items whose time has passed (example: the migration `sent_reminders`). Else the first runs send them.

## Add a type of search content

For the design, see [Search](../architecture/search.md). For a new field, see also [Settings of the search index](./releasing.md#settings-of-the-search-index).

1. Add the type to `SearchContentType` in `domain`.
2. Add a `SearchContentDefinition` in `application/src/search/contents` with the visibility rule of the existing list of the app, and register it in `SEARCH_CONTENT_DEFINITIONS`. If an item of the type can become outdated, add the type to `OUTDATABLE_SEARCH_CONTENT_TYPES`, and make `loadVisibleIds()` obey `age`.
3. Add its cases to `findSearchHits.integration.test.ts`.
4. Add the names and the icon of the type to the app.

## Add an MCP tool

No test checks these rules:

- **No full email address in an output.** The model of the client reads each output. Use `redactEmailAddress()` for a field and `redactEmailAddressesInJson()` for stored JSON.
- **One tool for a pair of opposite operations.** Add and remove, or sign up and cancel, are one tool with an `action` parameter (example: `update_event_participants`).
- **The audit event type of a read tool has no "MCP" in its name** (example: `CITIZENS_LISTED`). The web app can write the same type for the same read.
- **An error tells how to correct the input.** A wrong input changes nothing, and its error gives all problems at once. For a large input, give each problem with its position in the `details` of the `ValidationError`.

A client can keep the list of the tools from its connection. After a release that changes the output schema of a tool, such a client refuses the results of the tool ("Structured content does not match the tool's output schema"). Connect the client again before you examine the release.

## Add a skill for AI agents

The skills are in `packages/mcp/src/skills`. Write a skill in English and keep it short: give the concepts, the processes and the rules of an app that the tool descriptions do not give. A description has at most 200 characters, because Claude.ai refuses a longer one.

## Add a node type of the career flows

The paths without a package are relative to `apps/app/src/modules/career/`.

1. Add the type to the enum `FlowNodeType` in `packages/database/prisma/models/career.prisma`, and [change the database schema](./changing-database-schema.md).
2. Create the folder `nodes/<NodeType>/client` with `CreateOrUpdateForm.tsx`, `getNodeType.ts`, `index.ts`, `Node.tsx` and `schema.ts`. Add `additionalDataType.ts` if the node stores additional data.
3. Add the schema to `flowNodeSchema` and a `case` to `toFlowNodeCreateData()` in `packages/application/src/career/flowNodes.ts`. Add each new column to `FLOW_DIAGRAM_NODE_SELECT` in `packages/application/src/career/flowDiagram.ts`.
4. Add the node to `nodeDefinitions` in `nodes/client.ts`.
5. Add the type to the items of the `RadioGroup` in `components/CreateOrUpdateNodeModal.tsx`.
