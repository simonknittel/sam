import { CapabilityId } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  createFieldHistoryPeriod,
  createHistoryGrantRow,
  createShareGrantRow,
  getTimeBeforeNow,
  HOUR_MILLISECONDS,
  toCitizenGrantee,
  TWO_HOURS_AGO,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  readStateFieldHistory,
  StateFieldHistorySelection,
  type StateFieldHistoryRowSelection,
} from "./readStateFieldHistory.js";

const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const hoursAgo = (hours: number) => getTimeBeforeNow(hours * HOUR_MILLISECONDS);

beforeEach(async () => {
  await truncateAllTables();
});

const readBalance = (
  viewer: Actor,
  ownerId: string,
  {
    start,
    gameEnvironment,
    selection = {
      kind: StateFieldHistorySelection.Oldest,
      maximumRows: 100,
    },
  }: {
    readonly start?: Date;
    readonly gameEnvironment?: string | null;
    readonly selection?: StateFieldHistoryRowSelection;
  } = {},
) =>
  readStateFieldHistory(
    createTestApplicationContext().context,
    viewer,
    {
      owner_citizen_id: ownerId,
      capability_id: CapabilityId.WalletBalance,
      field_path: "balance",
      game_environment: gameEnvironment,
    },
    { start, end: TEST_NOW },
    selection,
  );

