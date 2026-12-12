import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/browser";
import {
  CapabilityId,
  GranteeKind,
  ReadAccessRefusal,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { eventAccessData } from "../../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import {
  CLEARED_ADMIN_USER,
  createCitizenWithPermissions,
} from "../../../test/citizensWithPermissions.js";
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
import {
  loadReadAccessOfViewerToCapability,
  loadReadAccessToOwner,
  type WatchingCitizen,
} from "./loadReadAccess.js";

beforeEach(async () => {
  await truncateAllTables();
});

/** The access to the entries of one capability */
const loadAccessToOwner = async (
  context: ReturnType<typeof createTestApplicationContext>["context"],
  {
    ownerCitizenId,
    capabilityId,
    viewers,
  }: {
    readonly ownerCitizenId: string;
    readonly capabilityId: CapabilityId;
    readonly viewers: readonly WatchingCitizen[];
  },
) =>
  (
    await loadReadAccessToOwner(context, {
      ownerCitizenId,
      viewersByCapabilityId: new Map([[capabilityId, viewers]]),
    })
  ).get(capabilityId) ?? new Map();

/**
 * The viewer has a role. The owners share with the viewer through each
 * grantee kind, and through grants that give no access now.
 */
const createSharingCitizens = async () => {
  const viewerRole = await prisma.role.create({ data: { name: "Pilots" } });
  const viewer = await createClearedCitizen("viewer", VIEWER_PERMISSIONS, [
    viewerRole.id,
  ]);
  const [citizenGrantOwner, roleGrantOwner, everyoneGrantOwner] =
    await Promise.all(
      ["citizenGrantOwner", "roleGrantOwner", "everyoneGrantOwner"].map(
        (handle) => createCitizenWithPermissions(handle, VIEWER_PERMISSIONS),
      ),
    );
  const [revokedGrantOwner, expiredGrantOwner, deletedOwner] =
    await Promise.all(
      ["revokedGrantOwner", "expiredGrantOwner", "deletedOwner"].map((handle) =>
        createCitizenWithPermissions(handle, VIEWER_PERMISSIONS),
      ),
    );

  await createShareGrantRow(citizenGrantOwner!.id, toCitizenGrantee(viewer.id));
  await createShareGrantRow(
    roleGrantOwner!.id,
    { granteeKind: GranteeKind.role, granteeRoleIds: [viewerRole.id] },
    { startsAt: ONE_HOUR_AGO, endsAt: IN_ONE_HOUR },
  );
  await createShareGrantRow(everyoneGrantOwner!.id, EVERYONE_GRANTEE);
  await createShareGrantRow(revokedGrantOwner!.id, EVERYONE_GRANTEE, {
    startsAt: ONE_HOUR_AGO,
    revokedAt: TEST_NOW,
  });
  await createShareGrantRow(
    expiredGrantOwner!.id,
    toCitizenGrantee(viewer.id),
    { startsAt: new Date(ONE_HOUR_AGO.getTime() - 1), endsAt: TEST_NOW },
  );
  await createShareGrantRow(deletedOwner!.id, EVERYONE_GRANTEE);
  await prisma.citizen.update({
    where: { id: deletedOwner!.id },
    data: { deletedAt: TEST_NOW },
  });

  return {
    viewer,
    viewerRoleId: viewerRole.id,
    citizenGrantOwner: citizenGrantOwner!,
    roleGrantOwner: roleGrantOwner!,
    everyoneGrantOwner: everyoneGrantOwner!,
    revokedGrantOwner: revokedGrantOwner!,
    expiredGrantOwner: expiredGrantOwner!,
  };
};

