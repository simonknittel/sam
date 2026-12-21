/** The Log Analyzer: the consumer of `log_entries` of the Remote Control Program */
export {
  listLogAnalyzerSharingOwners,
  readLogAnalyzerEntries,
  renewLogAnalyzerWatchLease,
  renewLogAnalyzerWatchLeaseInputSchema,
  type LogAnalyzerSharingOwner,
  type LogAnalyzerSharingOwners,
  type LogAnalyzerWatchLeaseRenewal,
  type RenewLogAnalyzerWatchLeaseInput,
} from "./logAnalyzerEntries.js";
