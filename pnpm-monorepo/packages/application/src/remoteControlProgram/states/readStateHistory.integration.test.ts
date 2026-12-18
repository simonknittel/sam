import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  GAME_SESSION_CAPABILITY,
  GameSessionState,
  LIVE_WINDOW_HOURS,
  LOCATION_CAPABILITY,
  PLAYER_STATUS_CAPABILITY,
  WALLET_BALANCE_CAPABILITY,
  type PlayerStatusValue,
  type StateValue,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  createClearedCitizen,
  createHistoryGrantRow,
  createShareGrantRow,
  createStateHistoryRowContext,
  createWalletBalanceHistoryRow,
  createWalletBalanceHistoryRowData,
  DAY_MILLISECONDS,
  GAME_SESSION_VALUE,
  getTimeBeforeNow,
  HOUR_MILLISECONDS,
  LOCATION_VALUE,
  MINUTE_MILLISECONDS,
  PLAYER_STATUS_VALUE,
  PLAYER_VITALS,
  toCitizenGrantee,
  TRACKED_CONTRACT,
  TURRET_VEHICLE,
  TWO_HOURS_AGO,
  WEAPONS_STATUS,
} from "../../../test/remoteControlProgram.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  MAXIMUM_STATE_HISTORY_ROWS_PER_READ,
  readStateHistory,
  readStateHistoryInputSchema,
} from "./readStateHistory.js";
import { createStateHistoryRow } from "./stateHistory.js";

/** The permissions of a viewer of a later consumer of the history, and of an owner */
const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

/** One hour before the live window */
const HISTORY_OBSERVED_AT = getTimeBeforeNow(
  (LIVE_WINDOW_HOURS + 1) * HOUR_MILLISECONDS,
);
const LIVE_OBSERVED_AT = getTimeBeforeNow(HOUR_MILLISECONDS);

beforeEach(async () => {
  await truncateAllTables();
});

const readWalletBalanceHistory = (
  actor: Awaited<ReturnType<typeof createCitizenActor>>,
  input: Record<string, unknown> = {},
) =>
  readStateHistory(
    createTestApplicationContext().context,
    actor,
    readStateHistoryInputSchema.parse({
      capability_id: CapabilityId.WalletBalance,
      ...input,
    }),
  );

