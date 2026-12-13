import { getLiveWindowStart } from "@sam-monorepo/domain";
import type { IEntry } from "./PATTERNS";

/**
 * The entries for the Live-Status: the own entries, and the entries of the
 * other citizens inside the live window. Only a live grant gives these
 * entries, and a history grant gives only older entries (decision 30 of
 * `docs/architecture/remote-control-program/README.md`).
 */
export const createLiveEntryFilter = () => {
  const liveWindowStart = getLiveWindowStart(new Date());

  return (entry: IEntry) => !entry.isShared || entry.isoDate >= liveWindowStart;
};
