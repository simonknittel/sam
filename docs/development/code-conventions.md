# Code conventions

For the format of the code and the commit messages, see [CONTRIBUTING.md](../../CONTRIBUTING.md#format-the-code). For the location of new code, see [Code structure](../architecture/code-structure.md) and [Add a feature](../../pnpm-monorepo/packages/application/README.md#add-a-feature).

## Common module

Reuse the code of [`modules/common`](../../pnpm-monorepo/apps/app/src/modules/common) of the app when possible, especially the components.

## Server actions

- Write a server action with [`createUseCaseAction()`](../../pnpm-monorepo/apps/app/src/modules/application/createUseCaseAction.ts) when possible. It calls one use case, or one route of the API service (`apiRequest`), maps the typed errors, refreshes, and gives the success text or a redirect.
- An action that needs more (for example a cookie, an app-only option or its own `catch`) uses [`createAuthenticatedAction()`](../../pnpm-monorepo/apps/app/src/modules/actions/utils/createAction.tsx).
- A client component calls an action with `useAction()` or `runAction()` of [`modules/actions`](../../pnpm-monorepo/apps/app/src/modules/actions/utils).
- An inline action (`"use server"` in the body of a component) must not use a variable of the component. Next.js sends the values of such variables to the browser and back, encrypted with a key that the build writes into the public image of the app.

## Immutable definitions

Stored data refers to these definitions. Do not change or delete an existing definition: add a new version.

### Audit event types

The system log is immutable, and its old entries must stay valid.

- To change an [`AuditEventType`](../../pnpm-monorepo/packages/domain/src/AuditEventTypes.ts), add a new version of the type (for example `SHIP_CREATED_V2`) and use it in the code. A new event gets a type with a new name.
- Mark a type that is no longer necessary with `@deprecated`, and keep it.

### Patterns of the Log Analyzer

The Log Analyzer must be able to read old log files and the shared entries in the database. A pattern is a value of `LogAnalyzerEntryType` together with its entry in `LOG_ANALYZER_ENTRY_PATTERNS` ([`logAnalyzerEntries.ts`](../../pnpm-monorepo/packages/domain/src/logAnalyzer/logAnalyzerEntries.ts)).

- Do not change the value, `marker`, `regex` or `takesTimeOfPrecedingLine` of a pattern. Only the maintainer can decide on an exception.
- To change a pattern, add a pattern with a new version of the type (for example `JoinPuV2 = "joinPuV2"`) and set its `supersedes` to the old type.
- Add a type that is no longer necessary to `RETIRED_LOG_ANALYZER_ENTRY_TYPES`, and keep its pattern.
- The presentation of a type in `PATTERNS` of the app (title, icon, category and message) can change.

## UI texts

The UI is German, and its users are not technical. These rules also apply to the changelog entries, the guides of the apps and the UI of the desktop companion.

- Write only what the user needs to act. Leave out technical details, for example ports, file names, intervals, retries and internal names.
- Show a state ("Verbunden", "Deaktiviert") and one button, not a sentence about the mechanism.
- Put a confirmation into a modal that tells in one or two sentences what happens next. Show its errors in the same modal.
- Do not add a text about the success to the page when the changed state already shows it.
- Write natural German, not a translation of an English sentence. Tell what the user can do, use connectors ("allerdings", "außerdem", "jeweils"), and do not write chains of sentences with one fact each.

| Not natural | Natural |
| - | - |
| LIVE und PTU siehst du getrennt. | Du kannst zwischen LIVE und PTU umschalten. |
| Patches sind im Diagramm markiert. | Im Diagramm erkennst du, wann ein neuer Patch erschienen ist. |

## Controls that the system does not support

Hide a control that the system of the user cannot support, for example the option for the tray on a desktop without a tray. Show a control as disabled only when it can become usable in the same session, for example while a request runs.

## Old URLs

Do not add a redirect or a mapping for an old URL, an old query parameter or a removed page. Only the maintainer can decide on an exception. This rule is not about the compatibility between the services during a release (see [Notification triggers](./releasing.md#notification-triggers)).

## Guides of the apps

The guides of the apps (`<App>Guide.tsx`, with the screenshots in `assets/guide/` of the module) name tiles, labels and buttons. When you change the layout or the labels of a page, update the texts and the screenshots of the guide of its app. No test finds an outdated guide.

## Changelog entries

A change that modifies user-facing behavior, adds a feature, fixes a bug or removes functionality can get a changelog entry. The maintainer decides if an entry is necessary. Formatting, refactoring without a change in behavior, and dependency updates without an effect on the API get no entry.

An entry is one Markdown file (GitHub Flavored Markdown) with a YAML header block in [`packages/changelog/entries/`](../../pnpm-monorepo/packages/changelog/entries). Use an existing entry as the template. Put images into `packages/changelog/assets/`.

The `key` in the header is the file name without `.md`. Do not change the key of an existing entry, because the read markers, the notifications and the system log store it.

An entry with `tracked: true` shows as new until the citizen reads it, and it notifies all citizens who can read it, a few minutes after the release (see [Changelog entries](../architecture/notifications.md#changelog-entries)). Complete the title and the text before the release: a notification cannot be changed or sent again.

To check the entries, run this command in `pnpm-monorepo`:

```sh
pnpm --filter @sam-monorepo/app exec vitest run src/modules/changelog
```
