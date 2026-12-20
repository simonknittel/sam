import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  getLiveWindowStart,
  GranteeKind,
  LIVE_UPDATE_INTERVALS,
  STATE_CAPABILITY_IDS,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { CLEARED_ADMIN_USER } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createClearedCitizen,
  createHistoryGrantRow,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  IN_ONE_HOUR,
  ONE_HOUR_AGO,
  toCitizenGrantee,
  VIEWER_PERMISSIONS,
} from "../../../test/remoteControlProgram.js";
import { ConflictError } from "../../errors.js";
import { endWatchLease } from "./endWatchLease.js";
import { findWatchingViewers } from "./findWatchingViewers.js";
import { renewWatchLease, renewWatchLeases } from "./renewWatchLease.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";
import {
  MAXIMUM_WATCH_LEASES_PER_VIEWER,
  WATCH_LEASE_MILLISECONDS,
  WATCH_LEASE_OVERDUE_MILLISECONDS,
  WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
} from "./watchLease.js";

const LEASE_EXPIRY = new Date(TEST_NOW.getTime() + WATCH_LEASE_MILLISECONDS);

const LIVE_WINDOW_START = getLiveWindowStart(TEST_NOW);

beforeEach(async () => {
  await truncateAllTables();
});

const createLease = (
  viewerId: string,
  {
    ownerIds = [],
    expiresAt = LEASE_EXPIRY,
  }: { ownerIds?: string[]; expiresAt?: Date } = {},
) =>
  prisma.remoteControlProgramWatchLease.create({
    data: {
      viewerId,
      capabilityId: CapabilityId.LogEntries,
      consumerId: crypto.randomUUID(),
      ownerIds,
      expiresAt,
    },
  });

/** The viewers of one capability */
const findViewersOfCapability = async (
  context: ReturnType<typeof createTestApplicationContext>["context"],
  ownerCitizenId: string,
  capabilityId = CapabilityId.LogEntries,
) =>
  (
    await findWatchingViewers(context, {
      ownerCitizenId,
      capabilityIds: [capabilityId],
    })
  ).get(capabilityId) ?? [];

const findViewerRanges = async (
  context: ReturnType<typeof createTestApplicationContext>["context"],
  ownerCitizenId: string,
) =>
  Object.fromEntries(
    (await findViewersOfCapability(context, ownerCitizenId)).map((viewer) => [
      viewer.viewerCitizenId,
      viewer.visibleTimeRanges,
    ]),
  );

test("renews and ends the lease of one consumer, tells when the relay can have skipped entries, and limits the leases of a viewer", async () => {
  const citizen = await createClearedCitizen("viewer");
  const viewer = createTestActor({
    userId: citizen.userId!,
    citizen,
    permissionStrings: VIEWER_PERMISSIONS,
  });
  const { context } = createTestApplicationContext();
  const consumerId = crypto.randomUUID();
  const watchAll = {
    consumer_id: consumerId,
    capability_id: CapabilityId.LogEntries,
    owner_citizen_ids: [],
  };
  const watchOne = { ...watchAll, owner_citizen_ids: ["owner1", "owner1"] };

  await expect(renewWatchLease(context, viewer, watchAll)).resolves.toEqual({
    consumerId,
    capabilityId: CapabilityId.LogEntries,
    ownerCitizenIds: [],
    expiresAt: LEASE_EXPIRY,
    renewalIntervalMilliseconds: WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
    isContinuous: false,
  });
  // All owners cover one owner, but one owner does not cover all owners
  await expect(
    renewWatchLease(context, viewer, watchOne),
  ).resolves.toMatchObject({
    ownerCitizenIds: ["owner1"],
    isContinuous: true,
  });
  await expect(
    renewWatchLease(context, viewer, watchAll),
  ).resolves.toMatchObject({
    isContinuous: false,
  });
  await expect(
    renewWatchLease(
      createTestApplicationContext({
        now: new Date(LEASE_EXPIRY.getTime() + 1),
      }).context,
      viewer,
      watchAll,
    ),
  ).resolves.toMatchObject({ isContinuous: false });

  await expect(
    endWatchLease(context, viewer, {
      consumer_id: consumerId,
      capability_ids: [CapabilityId.LogEntries],
    }),
  ).resolves.toEqual({ isEnded: true });
  await expect(prisma.remoteControlProgramWatchLease.count()).resolves.toBe(0);

  // The expired leases do not count
  const otherConsumerIds = Array.from(
    { length: MAXIMUM_WATCH_LEASES_PER_VIEWER },
    () => crypto.randomUUID(),
  );
  await prisma.remoteControlProgramWatchLease.createMany({
    data: otherConsumerIds.map((otherConsumerId) => ({
      viewerId: citizen.id,
      capabilityId: CapabilityId.LogEntries,
      consumerId: otherConsumerId,
      expiresAt: LEASE_EXPIRY,
    })),
  });
  await createLease(citizen.id, { expiresAt: TEST_NOW });
  await expect(renewWatchLease(context, viewer, watchAll)).rejects.toThrow(
    new ConflictError(ShareGrantErrorMessage.TooManyWatchLeases),
  );
  // A consumer with a lease can always renew it. Only the renewal of a new or a wider lease deletes the expired leases.
  await expect(
    renewWatchLease(context, viewer, {
      ...watchAll,
      consumer_id: otherConsumerIds[0]!,
    }),
  ).resolves.toMatchObject({ isContinuous: true });
  await expect(prisma.remoteControlProgramWatchLease.count()).resolves.toBe(
    MAXIMUM_WATCH_LEASES_PER_VIEWER + 1,
  );
  // The consumer closed without an end of its lease
  await prisma.remoteControlProgramWatchLease.updateMany({
    where: { consumerId: otherConsumerIds[1]! },
    data: {
      expiresAt: new Date(
        LEASE_EXPIRY.getTime() - WATCH_LEASE_OVERDUE_MILLISECONDS - 1,
      ),
    },
  });
  await expect(
    renewWatchLease(context, viewer, watchAll),
  ).resolves.toMatchObject({ isContinuous: false });
  await expect(prisma.remoteControlProgramWatchLease.count()).resolves.toBe(
    MAXIMUM_WATCH_LEASES_PER_VIEWER,
  );
});

