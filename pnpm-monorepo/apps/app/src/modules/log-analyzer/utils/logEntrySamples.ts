import type { LogAnalyzerEntryType } from "@sam-monorepo/domain";
import { readFile } from "node:fs/promises";

/**
 * For the tests: the sample line of each log entry type, from the shared test
 * data in the root of the repository (see its `README.md`)
 */
const { cases } = JSON.parse(
  await readFile(
    new URL(
      "../../../../../../../remote-control-program-fixtures/log-entry-samples/cases.json",
      import.meta.url,
    ),
    { encoding: "utf8" },
  ),
) as {
  readonly cases: readonly { readonly type: string; readonly line: string }[];
};

export const SAMPLE_LINES = Object.fromEntries(
  cases.map(({ type, line }) => [type, line]),
) as Readonly<Record<LogAnalyzerEntryType, string>>;
