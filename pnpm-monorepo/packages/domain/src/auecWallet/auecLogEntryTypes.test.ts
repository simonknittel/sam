import { expect, test } from "vitest";
import { LogAnalyzerEntryType } from "../logAnalyzer/logAnalyzerEntries.js";
import { AUEC_LOG_ENTRY_TYPES } from "./auecLogEntryTypes.js";

test("holds all versions of a type and no rewards", () => {
  expect(AUEC_LOG_ENTRY_TYPES).toEqual(
    expect.arrayContaining([
      LogAnalyzerEntryType.ContractCompleteNotification,
      LogAnalyzerEntryType.ContractCompleteNotificationV2,
    ]),
  );
  expect(AUEC_LOG_ENTRY_TYPES).not.toContain(
    LogAnalyzerEntryType.EarnedNotification,
  );
  expect(AUEC_LOG_ENTRY_TYPES).not.toContain(
    LogAnalyzerEntryType.EarnedNotificationV2,
  );
  expect(AUEC_LOG_ENTRY_TYPES).not.toContain(
    LogAnalyzerEntryType.RewardNotification,
  );
});
