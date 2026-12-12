import type {
  AppId,
  ChangelogEntryKind,
  PermissionSet,
} from "@sam-monorepo/domain";
import type { StaticImageData } from "next/image";

interface PermissionRequirement {
  readonly resource: PermissionSet["resource"];
  readonly action: PermissionSet["operation"];
}

export interface ChangelogImageReference {
  /** The address of the image in the text, for example `../assets/x.png` */
  readonly path: string;
  readonly image: StaticImageData;
}

/** A file in `entries/`, see `scripts/generateChangelogIndex.mts` */
export interface ChangelogEntry {
  /**
   * The file name without the extension. The read markers store the key of a
   * tracked entry: an entry with a changed key is new again for everybody.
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
  /**
   * The files of the text in `assets/`, in the order of the text. The images
   * come before the files that only a link opens.
   */
  readonly images: readonly ChangelogImageReference[];
}
