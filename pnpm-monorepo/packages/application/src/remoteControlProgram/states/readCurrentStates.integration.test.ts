import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  LIVE_WINDOW_HOURS,
  PLAYER_STATUS_CAPABILITY,
  StateReadAccess,
  WALLET_BALANCE_CAPABILITY,
  type StateValue,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test, vi } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  createClearedCitizen,
  createHistoryGrantRow,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  getTimeBeforeNow,
  GRPC_FRAME_FIXTURES,
  HOUR_MILLISECONDS,
  PLAYER_STATUS_VALUE,
  toCitizenGrantee,
  WALLET_BALANCE_VALUE,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  readCurrentStates,
  readCurrentStatesInputSchema,
} from "./readCurrentStates.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

/** The permissions of a viewer of the lineup status and of an owner */
const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

beforeEach(async () => {
  await truncateAllTables();
});

/** A current state without the use case of the upload */
const createCurrentStateRow = (
  ownerId: string,
  stateValue: StateValue,
  observedAt: Date,
  runtimeId = RUNTIME_ID,
) =>
  prisma.remoteControlProgramCurrentState.create({
    data: {
      ownerId,
      capabilityId: stateValue.capability_id,
      connectorId: ConnectorId.Grpc,
      runtimeId,
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilityVersion: stateValue.capability_version,
      mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
      value: stateValue.value,
      gameEnvironment: "LIVE",
      gameBuild: null,
      observedAt,
      receivedAt: observedAt,
    },
  });

const playerStatus = (heartRate: number): StateValue => ({
  capability_id: CapabilityId.PlayerStatus,
  capability_version: PLAYER_STATUS_CAPABILITY.version,
  value: {
    ...PLAYER_STATUS_VALUE,
    vitals: { ...PLAYER_STATUS_VALUE.vitals!, heart_rate: heartRate },
  },
});

const WALLET_BALANCE: StateValue = {
  capability_id: CapabilityId.WalletBalance,
  capability_version: WALLET_BALANCE_CAPABILITY.version,
  value: WALLET_BALANCE_VALUE,
};

const read = (
  viewer: Actor,
  ownerCitizenIds: string[],
  capabilityIds: CapabilityId[] = [
    CapabilityId.PlayerStatus,
    CapabilityId.WalletBalance,
  ],
  context = createTestApplicationContext().context,
) =>
  readCurrentStates(
    context,
    viewer,
    readCurrentStatesInputSchema.parse({
      owner_citizen_ids: ownerCitizenIds,
      capability_ids: capabilityIds,
    }),
  );

/** The capability, the access and the value of each entry */
const summarize = ({ states }: Awaited<ReturnType<typeof read>>) =>
  states.map(({ ownerId, capabilityId, access, state }) => ({
    ownerId,
    capabilityId,
    access,
    value: state?.value ?? null,
  }));

test("gives the owner the newest own value of all runtimes, and no value for a capability without a stored value", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  await createCurrentStateRow(
    ownerId,
    playerStatus(70),
    getTimeBeforeNow(2_000),
  );
  await createCurrentStateRow(
    ownerId,
    playerStatus(80),
    getTimeBeforeNow(1_000),
    OTHER_RUNTIME_ID,
  );

  const snapshot = await read(owner, [ownerId]);

  expect(snapshot.serverTime).toEqual(TEST_NOW);
  expect(snapshot.states).toEqual([
    {
      ownerId,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.Granted,
      state: {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: PLAYER_STATUS_CAPABILITY.version,
        value: playerStatus(80).value,
        owner_id: ownerId,
        connector_id: ConnectorId.Grpc,
        observed_at: getTimeBeforeNow(1_000).toISOString(),
        received_at: getTimeBeforeNow(1_000).toISOString(),
        game_environment: "LIVE",
        game_build: null,
      },
      accessEndsAt: null,
    },
    {
      ownerId,
      capabilityId: CapabilityId.WalletBalance,
      access: StateReadAccess.Granted,
      state: null,
      accessEndsAt: null,
    },
  ]);
});