test("gives one viewer the own entries and the entries of the owners with a valid grant", async () => {
  const citizens = await createSharingCitizens();
  const viewer = createTestActor({
    userId: citizens.viewer.userId!,
    citizen: citizens.viewer,
    permissionStrings: VIEWER_PERMISSIONS,
    roleIds: [citizens.viewerRoleId],
  });
  const { context } = createTestApplicationContext();

  const access = await loadReadAccessOfViewerToCapability(context, viewer, {
    capabilityId: CapabilityId.LogEntries,
  });

  expect(Object.fromEntries(access.accessByOwnerCitizenId)).toEqual({
    [citizens.viewer.id]: {
      isGranted: true,
      liveTimeRange: { start: null, end: null },
      hasHistory: true,
    },
    [citizens.citizenGrantOwner.id]: {
      isGranted: true,
      liveTimeRange: { start: ONE_HOUR_AGO, end: null },
      hasHistory: false,
    },
    [citizens.roleGrantOwner.id]: {
      isGranted: true,
      liveTimeRange: { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
      hasHistory: false,
    },
    [citizens.everyoneGrantOwner.id]: {
      isGranted: true,
      liveTimeRange: { start: ONE_HOUR_AGO, end: null },
      hasHistory: false,
    },
  });

  const requested = await loadReadAccessOfViewerToCapability(context, viewer, {
    capabilityId: CapabilityId.LogEntries,
    ownerCitizenIds: [
      citizens.revokedGrantOwner.id,
      citizens.expiredGrantOwner.id,
    ],
  });
  expect(Object.fromEntries(requested.accessByOwnerCitizenId)).toEqual({
    [citizens.revokedGrantOwner.id]: {
      isGranted: false,
      refusal: ReadAccessRefusal.NoValidGrant,
    },
    [citizens.expiredGrantOwner.id]: {
      isGranted: false,
      refusal: ReadAccessRefusal.NoValidGrant,
    },
  });
});

test("gives the access of many viewers to one owner, with the current roles", async () => {
  const citizens = await createSharingCitizens();
  const otherViewer = await createClearedCitizen("otherViewer");
  const { context } = createTestApplicationContext();
  const input = {
    ownerCitizenId: citizens.roleGrantOwner.id,
    capabilityId: CapabilityId.LogEntries,
    viewers: [
      citizens.viewer.id,
      otherViewer.id,
      citizens.roleGrantOwner.id,
    ].map((citizenId) => ({ citizenId, adminMode: false })),
  };

  const access = await loadAccessToOwner(context, input);
  expect(Object.fromEntries(access)).toEqual({
    [citizens.viewer.id]: {
      isGranted: true,
      liveTimeRange: { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
      hasHistory: false,
    },
    [otherViewer.id]: {
      isGranted: false,
      refusal: ReadAccessRefusal.NoValidGrant,
    },
    // The owner does not pass the clearance page: no user
    [citizens.roleGrantOwner.id]: {
      isGranted: false,
      refusal: ReadAccessRefusal.RemoteControlProgramPermissionMissing,
    },
  });

  // The role grant follows the roles at the time of each access
  await prisma.roleAssignment.deleteMany({
    where: { citizenId: citizens.viewer.id, roleId: citizens.viewerRoleId },
  });
  const turnedOff = createTestApplicationContext({
    isRemoteControlProgramTurnedOff: async () => true,
  }).context;

  expect(
    (await loadAccessToOwner(context, input)).get(citizens.viewer.id),
  ).toEqual({ isGranted: false, refusal: ReadAccessRefusal.NoValidGrant });
  await expect(
    loadAccessToOwner(turnedOff, {
      ...input,
      viewers: [{ citizenId: otherViewer.id, adminMode: false }],
    }),
  ).resolves.toEqual(
    new Map([
      [
        otherViewer.id,
        { isGranted: false, refusal: ReadAccessRefusal.ProgramTurnedOff },
      ],
    ]),
  );
});

test("gives no access to a viewer who does not pass the clearance page or misses remoteControlProgram;use", async () => {
  const owner = await createClearedCitizen("owner");
  await createShareGrantRow(owner.id, EVERYONE_GRANTEE);
  const cleared = await createClearedCitizen("cleared");
  const withoutClearance = await createClearedCitizen("withoutClearance", [
    "remoteControlProgram;use",
    "logAnalyzer;read",
  ]);
  const [
    banned,
    unconfirmed,
    withoutTwoFactor,
    withoutConsumerPermission,
    withoutRemoteControlProgramUse,
  ] = await Promise.all([
    createClearedCitizen("banned"),
    createClearedCitizen("unconfirmed"),
    createClearedCitizen("withoutTwoFactor", [
      ...VIEWER_PERMISSIONS,
      "role;manage",
    ]),
    createClearedCitizen("withoutConsumerPermission", [
      "login;manage",
      "remoteControlProgram;use",
    ]),
    createClearedCitizen("withoutRemoteControlProgramUse", [
      "login;manage",
      "logAnalyzer;read",
    ]),
  ]);
  // Without a user, the citizen does not pass the clearance page
  const withoutUser = await createCitizenWithPermissions(
    "withoutUser",
    VIEWER_PERMISSIONS,
  );
  await prisma.user.update({
    where: { id: banned!.userId! },
    data: { bannedAt: TEST_NOW },
  });
  await prisma.user.update({
    where: { id: unconfirmed!.userId! },
    data: { emailVerified: null },
  });
  const { context } = createTestApplicationContext();

  const access = await loadAccessToOwner(context, {
    ownerCitizenId: owner.id,
    capabilityId: CapabilityId.LogEntries,
    viewers: [
      cleared,
      withoutClearance,
      banned!,
      unconfirmed!,
      withoutTwoFactor!,
      withoutConsumerPermission!,
      withoutRemoteControlProgramUse!,
      withoutUser,
    ].map(({ id }) => ({ citizenId: id, adminMode: false })),
  });

  expect(
    Array.from(access).flatMap(([citizenId, { isGranted }]) =>
      isGranted ? [citizenId] : [],
    ),
    // The consumer checks its own permission, for example `logAnalyzer;read`
  ).toEqual([cleared.id, withoutConsumerPermission!.id]);
});

test("lets admin mode replace the permissions of an admin, but never a grant", async () => {
  const owner = await createClearedCitizen("owner");
  const everyoneGrantOwner = await createClearedCitizen("everyoneGrantOwner");
  await createShareGrantRow(everyoneGrantOwner.id, EVERYONE_GRANTEE);
  // No role at all
  const admin = await prisma.citizen.create({
    data: { handle: "admin", ...CLEARED_ADMIN_USER },
  });
  // Admin mode of the lease, but no admin (for example not an admin anymore)
  const member = await createClearedCitizen("member", ["login;manage"]);
  const adminActor = createTestActor({
    userId: admin.userId!,
    citizen: admin,
    adminMode: true,
  });
  const { context } = createTestApplicationContext();
  const granted = {
    isGranted: true,
    liveTimeRange: { start: ONE_HOUR_AGO, end: null },
    hasHistory: false,
  };
  const noGrant = { isGranted: false, refusal: ReadAccessRefusal.NoValidGrant };
  const noPermission = {
    isGranted: false,
    refusal: ReadAccessRefusal.RemoteControlProgramPermissionMissing,
  };
  const loadAccessOfViewers = async (
    ownerCitizenId: string,
    adminMode: boolean,
  ) =>
    Object.fromEntries(
      await loadAccessToOwner(context, {
        ownerCitizenId,
        capabilityId: CapabilityId.LogEntries,
        viewers: [admin, member].map(({ id }) => ({
          citizenId: id,
          adminMode,
        })),
      }),
    );

  const accessOfAdmin = await loadReadAccessOfViewerToCapability(
    context,
    adminActor,
    {
      capabilityId: CapabilityId.LogEntries,
      ownerCitizenIds: [owner.id, everyoneGrantOwner.id],
    },
  );
  expect(Object.fromEntries(accessOfAdmin.accessByOwnerCitizenId)).toEqual({
    [owner.id]: noGrant,
    [everyoneGrantOwner.id]: granted,
  });

  await expect(loadAccessOfViewers(owner.id, true)).resolves.toEqual({
    [admin.id]: noGrant,
    [member.id]: noPermission,
  });
  await expect(
    loadAccessOfViewers(everyoneGrantOwner.id, true),
  ).resolves.toEqual({ [admin.id]: granted, [member.id]: noPermission });
  await expect(
    loadAccessOfViewers(everyoneGrantOwner.id, false),
  ).resolves.toEqual({ [admin.id]: noPermission, [member.id]: noPermission });
});

/**
 * The members of an event: an organizer, a manager, an active participant
 * and a participation from Discord without a citizen. A citizen who
 * cancelled, a citizen with `event;manage` and an outsider are no members.
 */
const createEventWithMembers = async () => {
  const [organizer, manager, participant, discordParticipant] =
    await Promise.all(
      ["organizer", "manager", "participant", "discordParticipant"].map(
        (handle) => createClearedCitizen(handle),
      ),
    );
  const [cancelledParticipant, eventManager, outsider] = await Promise.all([
    createClearedCitizen("cancelledParticipant"),
    createClearedCitizen("eventManager", [
      ...VIEWER_PERMISSIONS,
      "event;manage",
    ]),
    createClearedCitizen("outsider"),
  ]);
  // The relay reads the Discord id from the account of the user
  await prisma.account.create({
    data: {
      userId: discordParticipant!.userId!,
      type: "oauth",
      provider: "discord",
      providerAccountId: "discord-participant",
    },
  });
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Operation",
      startTime: TEST_NOW,
      ...eventAccessData({
        ownerId: organizer!.id,
        managerIds: [manager!.id],
      }),
      participants: {
        create: [
          { source: EventSource.APP, citizenId: participant!.id },
          {
            source: EventSource.APP,
            citizenId: cancelledParticipant.id,
            cancelledAt: ONE_HOUR_AGO,
          },
          {
            source: EventSource.DISCORD,
            discordUserId: "discord-participant",
          },
        ],
      },
    },
  });

  return {
    event,
    members: [organizer!, manager!, participant!, discordParticipant!],
    participant: participant!,
    discordParticipant: discordParticipant!,
    noMembers: [cancelledParticipant, eventManager, outsider],
  };
};

