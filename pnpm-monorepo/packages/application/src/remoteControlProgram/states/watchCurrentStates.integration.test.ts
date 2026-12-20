import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  GranteeKind,
  LIVE_UPDATE_INTERVALS,
  STATE_CAPABILITY_IDS,
  StateReadAccess,
  WatchLeaseRenewal,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import { createTestRelayService } from "../../../test/relayService.js";
import {
  createCitizenActor,
  createClearedCitizen,
  createHistoryGrantRow,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  getTimeAfterNow,
  HOUR_MILLISECONDS,
  IN_ONE_HOUR,
  ONE_HOUR_AGO,
  toCitizenGrantee,
} from "../../../test/remoteControlProgram.js";
import { endWatchLease } from "../grants/endWatchLease.js";
import { findWatchedOwners } from "../grants/findWatchedOwners.js";
import { findWatchingViewers } from "../grants/findWatchingViewers.js";
import { renewWatchLease } from "../grants/renewWatchLease.js";
import {
  MAXIMUM_WATCH_LEASES_PER_VIEWER,
  WATCH_LEASE_MILLISECONDS,
  WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
} from "../grants/watchLease.js";
import {
  watchCurrentStates,
  watchCurrentStatesInputSchema,
} from "./watchCurrentStates.js";

/** The permissions of a viewer of the lineup status and of an owner */
const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const WATCHED_CAPABILITY_IDS = [
  CapabilityId.PlayerStatus,
  CapabilityId.WalletBalance,
];

const FAST = {
  updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.fastMilliseconds,
};
const SLOW = {
  updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.slowMilliseconds,
};

beforeEach(async () => {
  await truncateAllTables();
});

const createInput = (ownerCitizenIds: string[], renewLease = true) =>
  watchCurrentStatesInputSchema.parse({
    consumer_id: crypto.randomUUID(),
    owner_citizen_ids: ownerCitizenIds,
    capability_ids: WATCHED_CAPABILITY_IDS,
    renew_lease: renewLease,
  });

test("renews the leases of all capabilities before the snapshot, and gives the end of each live access", async () => {
  const role = await prisma.role.create({ data: { name: "Pilots" } });
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS, [
    role.id,
  ]);
  const [firstOwner, secondOwner, historyOwner, notSharingOwner] =
    await Promise.all(
      ["firstOwner", "secondOwner", "historyOwner", "notSharingOwner"].map(
        (handle) => createClearedCitizen(handle, STATE_PERMISSIONS),
      ),
    );
  const inTwoHours = getTimeAfterNow(2 * HOUR_MILLISECONDS);
  await createShareGrantRow(
    firstOwner!.id,
    EVERYONE_GRANTEE,
    { startsAt: ONE_HOUR_AGO, endsAt: IN_ONE_HOUR },
    [CapabilityId.PlayerStatus],
  );
  await createShareGrantRow(
    firstOwner!.id,
    toCitizenGrantee(viewer.citizen!.id),
    { startsAt: ONE_HOUR_AGO },
    [CapabilityId.WalletBalance],
  );
  // The latest end of the live grants that give the access
  await createShareGrantRow(
    secondOwner!.id,
    EVERYONE_GRANTEE,
    { startsAt: ONE_HOUR_AGO, endsAt: IN_ONE_HOUR },
    WATCHED_CAPABILITY_IDS,
  );
  await createShareGrantRow(
    secondOwner!.id,
    { granteeKind: GranteeKind.role, granteeRoleIds: [role.id] },
    { startsAt: ONE_HOUR_AGO, endsAt: inTwoHours },
    WATCHED_CAPABILITY_IDS,
  );
  // A history grant gives no live access, thus it has no end of the live access
  await createHistoryGrantRow(
    historyOwner!.id,
    EVERYONE_GRANTEE,
    undefined,
    WATCHED_CAPABILITY_IDS,
  );
  const { context } = createTestApplicationContext({
    relay: createTestRelayService().relay,
  });
  const ownerCitizenIds = [
    firstOwner!.id,
    secondOwner!.id,
    historyOwner!.id,
    notSharingOwner!.id,
  ];
  const input = createInput(ownerCitizenIds);

  const output = await watchCurrentStates(context, viewer, input, SLOW);

  expect(output.renewal).toEqual({
    status: WatchLeaseRenewal.Renewed,
    lease: {
      consumerId: input.consumer_id,
      capabilityIds: WATCHED_CAPABILITY_IDS,
      ownerCitizenIds,
      expiresAt: new Date(TEST_NOW.getTime() + WATCH_LEASE_MILLISECONDS),
      renewalIntervalMilliseconds: WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
      isContinuous: false,
    },
  });
  expect(output.serverTime).toEqual(TEST_NOW);
  expect(
    output.states.map(({ ownerId, capabilityId, access, accessEndsAt }) => ({
      ownerId,
      capabilityId,
      access,
      accessEndsAt,
    })),
  ).toEqual([
    {
      ownerId: firstOwner!.id,
      capabilityId: CapabilityId.PlayerStatus,
      access: StateReadAccess.Granted,
      accessEndsAt: IN_ONE_HOUR,
    },
    {
      ownerId: firstOwner!.id,
      capabilityId: CapabilityId.WalletBalance,
      access: StateReadAccess.Granted,
      accessEndsAt: null,
    },
    ...WATCHED_CAPABILITY_IDS.map((capabilityId) => ({
      ownerId: secondOwner!.id,
      capabilityId,
      access: StateReadAccess.Granted,
      accessEndsAt: inTwoHours,
    })),
    ...[historyOwner!.id, notSharingOwner!.id].flatMap((ownerId) =>
      WATCHED_CAPABILITY_IDS.map((capabilityId) => ({
        ownerId,
        capabilityId,
        access:
          ownerId === historyOwner!.id
            ? StateReadAccess.Granted
            : StateReadAccess.NotShared,
        accessEndsAt: null,
      })),
    ),
  ]);

  // The relay sends the new states of the owners to the viewer
  const viewers = await findWatchingViewers(context, {
    ownerCitizenId: firstOwner!.id,
    capabilityIds: STATE_CAPABILITY_IDS,
  });
  expect(
    WATCHED_CAPABILITY_IDS.map((capabilityId) =>
      viewers.get(capabilityId)?.map(({ viewerCitizenId }) => viewerCitizenId),
    ),
  ).toEqual([[viewer.citizen!.id], [viewer.citizen!.id]]);

  // The renewal of the next request is one update
  await expect(
    watchCurrentStates(context, viewer, input, SLOW),
  ).resolves.toMatchObject({
    renewal: {
      status: WatchLeaseRenewal.Renewed,
      lease: { isContinuous: true },
    },
  });
});

