import type {
  AppId,
  ChangelogEntryKind,
  PermissionSet,
} from "@sam-monorepo/domain";

interface PermissionRequirement {
  readonly resource: PermissionSet["resource"];
  readonly action: PermissionSet["operation"];
}

/** `Image` is what the reader of the entries knows about a file in `assets/` */
export interface ChangelogImageReference<Image> {
  /** The address of the image in the text, for example `../assets/x.png` */
  readonly path: string;
  readonly image: Image;
}

/** A file in `entries/`, see `parseChangelogEntries.ts` */
export interface ChangelogEntry<Image> {
  /**
   * The file name without the extension. The read markers and the
   * announcements store the key of a tracked entry: an entry with a changed
   * key is new again and notifies again.
   */
  readonly key: string;
  /** `YYYY-MM-DD` */
  readonly date: string;
  readonly title: string;
  readonly kind: ChangelogEntryKind;
  readonly apps: readonly AppId[];
  readonly isTracked: boolean;
  /** Viewers without the permission see the entry redacted */
  readonly requiresPermission?: PermissionRequirement;
  /** The text of the file after the header block */
  readonly markdown: string;
  /** The files in `assets/` that the images and links of the text show */
  readonly images: readonly ChangelogImageReference<Image>[];
}
