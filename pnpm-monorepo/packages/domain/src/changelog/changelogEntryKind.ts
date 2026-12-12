/**
 * The kind of a changelog entry. The value is the German label of the kind
 * and the value of `kind` in the header block of an entry file.
 */
export enum ChangelogEntryKind {
  New = "Neu",
  Change = "Änderung",
  Fix = "Fehlerbehebung",
}