test("renews the leases of all capabilities of a consumer with one update, and needs the transaction only for a new or a wider lease", async () => {
  const statePermissions = ["login;manage", "remoteControlProgram;use"];
  const citizen = await createClearedCitizen("viewer", statePermissions);
  const viewer = createTestActor({
    userId: citizen.userId!,
    citizen,
    permissionStrings: statePermissions,
  });
  const consumerId = crypto.randomUUID();
  const input = {
    consumerId,
    capabilityIds: [CapabilityId.PlayerStatus],
    ownerCitizenIds: ["owner1", "owner2"],
    updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.slowMilliseconds,
  };
  const findLeases = () =>
    prisma.remoteControlProgramWatchLease.findMany({
      where: { viewerId: citizen.id, consumerId },
      select: {
        capabilityId: true,
        ownerIds: true,
        updateIntervalMilliseconds: true,
        expiresAt: true,
      },
      orderBy: { capabilityId: "asc" },
    });
  const { updateIntervalMilliseconds } = input;

  await expect(
    renewWatchLeases(createTestApplicationContext().context, viewer, input),
  ).resolves.toEqual({
    consumerId,
    capabilityIds: [CapabilityId.PlayerStatus],
    ownerCitizenIds: ["owner1", "owner2"],
    expiresAt: LEASE_EXPIRY,
    renewalIntervalMilliseconds: WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
    isContinuous: false,
  });

  // The expired lease of a closed consumer stays until a renewal needs the transaction
  const expiredLease = await prisma.remoteControlProgramWatchLease.create({
    data: {
      viewerId: citizen.id,
      capabilityId: CapabilityId.PlayerStatus,
      consumerId: crypto.randomUUID(),
      expiresAt: TEST_NOW,
    },
  });
  const oneMinuteLater = new Date(
    TEST_NOW.getTime() + WATCH_LEASE_RENEWAL_INTERVAL_MILLISECONDS,
  );
  const laterContext = createTestApplicationContext({
    now: oneMinuteLater,
  }).context;
  const laterExpiry = new Date(
    oneMinuteLater.getTime() + WATCH_LEASE_MILLISECONDS,
  );

  // Fewer owners: the update renews the lease
  await expect(
    renewWatchLeases(laterContext, viewer, {
      ...input,
      ownerCitizenIds: ["owner1"],
    }),
  ).resolves.toMatchObject({ isContinuous: true, expiresAt: laterExpiry });
  await expect(findLeases()).resolves.toEqual(
    input.capabilityIds.map((capabilityId) => ({
      capabilityId,
      ownerIds: ["owner1"],
      updateIntervalMilliseconds,
      expiresAt: laterExpiry,
    })),
  );
  await expect(
    prisma.remoteControlProgramWatchLease.count({
      where: { id: expiredLease.id },
    }),
  ).resolves.toBe(1);

  // More owners and a new capability: the transaction
  await expect(
    renewWatchLeases(laterContext, viewer, {
      ...input,
      capabilityIds: [...input.capabilityIds, CapabilityId.WalletBalance],
    }),
  ).resolves.toMatchObject({ isContinuous: false, expiresAt: laterExpiry });
  await expect(findLeases()).resolves.toEqual(
    [CapabilityId.PlayerStatus, CapabilityId.WalletBalance].map(
      (capabilityId) => ({
        capabilityId,
        ownerIds: ["owner1", "owner2"],
        updateIntervalMilliseconds,
        expiresAt: laterExpiry,
      }),
    ),
  );
  await expect(
    prisma.remoteControlProgramWatchLease.count({
      where: { id: expiredLease.id },
    }),
  ).resolves.toBe(0);
});

