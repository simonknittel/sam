import type {
  ChangelogEntry as PackageChangelogEntry,
  ChangelogImageReference as PackageChangelogImageReference,
} from "@sam-monorepo/changelog";
import type { StaticImageData } from "next/image";

export type ChangelogImageReference =
  PackageChangelogImageReference<StaticImageData>;

/** An entry with the images that the build of Next.js gives */
export type ChangelogEntry = PackageChangelogEntry<StaticImageData>;
