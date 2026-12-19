import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  createLogEntryHash,
  getAuecWalletCustomRange,
  LIVE_WINDOW_HOURS,
  LogAnalyzerEntryType,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  createCitizenActor,
  createFieldHistoryPeriod,
  createHistoryGrantRow,
  createLogEntryRowData,
  createShareGrantRow,
  getTimeBeforeNow,
  HOUR_MILLISECONDS,
  MINUTE_MILLISECONDS,
  toCitizenGrantee,
} from "../../test/remoteControlProgram.js";
import type { Actor } from "../actor.js";
import { listAuecWalletGameEnvironments } from "./listAuecWalletGameEnvironments.js";
import { listAuecWalletOwners } from "./listAuecWalletOwners.js";
import { readAuecWalletBalance } from "./readAuecWalletBalance.js";
import { readAuecWalletLogEntries } from "./readAuecWalletLogEntries.js";

/** The aUEC Wallet needs no `logAnalyzer;read` */
const WALLET_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

/** The last 24 hours, compared with the 24 hours before */
const LAST_DAY = getAuecWalletCustomRange({
  start: getTimeBeforeNow(24 * HOUR_MILLISECONDS),
  end: TEST_NOW,
});

beforeEach(async () => {
  await truncateAllTables();
});

/** Each balance is a short session of the game */
const createWalletBalances = async (
  ownerId: string,
  rows: readonly (readonly [
    observedAt: Date,
    balance: number,
    gameEnvironment: string | null,
  ])[],
) => {
  for (const [observedAt, balance, gameEnvironment] of rows)
    await createFieldHistoryPeriod(ownerId, [[observedAt, balance]], {
      gameEnvironment,
    });
};

const hoursAgo = (hours: number) => getTimeBeforeNow(hours * HOUR_MILLISECONDS);

/**
 * The wallet of the owner. The comparison range of `LAST_DAY` has 1,000 →
 * 1,500 → 1,200 in LIVE. The range has 1,300 (twice) → 2,000 → 0 (a wipe)
 * → 500 in LIVE, and balances in PTU and without a game environment between
 * them. The balances of the last 8 hours are live data.
 */
const createOwnerWallet = async () => {
  const owner = await createCitizenActor("owner", WALLET_PERMISSIONS);
  await createWalletBalances(owner.citizen!.id, [
    [hoursAgo(40), 1_000, "LIVE"],
    [hoursAgo(36), 1_500, "LIVE"],
    [hoursAgo(30), 1_200, "LIVE"],
    [hoursAgo(20), 1_300, "LIVE"],
    [hoursAgo(15), 99_999, "PTU"],
    [hoursAgo(12), 1_300, "LIVE"],
    [hoursAgo(10), 2_000, "LIVE"],
    [hoursAgo(5), 1, "PTU"],
    [hoursAgo(3), 42, null],
    [hoursAgo(2), 0, "LIVE"],
    [hoursAgo(1), 500, "LIVE"],
  ]);

  return owner;
};

const readLiveBalance = (
  viewer: Actor,
  ownerId: string,
  range = LAST_DAY,
  maximumChangesPerRange?: number,
) =>
  readAuecWalletBalance(
    createTestApplicationContext().context,
    viewer,
    { owner_citizen_id: ownerId, game_environment: "LIVE", ...range },
    maximumChangesPerRange,
  );

test("the owner reads the balance, the sums and the comparison of one game environment", async () => {
  const owner = await createOwnerWallet();
  const ownerId = owner.citizen!.id;

  await expect(readLiveBalance(owner, ownerId)).resolves.toEqual({
    // The second session with 1,300 is no change
    points: [
      { time: hoursAgo(20), balance: 1_300 },
      { time: hoursAgo(10), balance: 2_000 },
      { time: hoursAgo(2), balance: 0 },
      { time: hoursAgo(1), balance: 500 },
    ],
    // The change from 1,200 to 1,300 is between the ranges and counts in no range
    sums: {
      revenue: 700n + 500n,
      expenses: 2_000n,
      profit: -800n,
      lastBalance: 500n,
    },
    comparisonSums: {
      revenue: 500n,
      expenses: 300n,
      profit: 200n,
      lastBalance: 1_200n,
    },
    isIncomplete: false,
    isComparisonIncomplete: false,
  });

  const { context } = createTestApplicationContext();
  await expect(
    readAuecWalletBalance(context, owner, {
      owner_citizen_id: ownerId,
      game_environment: "PTU",
      ...LAST_DAY,
      comparison: null,
    }),
  ).resolves.toMatchObject({
    sums: { revenue: 0n, expenses: 99_998n, lastBalance: 1n },
    comparisonSums: null,
  });
  await expect(
    readAuecWalletBalance(context, owner, {
      owner_citizen_id: ownerId,
      game_environment: null,
      ...LAST_DAY,
    }),
  ).resolves.toMatchObject({
    points: [{ time: hoursAgo(3), balance: 42 }],
    comparisonSums: null,
  });
  await expect(
    listAuecWalletGameEnvironments(context, owner, {
      owner_citizen_id: ownerId,
    }),
  ).resolves.toEqual({
    gameEnvironments: ["LIVE", "PTU", null],
    hasMoreGameEnvironments: false,
  });
  await expect(listAuecWalletOwners(context, owner)).resolves.toEqual({
    viewer: { id: ownerId, handle: "owner" },
    owners: [],
    hasMoreOwners: false,
  });
});