test("warns about a stored value of a newer version of the capability, and gives no value", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  // The value also matches the current schema: only the version differs. A
  // version above the catalog is not expected, for example after the
  // rollback of a release. No capability of the catalog has an older version
  // yet.
  const newerVersion = PLAYER_STATUS_CAPABILITY.version + 1;
  await prisma.remoteControlProgramCurrentState.create({
    data: {
      ownerId,
      capabilityId: CapabilityId.PlayerStatus,
      connectorId: ConnectorId.Grpc,
      runtimeId: RUNTIME_ID,
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilityVersion: newerVersion,
      mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
      value: PLAYER_STATUS_VALUE,
      observedAt: TEST_NOW,
      receivedAt: TEST_NOW,
    },
  });
  const warn = vi.fn();
  const { context } = createTestApplicationContext({
    log: { info: vi.fn(), warn, error: vi.fn() },
  });

  const snapshot = await read(owner, [ownerId], undefined, context);

  expect(snapshot.states).toEqual(
    [CapabilityId.PlayerStatus, CapabilityId.WalletBalance].map(
      (capabilityId) => ({
        ownerId,
        capabilityId,
        access: StateReadAccess.Granted,
        state: null,
        accessEndsAt: null,
      }),
    ),
  );
  expect(warn.mock.calls).toEqual([
    [
      "A stored current state does not match the catalog",
      {
        ownerCitizenId: ownerId,
        capabilityId: CapabilityId.PlayerStatus,
        capabilityVersion: newerVersion,
        issuePaths: ["capability_version"],
      },
    ],
  ]);
});

test("gives a viewer the values of a valid grant, and tells not_shared without a grant", async () => {
  const sharingOwner = await createClearedCitizen("sharing", STATE_PERMISSIONS);
  const otherOwner = await createClearedCitizen("other", STATE_PERMISSIONS);
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  // A grant to everyone for `player_status` only, since one hour ago
  await createShareGrantRow(
    sharingOwner.id,
    EVERYONE_GRANTEE,
    { startsAt: getTimeBeforeNow(HOUR_MILLISECONDS) },
    [CapabilityId.PlayerStatus],
  );
  // A grant for `wallet_balance` to a different citizen
  await createShareGrantRow(
    otherOwner.id,
    toCitizenGrantee(sharingOwner.id),
    { startsAt: getTimeBeforeNow(HOUR_MILLISECONDS) },
    [CapabilityId.WalletBalance],
  );
  await createCurrentStateRow(sharingOwner.id, playerStatus(70), TEST_NOW);
  await createCurrentStateRow(sharingOwner.id, WALLET_BALANCE, TEST_NOW);
  await createCurrentStateRow(otherOwner.id, playerStatus(90), TEST_NOW);
  await createCurrentStateRow(otherOwner.id, WALLET_BALANCE, TEST_NOW);

  expect(
    summarize(await read(viewer, [sharingOwner.id, otherOwner.id])),
  ).toEqual([
    {
      ownerId: sharingOwner.id,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.Granted,
      value: playerStatus(70).value,
    },
    {
      ownerId: sharingOwner.id,
      capabilityId: CapabilityId.WalletBalance,
      access: StateReadAccess.NotShared,
      value: null,
    },
    {
      ownerId: otherOwner.id,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.NotShared,
      value: null,
    },
    {
      ownerId: otherOwner.id,
      capabilityId: CapabilityId.WalletBalance,
      access: StateReadAccess.NotShared,
      value: null,
    },
  ]);

  // A grant gives no value from before its start (decision 8)
  await prisma.remoteControlProgramCurrentState.updateMany({
    where: { ownerId: sharingOwner.id },
    data: { observedAt: getTimeBeforeNow(2 * HOUR_MILLISECONDS) },
  });
  expect(
    summarize(
      await read(viewer, [sharingOwner.id], [CapabilityId.PlayerStatus]),
    ),
  ).toEqual([
    {
      ownerId: sharingOwner.id,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.Granted,
      value: null,
    },
  ]);

  // A history grant gives the current value only when it is older than the live window (decision 30)
  await createHistoryGrantRow(otherOwner.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  const readStatusOfOtherOwner = async () =>
    summarize(await read(viewer, [otherOwner.id], [CapabilityId.PlayerStatus]));
  const grantedStatus = (value: unknown) => [
    {
      ownerId: otherOwner.id,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.Granted,
      value,
    },
  ];
  expect(await readStatusOfOtherOwner()).toEqual(grantedStatus(null));
  await prisma.remoteControlProgramCurrentState.updateMany({
    where: { ownerId: otherOwner.id },
    data: {
      observedAt: getTimeBeforeNow((LIVE_WINDOW_HOURS + 1) * HOUR_MILLISECONDS),
    },
  });
  expect(await readStatusOfOtherOwner()).toEqual(
    grantedStatus(playerStatus(90).value),
  );
});

test("gives no data without the permission and when the switch is off", async () => {
  const owner = await createClearedCitizen("owner", STATE_PERMISSIONS);
  await createShareGrantRow(owner.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);

  await expect(
    read(
      createTestActor({
        userId: viewer.userId,
        citizen: viewer.citizen,
        permissionStrings: ["login;manage"],
      }),
      [owner.id],
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
  await expect(
    read(
      viewer,
      [owner.id],
      [CapabilityId.PlayerStatus],
      createTestApplicationContext({
        isRemoteControlProgramTurnedOff: async () => true,
      }).context,
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff),
  );
});