test("gives the raw rows of the own history, the live window of the live grants and the older rows of the history grants", async () => {
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  const viewerId = viewer.citizen!.id;
  const [liveOwner, historyOwner, ownerWithoutGrant] = await Promise.all(
    ["liveOwner", "historyOwner", "ownerWithoutGrant"].map((handle) =>
      createClearedCitizen(handle, STATE_PERMISSIONS),
    ),
  );
  await createShareGrantRow(
    liveOwner!.id,
    toCitizenGrantee(viewerId),
    { startsAt: TWO_HOURS_AGO },
    [CapabilityId.WalletBalance],
  );
  await createHistoryGrantRow(
    historyOwner!.id,
    toCitizenGrantee(viewerId),
    undefined,
    [CapabilityId.WalletBalance],
  );
  await createWalletBalanceHistoryRow(
    viewerId,
    getTimeBeforeNow(3 * DAY_MILLISECONDS),
  );
  for (const owner of [liveOwner, historyOwner, ownerWithoutGrant]) {
    await createWalletBalanceHistoryRow(owner!.id, HISTORY_OBSERVED_AT);
    await createWalletBalanceHistoryRow(owner!.id, LIVE_OBSERVED_AT);
  }

  const history = await readWalletBalanceHistory(viewer);

  expect(history).toEqual({
    capabilityId: CapabilityId.WalletBalance,
    rows: [
      [viewerId, getTimeBeforeNow(3 * DAY_MILLISECONDS)],
      [historyOwner!.id, HISTORY_OBSERVED_AT],
      [liveOwner!.id, LIVE_OBSERVED_AT],
    ].map(([ownerId, observedAt]) => ({
      ...createStateHistoryRowContext(ownerId as string, observedAt as Date),
      id: expect.any(String),
      capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
      balance: 3_000_000_000n,
    })),
    nextPageCursor: null,
  });

  // The list of the owners and the time window limit the rows
  const listed = await readWalletBalanceHistory(viewer, {
    owner_citizen_ids: [liveOwner!.id, ownerWithoutGrant!.id],
  });
  expect(listed.rows.map((row) => row.ownerId)).toEqual([liveOwner!.id]);
  const window = await readWalletBalanceHistory(viewer, {
    start: getTimeBeforeNow(DAY_MILLISECONDS),
    end: LIVE_OBSERVED_AT,
  });
  expect(window.rows.map((row) => row.ownerId)).toEqual([historyOwner!.id]);

  await expect(
    readWalletBalanceHistory(
      createTestActor({
        userId: viewer.userId,
        citizen: viewer.citizen,
        permissionStrings: ["login;manage"],
      }),
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
});

test("gives the rows page by page", async () => {
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  const firstObservedAt = getTimeBeforeNow(DAY_MILLISECONDS);
  await prisma.remoteControlProgramWalletBalanceHistory.createMany({
    data: Array.from(
      { length: MAXIMUM_STATE_HISTORY_ROWS_PER_READ + 1 },
      (_, index) =>
        createWalletBalanceHistoryRowData(
          viewer.citizen!.id,
          new Date(firstObservedAt.getTime() + index * MINUTE_MILLISECONDS),
          { balance: index },
        ),
    ),
  });

  const firstPage = await readWalletBalanceHistory(viewer);
  expect(firstPage.rows).toHaveLength(MAXIMUM_STATE_HISTORY_ROWS_PER_READ);
  expect(firstPage.nextPageCursor).not.toBeNull();

  const secondPage = await readWalletBalanceHistory(viewer, {
    page_cursor: firstPage.nextPageCursor,
  });
  expect(secondPage).toMatchObject({
    rows: [{ balance: BigInt(MAXIMUM_STATE_HISTORY_ROWS_PER_READ) }],
    nextPageCursor: null,
  });
});

test("gives only the changes of each owner and game environment, and compares only with the visible rows", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  const historyViewer = await createCitizenActor(
    "historyViewer",
    STATE_PERMISSIONS,
  );
  const liveViewer = await createCitizenActor("liveViewer", STATE_PERMISSIONS);
  const historyGrant = await createHistoryGrantRow(
    ownerId,
    toCitizenGrantee(historyViewer.citizen!.id),
    undefined,
    [CapabilityId.WalletBalance],
  );
  for (const viewer of [historyViewer, liveViewer])
    await createShareGrantRow(
      ownerId,
      toCitizenGrantee(viewer.citizen!.id),
      { startsAt: TWO_HOURS_AGO },
      [CapabilityId.WalletBalance],
    );

  // The rows before the live window are older data. The row of 5 hours ago is in the live window, but before the live grants.
  const rowNames = new Map<string, string>();
  for (const [name, hoursAgo, balance, gameEnvironment] of [
    ["live100", 12, 100, "LIVE"],
    ["live100Again", 11, 100, "LIVE"],
    ["ptu100", 10, 100, "PTU"],
    ["unknown100", 9.75, 100, null],
    ["live200", 9.5, 200, "LIVE"],
    ["hiddenLive300", 5, 300, "LIVE"],
    ["live200AfterHidden", 1, 200, "LIVE"],
    ["live200Again", 0.5, 200, "LIVE"],
    ["ptu100Again", 0.25, 100, "PTU"],
  ] as const) {
    const { id } = await createWalletBalanceHistoryRow(
      ownerId,
      getTimeBeforeNow(hoursAgo * HOUR_MILLISECONDS),
      { balance, gameEnvironment },
    );
    rowNames.set(id, name);
  }
  const readRowNames = async (
    viewer: typeof owner,
    input: Record<string, unknown>,
  ) =>
    (await readWalletBalanceHistory(viewer, input)).rows.map((row) =>
      rowNames.get(row.id),
    );

  await expect(readRowNames(owner, { changes_only: true })).resolves.toEqual([
    "live100",
    "ptu100",
    "unknown100",
    "live200",
    "hiddenLive300",
    "live200AfterHidden",
  ]);
  await expect(
    readRowNames(owner, { game_environment: "PTU" }),
  ).resolves.toEqual(["ptu100", "ptu100Again"]);
  await expect(
    readRowNames(owner, { game_environment: null }),
  ).resolves.toEqual(["unknown100"]);

  // The hidden row does not count, thus the next row is no change
  await expect(
    readRowNames(historyViewer, { changes_only: true }),
  ).resolves.toEqual(["live100", "ptu100", "unknown100", "live200"]);
  await expect(
    readRowNames(historyViewer, {
      changes_only: true,
      game_environment: "LIVE",
    }),
  ).resolves.toEqual(["live100", "live200"]);
  await expect(
    readRowNames(historyViewer, { changes_only: true, game_environment: null }),
  ).resolves.toEqual(["unknown100"]);
  // The first row of the time window is always a change
  await expect(
    readRowNames(historyViewer, {
      changes_only: true,
      start: getTimeBeforeNow(11.5 * HOUR_MILLISECONDS),
    }),
  ).resolves.toEqual(["live100Again", "ptu100", "unknown100", "live200"]);

  await expect(
    readRowNames(liveViewer, { game_environment: "LIVE" }),
  ).resolves.toEqual(["live200AfterHidden", "live200Again"]);
  await expect(
    readRowNames(liveViewer, { changes_only: true }),
  ).resolves.toEqual(["live200AfterHidden", "ptu100Again"]);

  await prisma.shareGrant.update({
    where: { id: historyGrant.id },
    data: { revokedAt: getTimeBeforeNow(MINUTE_MILLISECONDS) },
  });
  await expect(
    readRowNames(historyViewer, { changes_only: true }),
  ).resolves.toEqual(["live200AfterHidden", "ptu100Again"]);
});

test("gives the same changes for each size of the pages", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const firstObservedAt = getTimeBeforeNow(DAY_MILLISECONDS);
  // Each balance has two rows, thus the first page ends before a row without a change
  await prisma.remoteControlProgramWalletBalanceHistory.createMany({
    data: Array.from(
      { length: 2 * MAXIMUM_STATE_HISTORY_ROWS_PER_READ + 1 },
      (_, index) =>
        createWalletBalanceHistoryRowData(
          owner.citizen!.id,
          new Date(firstObservedAt.getTime() + index * MINUTE_MILLISECONDS),
          { balance: Math.floor(index / 2) },
        ),
    ),
  });

  const firstPage = await readWalletBalanceHistory(owner, {
    changes_only: true,
  });
  expect(firstPage.rows).toHaveLength(MAXIMUM_STATE_HISTORY_ROWS_PER_READ);
  expect(firstPage.nextPageCursor).not.toBeNull();
  const secondPage = await readWalletBalanceHistory(owner, {
    changes_only: true,
    page_cursor: firstPage.nextPageCursor,
  });
  expect(secondPage.nextPageCursor).toBeNull();

  expect([...firstPage.rows, ...secondPage.rows]).toMatchObject(
    Array.from(
      { length: MAXIMUM_STATE_HISTORY_ROWS_PER_READ + 1 },
      (_, index) => ({ balance: BigInt(index) }),
    ),
  );
});