test("a session that covers the start of the range gives its balance at the start, and an unknown balance gives no change", async () => {
  const owner = await createCitizenActor("owner", WALLET_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  await createFieldHistoryPeriod(ownerId, [
    [hoursAgo(26), 1_000],
    [hoursAgo(25), 1_500],
    [hoursAgo(23), 1_700],
    [hoursAgo(22.5), null],
    [hoursAgo(22), 1_600],
  ]);

  await expect(readLiveBalance(owner, ownerId)).resolves.toMatchObject({
    points: [
      { time: hoursAgo(24), balance: 1_500 },
      { time: hoursAgo(23), balance: 1_700 },
      { time: hoursAgo(22), balance: 1_600 },
    ],
    sums: { revenue: 200n, expenses: 100n, lastBalance: 1_600n },
    comparisonSums: { revenue: 500n, expenses: 0n, lastBalance: 1_500n },
  });
});

test("a viewer reads only the balances and the sums that the grants give", async () => {
  const owner = await createOwnerWallet();
  const ownerId = owner.citizen!.id;
  const [liveViewer, historyViewer, viewerWithoutGrant] = await Promise.all(
    ["liveViewer", "historyViewer", "viewerWithoutGrant"].map((handle) =>
      createCitizenActor(handle, WALLET_PERMISSIONS),
    ),
  );
  await createShareGrantRow(
    ownerId,
    toCitizenGrantee(liveViewer!.citizen!.id),
    { startsAt: hoursAgo(LIVE_WINDOW_HOURS) },
    [CapabilityId.WalletBalance],
  );
  await createHistoryGrantRow(
    ownerId,
    toCitizenGrantee(historyViewer!.citizen!.id),
    undefined,
    [CapabilityId.WalletBalance],
  );
  const { context } = createTestApplicationContext();
  const owners = await Promise.all(
    [liveViewer, historyViewer, viewerWithoutGrant].map(
      async (viewer) => (await listAuecWalletOwners(context, viewer!)).owners,
    ),
  );

  // Only a live grant: only the last 8 hours, with their first balance as the baseline
  expect(owners[0]).toEqual([
    {
      citizen: { id: ownerId, handle: "owner" },
      hasLiveAccess: true,
      hasHistoryAccess: false,
      hasLogEntriesAccess: false,
    },
  ]);
  await expect(readLiveBalance(liveViewer!, ownerId)).resolves.toEqual({
    points: [
      { time: hoursAgo(2), balance: 0 },
      { time: hoursAgo(1), balance: 500 },
    ],
    sums: {
      revenue: 500n,
      expenses: 0n,
      profit: 500n,
      lastBalance: 500n,
    },
    comparisonSums: null,
    isIncomplete: false,
    isComparisonIncomplete: false,
  });

  // Only a history grant: all balances except the last 8 hours
  expect(owners[1]).toEqual([
    {
      citizen: { id: ownerId, handle: "owner" },
      hasLiveAccess: false,
      hasHistoryAccess: true,
      hasLogEntriesAccess: false,
    },
  ]);
  await expect(readLiveBalance(historyViewer!, ownerId)).resolves.toEqual({
    points: [
      { time: hoursAgo(20), balance: 1_300 },
      { time: hoursAgo(10), balance: 2_000 },
    ],
    sums: {
      revenue: 700n,
      expenses: 0n,
      profit: 700n,
      lastBalance: 2_000n,
    },
    comparisonSums: {
      revenue: 500n,
      expenses: 300n,
      profit: 200n,
      lastBalance: 1_200n,
    },
    isIncomplete: false,
    isComparisonIncomplete: false,
  });

  // Without a grant, the owner is not listed, and a direct read gives no balance
  expect(owners[2]).toEqual([]);
  await expect(readLiveBalance(viewerWithoutGrant!, ownerId)).resolves.toEqual({
    points: [],
    sums: null,
    comparisonSums: null,
    isIncomplete: false,
    isComparisonIncomplete: false,
  });
  await expect(
    listAuecWalletGameEnvironments(context, viewerWithoutGrant!, {
      owner_citizen_id: ownerId,
    }),
  ).resolves.toEqual({ gameEnvironments: [], hasMoreGameEnvironments: false });
});

test("the log entries need a grant on log_entries, and give only the aUEC types of the game environment and the range", async () => {
  const owner = await createCitizenActor("owner", WALLET_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  const createEntry = async (
    eventAt: Date,
    type: LogAnalyzerEntryType,
    gameEnvironment: string | null,
  ) => {
    const data = await createLogEntryRowData(ownerId, eventAt);
    await prisma.logAnalyzerEntry.create({
      data: {
        ...data,
        type,
        hash: await createLogEntryHash(type, data.rawLine),
        gameEnvironment,
      },
    });
  };
  await createEntry(hoursAgo(30), LogAnalyzerEntryType.ShopPurchase, "LIVE");
  await createEntry(hoursAgo(10), LogAnalyzerEntryType.ShopPurchase, "LIVE");
  await createEntry(hoursAgo(5), LogAnalyzerEntryType.ShopPurchase, "PTU");
  await createEntry(
    hoursAgo(1),
    LogAnalyzerEntryType.FundsAwardedNotification,
    "LIVE",
  );
  await createEntry(
    getTimeBeforeNow(30 * MINUTE_MILLISECONDS),
    LogAnalyzerEntryType.JoinPu,
    "LIVE",
  );

  const [walletViewer, logViewer] = await Promise.all(
    ["walletViewer", "logViewer"].map((handle) =>
      createCitizenActor(handle, WALLET_PERMISSIONS),
    ),
  );
  await createHistoryGrantRow(
    ownerId,
    toCitizenGrantee(walletViewer!.citizen!.id),
    undefined,
    [CapabilityId.WalletBalance],
  );
  await createHistoryGrantRow(
    ownerId,
    toCitizenGrantee(logViewer!.citizen!.id),
    undefined,
    [CapabilityId.WalletBalance, CapabilityId.LogEntries],
  );
  const { context } = createTestApplicationContext();
  const readEntries = async (viewer: Actor) => {
    const { entries, nextPageCursor } = await readAuecWalletLogEntries(
      context,
      viewer,
      { owner_citizen_id: ownerId, game_environment: "LIVE", ...LAST_DAY },
    );
    expect(nextPageCursor).toBeNull();

    return entries.map(({ type, eventAt }) => ({ type, eventAt }));
  };

  // Newest first
  await expect(readEntries(owner)).resolves.toEqual([
    {
      type: LogAnalyzerEntryType.FundsAwardedNotification,
      eventAt: hoursAgo(1),
    },
    { type: LogAnalyzerEntryType.ShopPurchase, eventAt: hoursAgo(10) },
  ]);
  // The history grant on log_entries gives only the entries before the live window
  await expect(readEntries(logViewer!)).resolves.toEqual([
    { type: LogAnalyzerEntryType.ShopPurchase, eventAt: hoursAgo(10) },
  ]);
  await expect(readEntries(walletViewer!)).resolves.toEqual([]);

  const { owners } = await listAuecWalletOwners(context, walletViewer!);
  expect(owners).toMatchObject([{ hasLogEntriesAccess: false }]);
  const { owners: logViewerOwners } = await listAuecWalletOwners(
    context,
    logViewer!,
  );
  expect(logViewerOwners).toMatchObject([{ hasLogEntriesAccess: true }]);
});

test("stops at the maximum of changes, marks the range or the comparison range as incomplete and reduces a long series", async () => {
  const owner = await createCitizenActor("owner", WALLET_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  // A change each 30 seconds
  const rowCount = 2_500;
  const firstObservedAt = hoursAgo(23);
  await createFieldHistoryPeriod(
    ownerId,
    Array.from({ length: rowCount }, (_, index) => [
      new Date(firstObservedAt.getTime() + index * 30 * 1000),
      (index % 2) * 1_000 + index,
    ]),
  );
  const lastBalance = BigInt(((rowCount - 1) % 2) * 1_000 + rowCount - 1);

  const complete = await readLiveBalance(owner, ownerId);
  expect(complete).toMatchObject({
    sums: { lastBalance },
    isIncomplete: false,
    isComparisonIncomplete: false,
  });
  expect(complete.points.length).toBeLessThanOrEqual(2_000);
  expect(complete.points.at(-1)?.balance).toBe(Number(lastBalance));

  const incomplete = await readLiveBalance(owner, ownerId, LAST_DAY, 1_000);
  expect(incomplete).toMatchObject({
    sums: { lastBalance: 1_999n },
    isIncomplete: true,
    isComparisonIncomplete: false,
  });
  expect(incomplete.points).toHaveLength(1_000);

  // Only the comparison range has more changes than the maximum
  await expect(
    readLiveBalance(
      owner,
      ownerId,
      {
        start: hoursAgo(1),
        end: TEST_NOW,
        comparison: { start: hoursAgo(24), end: hoursAgo(1) },
      },
      1_000,
    ),
  ).resolves.toMatchObject({
    sums: null,
    comparisonSums: { lastBalance: 1_999n },
    isIncomplete: false,
    isComparisonIncomplete: true,
  });
});