test("reads the snapshot without a renewal, without a relay service and with too many leases", async () => {
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  const owner = await createClearedCitizen("owner", STATE_PERMISSIONS);
  await createShareGrantRow(owner.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  const expectedSnapshot = {
    serverTime: TEST_NOW,
    states: [
      {
        ownerId: owner.id,
        capabilityId: CapabilityId.PlayerStatus,
        access: StateReadAccess.Granted,
        state: null,
        accessEndsAt: null,
      },
      {
        ownerId: owner.id,
        capabilityId: CapabilityId.WalletBalance,
        access: StateReadAccess.NotShared,
        state: null,
        accessEndsAt: null,
      },
    ],
  };
  const { relay } = createTestRelayService();

  await expect(
    watchCurrentStates(
      createTestApplicationContext({ relay }).context,
      viewer,
      createInput([owner.id], false),
      SLOW,
    ),
  ).resolves.toEqual({
    renewal: { status: WatchLeaseRenewal.NotRequested },
    ...expectedSnapshot,
  });
  await expect(
    watchCurrentStates(
      createTestApplicationContext().context,
      viewer,
      createInput([owner.id]),
      SLOW,
    ),
  ).resolves.toEqual({
    renewal: { status: WatchLeaseRenewal.WithoutRelay },
    ...expectedSnapshot,
  });
  await expect(prisma.remoteControlProgramWatchLease.count()).resolves.toBe(0);

  await prisma.remoteControlProgramWatchLease.createMany({
    data: Array.from({ length: MAXIMUM_WATCH_LEASES_PER_VIEWER }, () => ({
      viewerId: viewer.citizen!.id,
      capabilityId: CapabilityId.WalletBalance,
      consumerId: crypto.randomUUID(),
      expiresAt: IN_ONE_HOUR,
    })),
  });
  await expect(
    watchCurrentStates(
      createTestApplicationContext({ relay }).context,
      viewer,
      createInput([owner.id]),
      SLOW,
    ),
  ).resolves.toEqual({
    renewal: { status: WatchLeaseRenewal.TooManyLeases },
    ...expectedSnapshot,
  });
});

test("the smallest interval of the consumers of a viewer counts, and the relay service hears about each change of the leases except a normal renewal", async () => {
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  const viewerId = viewer.citizen!.id;
  const owner = await createClearedCitizen("owner", STATE_PERMISSIONS);
  await createShareGrantRow(owner.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  const { relay, changedViewerCitizenIds } = createTestRelayService();
  const { context } = createTestApplicationContext({ relay });
  const findViewer = async () =>
    (
      await findWatchingViewers(context, {
        ownerCitizenId: owner.id,
        capabilityIds: [CapabilityId.PlayerStatus],
      })
    ).get(CapabilityId.PlayerStatus)?.[0];
  const lineup = createInput([owner.id]);
  const gameMfd = createInput([owner.id]);

  await watchCurrentStates(context, viewer, lineup, SLOW);
  await watchCurrentStates(context, viewer, lineup, SLOW);
  expect(changedViewerCitizenIds).toEqual([viewerId]);
  await expect(findViewer()).resolves.toMatchObject({
    ...SLOW,
    hasLeaseWithoutInterval: false,
  });

  await watchCurrentStates(context, viewer, gameMfd, SLOW);
  // The same lease with a different interval
  await watchCurrentStates(context, viewer, gameMfd, FAST);
  expect(changedViewerCitizenIds).toHaveLength(3);
  await expect(findViewer()).resolves.toMatchObject(FAST);

  await endWatchLease(context, viewer, {
    consumer_id: gameMfd.consumer_id,
    capability_ids: [CapabilityId.PlayerStatus],
  });
  expect(changedViewerCitizenIds).toHaveLength(4);
  await expect(findViewer()).resolves.toMatchObject(SLOW);

  // A lease without an interval does not start the live lane
  await prisma.remoteControlProgramWatchLease.updateMany({
    data: { updateIntervalMilliseconds: null },
  });
  await expect(findViewer()).resolves.toMatchObject({
    updateIntervalMilliseconds: null,
    hasLeaseWithoutInterval: true,
  });

  // A feed has no live lane
  await renewWatchLease(context, viewer, {
    consumer_id: crypto.randomUUID(),
    capability_id: CapabilityId.LogEntries,
    owner_citizen_ids: [],
  });
  expect(changedViewerCitizenIds).toHaveLength(4);

  await expect(
    findWatchedOwners(context, {
      viewerCitizenId: viewerId,
      capabilityIds: STATE_CAPABILITY_IDS,
      ownerCitizenIds: ["other", owner.id],
    }),
  ).resolves.toEqual([owner.id]);
});
