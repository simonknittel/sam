import { LogAnalyzerEntryType } from "@sam-monorepo/domain";
import { describe, expect, it } from "vitest";
import { createMemoryStorage } from "../testing/fakes.js";
import {
  createLocalAccessLayer,
  RelayUploadState,
} from "./localAccessLayer.js";

const SECOND = 1_000;

const CITIZEN_ID = "citizen";

/** One storage and one clock for all tabs of a browser */
const createBrowser = (initialValues?: Record<string, string>) => {
  const storage = createMemoryStorage(initialValues);
  let time = Date.parse("2026-11-23T18:00:00.000Z");

  return {
    storage,
    advance: (milliseconds: number) => {
      time += milliseconds;
    },
    getTime: () => time,
    openTab: () =>
      createLocalAccessLayer({
        storage,
        citizenId: CITIZEN_ID,
        now: () => new Date(time),
      }),
  };
};

const createEntry = (type: LogAnalyzerEntryType, time: number) => ({
  type,
  isoDate: new Date(time).toISOString(),
});

/** The runtime of a tab after the `welcome` of the relay */
const startRuntime = (browser: ReturnType<typeof createBrowser>) => {
  const layer = browser.openTab();
  layer.startReading();
  layer.setRelayState(RelayUploadState.Accepting);
  return layer;
};

describe("the rule for the upload", () => {
  it("uploads the lines of a type that turns on later only from that time, also of its newer versions", () => {
    const browser = createBrowser();
    const layer = startRuntime(browser);
    browser.advance(10 * SECOND);
    const lineBeforeTurnOn = createEntry(
      LogAnalyzerEntryType.ContractCompleteNotificationV2,
      browser.getTime(),
    );
    browser.advance(10 * SECOND);

    layer.setLogEntryTypes(
      [LogAnalyzerEntryType.ContractCompleteNotification],
      true,
    );
    browser.advance(10 * SECOND);
    const lineAfterTurnOn = createEntry(
      LogAnalyzerEntryType.ContractCompleteNotificationV2,
      browser.getTime(),
    );
    const lineOfTypeThatIsOff = createEntry(
      LogAnalyzerEntryType.OwnDeath,
      browser.getTime(),
    );

    expect(
      layer.selectAutomaticUploads([
        lineBeforeTurnOn,
        lineAfterTurnOn,
        lineOfTypeThatIsOff,
      ]),
    ).toEqual([lineAfterTurnOn]);

    // A type that turns off stops also its waiting entries
    layer.setLogEntryTypes(
      [LogAnalyzerEntryType.ContractCompleteNotificationV2],
      false,
    );
    expect(layer.selectAutomaticUploads([lineAfterTurnOn])).toEqual([]);
  });
});

describe("the request for older entries", () => {
  it("selects the older entries of the range whose types are on, and uploads them after the confirmation", () => {
    const browser = createBrowser();
    const firstOlderLine = createEntry(
      LogAnalyzerEntryType.JoinPu,
      browser.getTime(),
    );
    const secondOlderLine = createEntry(
      LogAnalyzerEntryType.JoinPu,
      browser.getTime() + SECOND,
    );
    const olderLineOfOtherType = createEntry(
      LogAnalyzerEntryType.EarnedNotificationV2,
      browser.getTime() + SECOND,
    );
    const olderLineOfTypeThatIsOff = createEntry(
      LogAnalyzerEntryType.OwnDeath,
      browser.getTime() + SECOND,
    );
    const lineBeforeRange = createEntry(
      LogAnalyzerEntryType.JoinPu,
      browser.getTime() - 60 * SECOND,
    );
    browser.advance(60 * SECOND);

    const layer = startRuntime(browser);
    layer.setLogEntryTypes(
      [LogAnalyzerEntryType.JoinPu, LogAnalyzerEntryType.EarnedNotification],
      true,
    );
    browser.advance(5 * SECOND);
    const liveLine = createEntry(
      LogAnalyzerEntryType.JoinPu,
      browser.getTime(),
    );

    const olderEntries = layer.selectOlderEntries(
      [
        firstOlderLine,
        secondOlderLine,
        olderLineOfOtherType,
        olderLineOfTypeThatIsOff,
        lineBeforeRange,
        liveLine,
      ],
      { start: new Date(firstOlderLine.isoDate), end: null },
    );

    expect(olderEntries).toEqual([
      firstOlderLine,
      secondOlderLine,
      olderLineOfOtherType,
    ]);

    layer.setLogEntryTypes([LogAnalyzerEntryType.EarnedNotification], false);
    expect(layer.selectPermittedUploads(olderEntries)).toEqual([
      firstOlderLine,
      secondOlderLine,
    ]);

    layer.setRelayState(RelayUploadState.Stopped);
    expect(layer.selectPermittedUploads(olderEntries)).toEqual([]);
  });
});

describe("the storage", () => {
  it("removes the share settings of the old Log Analyzer and does not take them over", () => {
    const browser = createBrowser({
      log_analyzer_share_types: JSON.stringify({ joinPu: true }),
    });

    const layer = browser.openTab();

    expect(browser.storage.values.has("log_analyzer_share_types")).toBe(false);
    expect(layer.getSettings().logEntryTypes[LogAnalyzerEntryType.JoinPu]).toBe(
      false,
    );
  });
});
