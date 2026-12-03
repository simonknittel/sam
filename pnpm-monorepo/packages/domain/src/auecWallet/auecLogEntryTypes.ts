import {
  getOldestLogAnalyzerEntryVersion,
  LogAnalyzerEntryType,
} from "../logAnalyzer/logAnalyzerEntries.js";

/**
 * One version of each type: `AUEC_LOG_ENTRY_TYPES` adds the other versions.
 * Not `earnedNotification` and `rewardNotification`: they give items and
 * scrip, not aUEC.
 */
const AUEC_TYPES = new Set(
  [
    LogAnalyzerEntryType.ShopPurchase,
    LogAnalyzerEntryType.ShopRental,
    LogAnalyzerEntryType.CommodityPurchase,
    LogAnalyzerEntryType.FineNotification,
    LogAnalyzerEntryType.FundsAwardedNotification,
    LogAnalyzerEntryType.ContractCompleteNotification,
    LogAnalyzerEntryType.ShipClaimFailed,
    LogAnalyzerEntryType.ShopFlowResponse,
    LogAnalyzerEntryType.TransactionCompleteNotification,
    LogAnalyzerEntryType.RefuelRequestNotification,
    LogAnalyzerEntryType.RefineryRequest,
    LogAnalyzerEntryType.RefineryWorkOrderCompletedNotification,
    LogAnalyzerEntryType.InsuranceClaimRequest,
    LogAnalyzerEntryType.InsuranceExpediteFailed,
  ].map(getOldestLogAnalyzerEntryVersion),
);

/**
 * The types of the log entries of the aUEC Wallet. A stored entry keeps the
 * version of the pattern that matched at the upload, thus the list holds all
 * versions of each type.
 */
export const AUEC_LOG_ENTRY_TYPES: readonly LogAnalyzerEntryType[] =
  Object.values(LogAnalyzerEntryType).filter((type) =>
    AUEC_TYPES.has(getOldestLogAnalyzerEntryVersion(type)),
  );