test("combines the leases of the consumers of one viewer", async () => {
  const citizen = await createClearedCitizen("viewer");
  const [firstOwner, secondOwner, thirdOwner] = await Promise.all(
    ["firstOwner", "secondOwner", "thirdOwner"].map((handle) =>
      createClearedCitizen(handle),
    ),
  );
  for (const owner of [firstOwner, secondOwner, thirdOwner])
    await createShareGrantRow(owner!.id, toCitizenGrantee(citizen.id));
  const viewer = createTestActor({
    userId: citizen.userId!,
    citizen,
    permissionStrings: VIEWER_PERMISSIONS,
  });
  const { context } = createTestApplicationContext();
  const firstConsumerId = crypto.randomUUID();
  const secondConsumerId = crypto.randomUUID();
  const findViewerIds = async (ownerCitizenId: string) =>
    (await findViewersOfCapability(context, ownerCitizenId)).map(
      (watchingViewer) => watchingViewer.viewerCitizenId,
    );

  await renewWatchLease(context, viewer, {
    consumer_id: firstConsumerId,
    capability_id: CapabilityId.LogEntries,
    owner_citizen_ids: [firstOwner!.id],
  });
  await renewWatchLease(context, viewer, {
    consumer_id: secondConsumerId,
    capability_id: CapabilityId.LogEntries,
    owner_citizen_ids: [firstOwner!.id, secondOwner!.id],
  });

  // The owners of the two leases combine, and the viewer is in the result once
  await expect(findViewerIds(firstOwner!.id)).resolves.toEqual([citizen.id]);
  await expect(findViewerIds(secondOwner!.id)).resolves.toEqual([citizen.id]);
  await expect(findViewerIds(thirdOwner!.id)).resolves.toEqual([]);

  // The end of one consumer does not stop the delivery through the other lease
  await endWatchLease(context, viewer, {
    consumer_id: secondConsumerId,
    capability_ids: [CapabilityId.LogEntries],
  });
  await expect(findViewerIds(firstOwner!.id)).resolves.toEqual([citizen.id]);
  await expect(findViewerIds(secondOwner!.id)).resolves.toEqual([]);
});

test("gives the viewers with a valid lease and a valid grant, with their time ranges", async () => {
  const role = await prisma.role.create({ data: { name: "Pilots" } });
  const owner = await createClearedCitizen("owner");
  const citizenGrantViewer = await createClearedCitizen("citizenGrantViewer");
  const roleGrantViewer = await createClearedCitizen(
    "roleGrantViewer",
    VIEWER_PERMISSIONS,
    [role.id],
  );
  const historyGrantViewer = await createClearedCitizen("historyGrantViewer");
  const [withoutLease, expiredLease, otherOwnerLease] = await Promise.all([
    createClearedCitizen("withoutLease"),
    createClearedCitizen("expiredLease"),
    createClearedCitizen("otherOwnerLease"),
  ]);

  // A start in the past shares the older entries
  await createShareGrantRow(owner.id, toCitizenGrantee(citizenGrantViewer.id));
  await createShareGrantRow(
    owner.id,
    { granteeKind: GranteeKind.role, granteeRoleIds: [role.id] },
    { startsAt: ONE_HOUR_AGO, endsAt: IN_ONE_HOUR },
  );
  await createHistoryGrantRow(
    owner.id,
    toCitizenGrantee(historyGrantViewer.id),
  );
  for (const viewer of [withoutLease, expiredLease, otherOwnerLease])
    await createShareGrantRow(owner.id, toCitizenGrantee(viewer!.id));

  await createLease(owner.id);
  await createLease(citizenGrantViewer.id);
  await createLease(historyGrantViewer.id);
  await createLease(roleGrantViewer.id, { ownerIds: [owner.id] });
  await createLease(expiredLease!.id, { expiresAt: TEST_NOW });
  await createLease(otherOwnerLease!.id, { ownerIds: [citizenGrantViewer.id] });
  const { context } = createTestApplicationContext();

  await expect(findViewerRanges(context, owner.id)).resolves.toEqual({
    // The owner watches the own entries from the other runtimes
    [owner.id]: [{ start: null, end: null }],
    [citizenGrantViewer.id]: [{ start: ONE_HOUR_AGO, end: null }],
    [roleGrantViewer.id]: [{ start: ONE_HOUR_AGO, end: IN_ONE_HOUR }],
    // A history grant gives no live entries
    [historyGrantViewer.id]: [{ start: null, end: LIVE_WINDOW_START }],
  });
});