test("compares all value columns of each state capability", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  const readChangedRows = (capabilityId: CapabilityId) =>
    readStateHistory(
      createTestApplicationContext().context,
      owner,
      readStateHistoryInputSchema.parse({
        capability_id: capabilityId,
        changes_only: true,
      }),
    );

  const createRows = (values: readonly StateValue[]) =>
    Promise.all(
      values.map((stateValue, index) =>
        createStateHistoryRow(
          prisma,
          stateValue,
          createStateHistoryRowContext(
            ownerId,
            getTimeBeforeNow((20 - index) * MINUTE_MILLISECONDS),
          ),
        ),
      ),
    );

  // A first row without parts has no value in the value columns, like the missing previous row
  const withoutParts: PlayerStatusValue = {
    vitals: null,
    vehicle: null,
    weapons: null,
    tracked_contract: null,
    last_life_event: null,
  };
  const inTurret = { ...PLAYER_STATUS_VALUE, vehicle: TURRET_VEHICLE };
  const withOneWeapon = {
    ...inTurret,
    weapons: { ...WEAPONS_STATUS, weapons: WEAPONS_STATUS.weapons.slice(0, 1) },
  };
  await createRows(
    [
      withoutParts,
      withoutParts,
      PLAYER_STATUS_VALUE,
      PLAYER_STATUS_VALUE,
      inTurret,
      { ...inTurret, vitals: { ...PLAYER_VITALS, heart_rate: 73 } },
      // A change of a list in a JSON column
      withOneWeapon,
      withOneWeapon,
      { ...withOneWeapon, tracked_contract: null },
    ].map((value) => ({
      capability_id: CapabilityId.PlayerStatus,
      capability_version: PLAYER_STATUS_CAPABILITY.version,
      value,
    })),
  );
  for (const [index, balance] of [1_000, 1_000, 2_000].entries())
    await createWalletBalanceHistoryRow(
      ownerId,
      getTimeBeforeNow((10 - index) * MINUTE_MILLISECONDS),
      { balance },
    );
  await createRows(
    [
      LOCATION_VALUE,
      LOCATION_VALUE,
      { ...LOCATION_VALUE, locations: LOCATION_VALUE.locations.slice(0, 1) },
      {
        ...LOCATION_VALUE,
        locations: LOCATION_VALUE.locations.slice(0, 1),
        jurisdiction: null,
      },
    ].map((value) => ({
      capability_id: CapabilityId.Location,
      capability_version: LOCATION_CAPABILITY.version,
      value,
    })),
  );
  await createRows(
    [
      GAME_SESSION_VALUE,
      GAME_SESSION_VALUE,
      { ...GAME_SESSION_VALUE, debug: null },
      { state: GameSessionState.FrontEnd, game_mode: null, debug: null },
    ].map((value) => ({
      capability_id: CapabilityId.GameSession,
      capability_version: GAME_SESSION_CAPABILITY.version,
      value,
    })),
  );

  await expect(
    readChangedRows(CapabilityId.PlayerStatus),
  ).resolves.toMatchObject({
    rows: [
      { vitalsHeartRate: null, vehicleSpeed: null, trackedContractId: null },
      {
        vitalsHeartRate: 72,
        vitalsPlayerName: "TestPilot",
        vehicleSpeed: 975,
        vehicleQuantumTravelDistanceMeters: 62_000_123_456.25,
        weaponsWeapons: WEAPONS_STATUS.weapons,
        trackedContractId: TRACKED_CONTRACT.id,
      },
      {
        vitalsHeartRate: 72,
        vehicleSpeed: 0,
        vehicleShieldsFaces: [1, 0.5],
        vehicleFlightSettings: TURRET_VEHICLE.flight_settings,
      },
      { vitalsHeartRate: 73, vehicleSpeed: 0 },
      { weaponsWeapons: WEAPONS_STATUS.weapons.slice(0, 1) },
      { trackedContractId: null, trackedContractTitle: null },
    ],
  });
  await expect(readChangedRows(CapabilityId.Location)).resolves.toMatchObject({
    rows: [
      {
        locations: LOCATION_VALUE.locations,
        jurisdictionId: "PeoplesAlliance",
      },
      { locations: LOCATION_VALUE.locations.slice(0, 1) },
      { jurisdictionId: null, jurisdictionName: null },
    ],
  });
  await expect(
    readChangedRows(CapabilityId.GameSession),
  ).resolves.toMatchObject({
    rows: [
      {
        state: GameSessionState.InGame,
        debugUniverseTime: 32_000_000_000_000n,
      },
      { state: GameSessionState.InGame, debugUniverseTime: null },
      { state: GameSessionState.FrontEnd, gameMode: null },
    ],
  });
  await expect(
    readChangedRows(CapabilityId.WalletBalance),
  ).resolves.toMatchObject({
    rows: [{ balance: 1_000n }, { balance: 2_000n }],
  });
});
