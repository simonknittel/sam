# Settings

One table holds the settings of all apps, and one registry ([`settingRegistry.ts`](../../pnpm-monorepo/packages/domain/src/settings/settingRegistry.ts)) describes each setting: its key, scope, app, schema, default and permission. To add a setting, see [Add a setting](../development/extending-features.md#add-a-setting).

- A row exists only for a value that is not the default. A save of the default removes the row.
- A read gives the default for a stored value that the schema refuses, and drops the ids of rows that do not exist any more.
- Each change writes one audit event.
- A new setting needs no migration.

The scope gives the owner of a value and the check of a save:

| Scope | Owner | Who can save |
| - | - | - |
| Citizen (personal setting) | The citizen | The citizen, without a permission |
| Admin (admin setting) | None: one value for the organization | The holders of the permission of the setting. A read needs no permission. |
| OAuth grant (setting of a connected AI client) | The grant | The owner of the grant with the permission of the setting |
