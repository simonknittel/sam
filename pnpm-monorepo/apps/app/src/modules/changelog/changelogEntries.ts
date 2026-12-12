import type { StaticImageData } from "next/image";
import { parseChangelogEntries } from "./utils/parseChangelogEntries";

/** The rule for `*.md` in `next.config.ts` gives the text of each file */
const ENTRY_FILES = import.meta.glob<string>("./*.md", {
  base: "./entries",
  query: "?raw",
  import: "default",
  eager: true,
});

/** The keys are relative to `entries/`, like the addresses in the entries */
const ASSETS = import.meta.glob<StaticImageData>(
  "../assets/*.{png,jpg,jpeg,gif,webp,avif}",
  { base: "./entries", import: "default", eager: true },
);

/** The files in `entries/`, the newest first */
export const CHANGELOG_ENTRIES = parseChangelogEntries(ENTRY_FILES, ASSETS);