test("gives the members of an event the live data of a grant to the event participants, at the time of each access, through both paths", async () => {
  const owner = await createClearedCitizen("owner");
  const { event, members, participant, discordParticipant, noMembers } =
    await createEventWithMembers();
  const eventGrantee = {
    granteeKind: GranteeKind.event_participants,
    granteeEventId: event.id,
  } as const;
  await createShareGrantRow(owner.id, eventGrantee);
  // The members of an event get only live grants
  await createHistoryGrantRow(owner.id, eventGrantee);
  const { context } = createTestApplicationContext();
  const viewers = [...members, ...noMembers];
  const granted = {
    isGranted: true,
    liveTimeRange: { start: ONE_HOUR_AGO, end: null },
    hasHistory: false,
  };
  const noGrant = { isGranted: false, refusal: ReadAccessRefusal.NoValidGrant };

  /** The access through the read of the app and through the relay */
  const loadAccess = async () => {
    const accessOfViewers = await Promise.all(
      viewers.map(async (viewer) => {
        const { accessByOwnerCitizenId } =
          await loadReadAccessOfViewerToCapability(
            context,
            createTestActor({
              userId: viewer.userId!,
              citizen: viewer,
              permissionStrings: VIEWER_PERMISSIONS,
              discordUserId:
                viewer.id === discordParticipant.id
                  ? "discord-participant"
                  : null,
            }),
            {
              capabilityId: CapabilityId.LogEntries,
              ownerCitizenIds: [owner.id],
            },
          );

        return [viewer.id, accessByOwnerCitizenId.get(owner.id)] as const;
      }),
    );
    const accessToOwner = await loadAccessToOwner(context, {
      ownerCitizenId: owner.id,
      capabilityId: CapabilityId.LogEntries,
      viewers: viewers.map(({ id }) => ({ citizenId: id, adminMode: false })),
    });
    expect(Object.fromEntries(accessToOwner)).toEqual(
      Object.fromEntries(accessOfViewers),
    );

    return Object.fromEntries(accessOfViewers);
  };

  await expect(loadAccess()).resolves.toEqual({
    ...Object.fromEntries(members.map(({ id }) => [id, granted])),
    ...Object.fromEntries(noMembers.map(({ id }) => [id, noGrant])),
  });

  // The membership counts at the time of each access
  await prisma.eventParticipant.updateMany({
    where: { eventId: event.id, citizenId: participant.id },
    data: { cancelledAt: TEST_NOW },
  });
  await expect(loadAccess()).resolves.toMatchObject({
    [participant.id]: noGrant,
    [discordParticipant.id]: granted,
  });

  // A deleted event gives no access
  await prisma.event.update({
    where: { id: event.id },
    data: { deletedAt: TEST_NOW },
  });
  await expect(loadAccess()).resolves.toEqual(
    Object.fromEntries(viewers.map(({ id }) => [id, noGrant])),
  );
});