test("gives the own history, the live window of a live grant and the older history of a history grant", async () => {
  const [owner, liveViewer, historyViewer, viewerWithoutGrant] =
    await Promise.all(
      ["owner", "liveViewer", "historyViewer", "viewerWithoutGrant"].map(
        (handle) => createCitizenActor(handle, STATE_PERMISSIONS),
      ),
    );
  const ownerId = owner!.citizen!.id;
  await createShareGrantRow(
    ownerId,
    toCitizenGrantee(liveViewer!.citizen!.id),
    { startsAt: TWO_HOURS_AGO },
    [CapabilityId.WalletBalance],
  );
  await createHistoryGrantRow(
    ownerId,
    toCitizenGrantee(historyViewer!.citizen!.id),
    undefined,
    [CapabilityId.WalletBalance],
  );
  await createFieldHistoryPeriod(
    ownerId,
    [
      [hoursAgo(10), 100],
      [hoursAgo(9), 200],
      [hoursAgo(5), 300],
      [hoursAgo(1), 400],
    ],
    { endedAt: hoursAgo(0.5) },
  );

  await expect(readBalance(owner!, ownerId)).resolves.toEqual({
    rows: [
      { observedAt: hoursAgo(10), value: 100, isPeriodStart: true },
      { observedAt: hoursAgo(9), value: 200, isPeriodStart: false },
      { observedAt: hoursAgo(5), value: 300, isPeriodStart: false },
      { observedAt: hoursAgo(1), value: 400, isPeriodStart: false },
    ],
    observedTimeRanges: [{ startedAt: hoursAgo(10), endedAt: hoursAgo(0.5) }],
    isIncomplete: false,
    visibleTimes: [{ gte: undefined, lt: undefined }],
  });

  // The value at the start of the grant, and not the time of its change
  await expect(readBalance(liveViewer!, ownerId)).resolves.toMatchObject({
    rows: [
      { observedAt: TWO_HOURS_AGO, value: 300, isPeriodStart: true },
      { observedAt: hoursAgo(1), value: 400, isPeriodStart: false },
    ],
    observedTimeRanges: [{ startedAt: TWO_HOURS_AGO, endedAt: hoursAgo(0.5) }],
  });
  await expect(readBalance(historyViewer!, ownerId)).resolves.toMatchObject({
    rows: [{ value: 100 }, { value: 200 }],
    observedTimeRanges: [{ startedAt: hoursAgo(10), endedAt: hoursAgo(8) }],
  });
  await expect(readBalance(viewerWithoutGrant!, ownerId)).resolves.toEqual({
    rows: [],
    observedTimeRanges: [],
    isIncomplete: false,
    visibleTimes: [],
  });

  await expect(
    readBalance(
      createTestActor({
        userId: liveViewer!.userId,
        citizen: liveViewer!.citizen,
        permissionStrings: ["login;manage"],
      }),
      ownerId,
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
});

test("a value before a gap does not continue into the range, and the game environment selects the periods", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  // The game closed before the start of the range
  await createFieldHistoryPeriod(ownerId, [[hoursAgo(5), 100]], {
    endedAt: hoursAgo(4),
  });
  await createFieldHistoryPeriod(ownerId, [[hoursAgo(2), 200]], {
    endedAt: hoursAgo(1),
  });
  await createFieldHistoryPeriod(ownerId, [[hoursAgo(6), 5]], {
    gameEnvironment: "PTU",
    endedAt: hoursAgo(2),
  });
  await createFieldHistoryPeriod(ownerId, [[hoursAgo(0.5), 7]], {
    gameEnvironment: null,
  });

  for (const [gameEnvironment, expectedRows] of [
    ["LIVE", [[2, 200]]],
    ["PTU", [[3, 5]]],
    [null, [[0.5, 7]]],
    [
      undefined,
      [
        [3, 5],
        [2, 200],
        [0.5, 7],
      ],
    ],
  ] as const) {
    const { rows } = await readBalance(owner, ownerId, {
      start: hoursAgo(3),
      gameEnvironment,
    });
    expect(rows).toMatchObject(
      expectedRows.map(([hours, value]) => ({
        observedAt: hoursAgo(hours),
        value,
      })),
    );
  }
});

test("a limit keeps the oldest or the newest rows, and a graph keeps each peak, each low and each time without a value", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  const start = hoursAgo(1);
  const at = (seconds: number) => new Date(start.getTime() + seconds * 1_000);
  // One change each second, with one peak, one low and one time without a value
  const getValue = (second: number) => {
    if (second === 700) return 9_999;
    if (second === 1_500) return -50;
    if (second === 2_000) return null;
    return 100 + (second % 7);
  };
  await createFieldHistoryPeriod(
    ownerId,
    Array.from({ length: 3_000 }, (_, second) => [
      at(second),
      getValue(second),
    ]),
  );

  const oldest = await readBalance(owner, ownerId, {
    start,
    selection: { kind: StateFieldHistorySelection.Oldest, maximumRows: 2 },
  });
  expect(oldest).toMatchObject({
    rows: [{ observedAt: at(0) }, { observedAt: at(1) }],
    isIncomplete: true,
  });

  // The oldest row of the newest rows is the start of its period
  await expect(
    readBalance(owner, ownerId, {
      start,
      selection: { kind: StateFieldHistorySelection.Newest, maximumRows: 2 },
    }),
  ).resolves.toMatchObject({
    rows: [
      { observedAt: at(2_998), isPeriodStart: true },
      { observedAt: at(2_999), isPeriodStart: false },
    ],
    observedTimeRanges: [{ startedAt: at(2_998), endedAt: at(2_999) }],
    isIncomplete: true,
  });

  const graph = await readBalance(owner, ownerId, {
    start,
    selection: { kind: StateFieldHistorySelection.Graph, start, partCount: 20 },
  });
  expect(graph.isIncomplete).toBe(false);
  expect(graph.rows.length).toBeLessThanOrEqual(20 * 4 + 3);
  expect(graph.rows).toEqual(
    expect.arrayContaining(
      [0, 700, 1_500, 1_999, 2_000, 2_001, 2_999].map((second) =>
        expect.objectContaining({
          observedAt: at(second),
          value: getValue(second),
        }),
      ),
    ),
  );
  const times = graph.rows.map(({ observedAt }) => observedAt.getTime());
  expect(times).toEqual(times.toSorted((first, second) => first - second));
});
