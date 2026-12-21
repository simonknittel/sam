import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import {
  collectLogAnalyzerEntryVersions,
  createLogAnalyzerEntryHash,
  getNewerLogAnalyzerEntryVersions,
  getOldestLogAnalyzerEntryVersion,
  LOG_ANALYZER_ENTRY_HASH_PATTERN,
  LOG_ANALYZER_ENTRY_PATTERNS,
  LogAnalyzerEntryType,
  matchLogAnalyzerEntryLine,
  RETIRED_LOG_ANALYZER_ENTRY_TYPES,
  toLogAnalyzerEntryType,
} from "./logAnalyzerEntries.js";

/** The shared test data in the root of the repository (see its `README.md`) */
const { cases: sampleCases } = JSON.parse(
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

const SAMPLE_LINES = new Map(
  sampleCases.map(({ type, line }) => [type as LogAnalyzerEntryType, line]),
);

const getSampleLine = (type: LogAnalyzerEntryType) => {
  const line = SAMPLE_LINES.get(type);
  if (line === undefined) throw new Error(`The ${type} sample is missing`);
  return line;
};

const ALL_TYPES = Object.values(LogAnalyzerEntryType);

const JOIN_PU_LINE =
  "<2025-06-22T09:59:12.293Z> [Notice] <Join PU> address[35.187.166.216] port[64336] shard[pub_euw1b_9873572_100] locationId[-281470681677823] [Team_GameServices][GIM][Matchmaking]";

describe("toLogAnalyzerEntryType", () => {
  test("gives nothing for a type which no longer has a pattern", () => {
    expect(toLogAnalyzerEntryType("aTypeWhichWasRemoved")).toBeUndefined();
  });

  test.each(RETIRED_LOG_ANALYZER_ENTRY_TYPES)(
    "gives nothing for the retired type %s",
    (type) => {
      expect(toLogAnalyzerEntryType(type)).toBeUndefined();
    },
  );
});

describe("the samples of the patterns", () => {
  test("each type has one sample", () => {
    expect(sampleCases.map(({ type }) => type).toSorted()).toEqual(
      ALL_TYPES.toSorted(),
    );
  });

  test.each(ALL_TYPES)("matches the whole %s sample", (type) => {
    const match = matchLogAnalyzerEntryLine(type, getSampleLine(type));

    expect(match?.index).toBe(0);
    expect(match?.[0]).toBe(getSampleLine(type));
  });

  test.each(ALL_TYPES)(
    "the first line of every %s sample holds its marker",
    (type) => {
      const [firstLine] = getSampleLine(type).split("\n");

      expect(firstLine).toContain(LOG_ANALYZER_ENTRY_PATTERNS[type].marker);
    },
  );

  test.each(ALL_TYPES)("finds every %s sample once in a file", (type) => {
    /**
     * The other versions of the type can match the same lines (see
     * `LogAnalyzerEntryPattern.supersedes`), thus their samples stay out.
     */
    const sampleTypes = ALL_TYPES.filter(
      (sampleType) =>
        sampleType === type ||
        getOldestLogAnalyzerEntryVersion(sampleType) !==
          getOldestLogAnalyzerEntryVersion(type),
    );
    const fileContent = `${sampleTypes.map(getSampleLine).join("\r\n")}\r\n`;

    const matches = Array.from(
      fileContent.matchAll(LOG_ANALYZER_ENTRY_PATTERNS[type].regex),
    );

    expect(matches).toHaveLength(1);
    expect(matches[0]?.[0]).toBe(getSampleLine(type));
  });

  /**
   * Else a shared entry of the older version cannot move to the newer
   * version (see `LogAnalyzerEntryPattern.supersedes`).
   */
  test.each(
    ALL_TYPES.flatMap((type) =>
      getNewerLogAnalyzerEntryVersions(type).map((version) => ({
        type,
        version,
      })),
    ),
  )("$version matches the whole $type sample", ({ type, version }) => {
    const match = matchLogAnalyzerEntryLine(version, getSampleLine(type));

    expect(match?.[0]).toBe(getSampleLine(type));
  });
});

describe("collectLogAnalyzerEntryVersions", () => {
  test("gives the newer versions and the oldest version of each type", () => {
    expect(
      collectLogAnalyzerEntryVersions({
        versionThree: { supersedes: "versionTwo" },
        versionOne: {},
        versionTwo: { supersedes: "versionOne" },
        otherType: {},
      }),
    ).toEqual({
      newerVersionsByType: {
        versionOne: ["versionThree", "versionTwo"],
        versionTwo: ["versionThree"],
        versionThree: [],
        otherType: [],
      },
      oldestVersionByType: {
        versionOne: "versionOne",
        versionTwo: "versionOne",
        versionThree: "versionOne",
        otherType: "otherType",
      },
    });
  });

  test("refuses two newer versions of one type", () => {
    expect(() =>
      collectLogAnalyzerEntryVersions({
        versionOne: {},
        versionTwo: { supersedes: "versionOne" },
        otherVersionTwo: { supersedes: "versionOne" },
      }),
    ).toThrow("two newer versions");
  });

  test("refuses versions which form a cycle", () => {
    expect(() =>
      collectLogAnalyzerEntryVersions({
        versionOne: { supersedes: "versionTwo" },
        versionTwo: { supersedes: "versionOne" },
      }),
    ).toThrow("cycle");
  });
});

describe("createLogAnalyzerEntryHash", () => {
  test("matches the shape the dedup query accepts", async () => {
    const hash = await createLogAnalyzerEntryHash(
      LogAnalyzerEntryType.JoinPu,
      JOIN_PU_LINE,
    );

    expect(hash).toMatch(LOG_ANALYZER_ENTRY_HASH_PATTERN);
  });
});
