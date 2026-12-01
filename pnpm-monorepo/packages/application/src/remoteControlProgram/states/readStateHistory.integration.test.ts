import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  LIVE_WINDOW_HOURS,
  WALLET_BALANCE_CAPABILITY,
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
  DAY_MILLISECONDS,
  getTimeBeforeNow,
  HOUR_MILLISECONDS,
  MINUTE_MILLISECONDS,
  toCitizenGrantee,
  TWO_HOURS_AGO,
} from "../../../test/remoteControlProgram.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  MAXIMUM_STATE_HISTORY_ROWS_PER_READ,
  readStateHistory,
  readStateHistoryInputSchema,
} from "./readStateHistory.js";
import { createStateHistoryRow } from "./stateHistory.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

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

const createRowContext = (ownerId: string, observedAt: Date) => ({
  ownerId,
  runtimeId: RUNTIME_ID,
  connectorId: ConnectorId.Grpc,
  connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
  gameEnvironment: "LIVE",
  gameBuild: null,
  observedAt,
  receivedAt: observedAt,
});

const createWalletBalanceRow = (
  ownerId: string,
  observedAt: Date,
  balance = 3_000_000_000,
) =>
  createStateHistoryRow(
    prisma,
    {
      capability_id: CapabilityId.WalletBalance,
      capability_version: WALLET_BALANCE_CAPABILITY.version,
      value: { balance },
    },
    createRowContext(ownerId, observedAt),
  );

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
  await createWalletBalanceRow(
    viewerId,
    getTimeBeforeNow(3 * DAY_MILLISECONDS),
  );
  for (const owner of [liveOwner, historyOwner, ownerWithoutGrant]) {
    await createWalletBalanceRow(owner!.id, HISTORY_OBSERVED_AT);
    await createWalletBalanceRow(owner!.id, LIVE_OBSERVED_AT);
  }

  const history = await readWalletBalanceHistory(viewer);

  expect(history).toEqual({
    capabilityId: CapabilityId.WalletBalance,
    rows: [
      [viewerId, getTimeBeforeNow(3 * DAY_MILLISECONDS)],
      [historyOwner!.id, HISTORY_OBSERVED_AT],
      [liveOwner!.id, LIVE_OBSERVED_AT],
    ].map(([ownerId, observedAt]) => ({
      ...createRowContext(ownerId as string, observedAt as Date),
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
      (_, index) => ({
        ...createRowContext(
          viewer.citizen!.id,
          new Date(firstObservedAt.getTime() + index * MINUTE_MILLISECONDS),
        ),
        capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
        balance: BigInt(index),
      }),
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
