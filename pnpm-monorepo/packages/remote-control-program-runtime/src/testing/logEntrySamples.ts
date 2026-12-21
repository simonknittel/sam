import { LogAnalyzerEntryType } from "@sam-monorepo/domain";
import { readFile } from "node:fs/promises";

/**
 * The sample line of each log entry type, from the shared test data in the
 * root of the repository (see its `README.md`). The build leaves them out.
 */
const { cases } = JSON.parse(
  await readFile(
    new URL(
      "../../../../../remote-control-program-fixtures/log-entry-samples/cases.json",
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

/** The end of a log file of a session which crashed, as the game writes it. */
export const SAMPLE_CRASH_FILE_END = [
  "<2026-09-01T16:15:11.246Z> [Notice] <StatObjLoad 0x800 Format> 'data/objectcontainers/pu/loc/mod/pyro/station/ser/reststop_comms/physicsgrid_objectcontainerpivot.cgf' - File exists [Team_Unknown][Unknown]",
  "",
  "Process Memory Status: 11507MB working set size, 19855MB commit size (19860MB peak), 8MB left to commit",
  "",
  "Cloud Imperium Games public crash handler taking over...",
  "Details for StarCitizen.exe (md5=cbeee95d79239ff9c8b1bbf9f37f1145)...",
  SAMPLE_LINES[LogAnalyzerEntryType.GameCrash],
  "Is fatal error: No",
  "Is out of system memory: Yes",
].join("\r\n");
