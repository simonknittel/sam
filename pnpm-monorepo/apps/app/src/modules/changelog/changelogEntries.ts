import { mapValues } from "lodash";
import type { StaticImageData } from "next/image";
import { parseChangelogEntries } from "./utils/parseChangelogEntries";

/**
 * The modules, not only their default exports: with the option
 * `import: "default"`, a production build of Turbopack gives `undefined`
 * for the text of each file (Next.js 16.4.6).
 */
interface DefaultExport<Value> {
  readonly default: Value;
}

/** The rule for `*.md` in `next.config.ts` gives the text of each file */
const ENTRY_FILES = import.meta.glob<DefaultExport<string>>("./*.md", {
  base: "./entries",
  query: "?raw",
  eager: true,
});

/** The keys are relative to `entries/`, like the addresses in the entries */
const ASSETS = import.meta.glob<DefaultExport<StaticImageData>>(
  "../assets/*.{png,jpg,jpeg,gif,webp,avif}",
  { base: "./entries", eager: true },
);

/** The files in `entries/`, the newest first */
export const CHANGELOG_ENTRIES = parseChangelogEntries(
  mapValues(ENTRY_FILES, (module) => module.default),
  mapValues(ASSETS, (module) => module.default),
);
