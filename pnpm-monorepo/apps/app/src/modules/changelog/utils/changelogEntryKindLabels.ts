import { ChangelogEntryKind } from "@sam-monorepo/domain";

export const CHANGELOG_ENTRY_KIND_LABELS: Readonly<
  Record<ChangelogEntryKind, string>
> = {
  [ChangelogEntryKind.New]: "Neu",
  [ChangelogEntryKind.Change]: "Änderung",
  [ChangelogEntryKind.Fix]: "Fehlerbehebung",
};
