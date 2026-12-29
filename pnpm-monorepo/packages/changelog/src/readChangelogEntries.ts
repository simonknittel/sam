import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseChangelogEntries } from "./parseChangelogEntries.js";

// From `src/` and from `dist/`, the folders of the package are one level up
const ENTRIES_DIRECTORY = new URL("../entries/", import.meta.url);
const ASSETS_DIRECTORY = new URL("../assets/", import.meta.url);

/**
 * The entries of this package, the newest first, for a host that runs in
 * Node.js without a bundler. The image of an entry is the path of its file.
 */
export const readChangelogEntries = () =>
  parseChangelogEntries(
    Object.fromEntries(
      readdirSync(ENTRIES_DIRECTORY).map((fileName) => [
        `./${fileName}`,
        readFileSync(new URL(encodeURIComponent(fileName), ENTRIES_DIRECTORY), {
          encoding: "utf8",
        }),
      ]),
    ),
    Object.fromEntries(
      readdirSync(ASSETS_DIRECTORY).map((fileName) => [
        `../assets/${fileName}`,
        fileURLToPath(new URL(encodeURIComponent(fileName), ASSETS_DIRECTORY)),
      ]),
    ),
  );