test("keeps the admin mode of the last renewal in the lease", async () => {
  const owner = await createClearedCitizen("owner");
  const admin = await prisma.citizen.create({
    data: { handle: "admin", ...CLEARED_ADMIN_USER },
  });
  const adminActor = createTestActor({
    userId: admin.userId!,
    citizen: admin,
    adminMode: true,
  });
  const { context } = createTestApplicationContext();
  const input = {
    consumer_id: crypto.randomUUID(),
    capability_id: CapabilityId.LogEntries,
    owner_citizen_ids: [],
  };

  await renewWatchLease(context, adminActor, input);
  await createShareGrantRow(owner.id, EVERYONE_GRANTEE);
  await expect(findViewerRanges(context, owner.id)).resolves.toEqual({
    [admin.id]: [{ start: ONE_HOUR_AGO, end: null }],
  });

  // A consumer in a different browser, without admin mode: the other lease still has it
  const actorWithoutAdminMode = createTestActor({
    userId: admin.userId!,
    citizen: admin,
    permissionStrings: VIEWER_PERMISSIONS,
    admin: true,
  });
  await renewWatchLease(context, actorWithoutAdminMode, {
    ...input,
    consumer_id: crypto.randomUUID(),
  });
  await expect(findViewerRanges(context, owner.id)).resolves.toEqual({
    [admin.id]: [{ start: ONE_HOUR_AGO, end: null }],
  });

  // Without admin mode, the delivery needs the permissions of the roles
  await renewWatchLease(context, actorWithoutAdminMode, input);
  await expect(findViewerRanges(context, owner.id)).resolves.toEqual({});
});

test("gives the viewers of a state with one lease for each capability, without a permission of the consumer", async () => {
  const owner = await createClearedCitizen("owner");
  const statePermissions = ["login;manage", "remoteControlProgram;use"];
  const viewer = await createClearedCitizen("viewer", statePermissions);
  await createShareGrantRow(owner.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  const { context } = createTestApplicationContext();
  const viewerActor = createTestActor({
    userId: viewer.userId!,
    citizen: viewer,
    permissionStrings: statePermissions,
  });
  const consumerId = crypto.randomUUID();

  for (const capabilityId of [
    CapabilityId.PlayerStatus,
    CapabilityId.WalletBalance,
  ])
    await renewWatchLease(context, viewerActor, {
      consumer_id: consumerId,
      capability_id: capabilityId,
      owner_citizen_ids: [owner.id],
    });

  // One lookup for all states, like the state delivery of the relay service
  const findViewerIdsOfStates = async () =>
    Object.fromEntries(
      Array.from(
        await findWatchingViewers(context, {
          ownerCitizenId: owner.id,
          capabilityIds: STATE_CAPABILITY_IDS,
        }),
        ([capabilityId, viewers]) => [
          capabilityId,
          viewers.map((watchingViewer) => watchingViewer.viewerCitizenId),
        ],
      ),
    );

  // The grant gives only `player_status`
  expect(await findViewerIdsOfStates()).toEqual({
    [CapabilityId.PlayerStatus]: [viewer.id],
    [CapabilityId.WalletBalance]: [],
    [CapabilityId.Location]: [],
    [CapabilityId.GameSession]: [],
  });

  await endWatchLease(context, viewerActor, {
    consumer_id: consumerId,
    capability_ids: [CapabilityId.PlayerStatus],
  });
  expect(await findViewerIdsOfStates()).toEqual({
    [CapabilityId.PlayerStatus]: [],
    [CapabilityId.WalletBalance]: [],
    [CapabilityId.Location]: [],
    [CapabilityId.GameSession]: [],
  });
});
