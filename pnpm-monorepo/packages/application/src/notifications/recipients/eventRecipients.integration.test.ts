import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createAccessGrants,
  eventAccessData,
} from "../../../test/accessData.js";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import {
  createCitizenWithInheritedPermissions,
  createCitizenWithPermissions,
} from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findEventCitizenRecipient } from "./eventCitizen.js";
import { findEventCreatedRecipients } from "./eventCreated.js";
import {
  findEventDeletedRecipients,
  findEventParticipantRecipients,
} from "./eventParticipants.js";

const NOTIFIABLE_PERMISSION_STRINGS = ["login;manage", "event;read"];

const createRestrictedEvent = async () => {
  const visibilityRole = await prisma.role.create({
    data: { name: "Visibility role" },
  });
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: TEST_NOW,
      ...eventAccessData({
        ownerId: null,
        isPublic: false,
        viewerRoleIds: [visibilityRole.id],
      }),
    },
  });

  return { event, visibilityRole };
};

const toSortedCitizenIds = (
  recipients: readonly { readonly citizenId: string }[] | undefined,
) => recipients?.map((recipient) => recipient.citizenId).toSorted();

beforeEach(async () => {
  await truncateAllTables();
});

test("a restricted event reaches the citizens who can see it through its grants with their effective roles, but not the holders of event;manage", async () => {
  const { event, visibilityRole } = await createRestrictedEvent();
  const viewer = await createCitizenWithPermissions(
    "viewer",
    NOTIFIABLE_PERMISSION_STRINGS,
    [visibilityRole.id],
  );
  const inheritingRole = await prisma.role.create({
    data: {
      name: "Inheriting role",
      inherits: { connect: { id: visibilityRole.id } },
    },
  });
  const inheritedViewer = await createCitizenWithPermissions(
    "inherited-viewer",
    NOTIFIABLE_PERMISSION_STRINGS,
    [inheritingRole.id],
  );
  const manager = await createCitizenWithPermissions(
    "manager",
    NOTIFIABLE_PERMISSION_STRINGS,
  );
  await createAccessGrants({ kind: AccessItemKind.Event, id: event.id }, [
    {
      grantee: { kind: AccessGranteeKind.Citizen, citizenId: manager.id },
      level: AccessLevel.Manage,
    },
  ]);
  await createCitizenWithInheritedPermissions("inherited-event-manage", [
    ...NOTIFIABLE_PERMISSION_STRINGS,
    "event;manage",
  ]);
  await createCitizenWithPermissions(
    "negated-event-read",
    [...NOTIFIABLE_PERMISSION_STRINGS, "event;negate"],
    [visibilityRole.id],
  );
  await createCitizenWithPermissions(
    "without-visibility-role",
    NOTIFIABLE_PERMISSION_STRINGS,
  );
  const { context } = createTestApplicationContext();

  const result = await findEventCreatedRecipients(context, {
    eventId: event.id,
  });

  expect(toSortedCitizenIds(result?.recipients)).toEqual(
    [viewer.id, inheritedViewer.id, manager.id].toSorted(),
  );
});

test("a broadcast to the participants reaches a participant who sees the event only through event;manage, the broadcast to all viewers does not", async () => {
  const { event } = await createRestrictedEvent();
  const [eventManageParticipant, hiddenParticipant] = await Promise.all([
    createCitizenWithPermissions("event-manage-participant", [
      ...NOTIFIABLE_PERMISSION_STRINGS,
      "event;manage",
    ]),
    createCitizenWithPermissions(
      "hidden-participant",
      NOTIFIABLE_PERMISSION_STRINGS,
    ),
  ]);
  await prisma.eventParticipant.createMany({
    data: [eventManageParticipant.id, hiddenParticipant.id].map(
      (citizenId) => ({
        eventId: event.id,
        source: EventSource.APP,
        citizenId,
      }),
    ),
  });
  const { context } = createTestApplicationContext();

  const participants = await findEventParticipantRecipients(context, {
    eventId: event.id,
  });
  const viewers = await findEventCreatedRecipients(context, {
    eventId: event.id,
  });

  expect(participants?.recipients).toEqual([
    { citizenId: eventManageParticipant.id },
  ]);
  expect(viewers?.recipients).toEqual([]);
});

test("the deletion reaches the participants without the actor, other notifications of a deleted event reach nobody", async () => {
  const [participant, actor] = await Promise.all(
    ["participant", "actor"].map((handle) =>
      createCitizenWithPermissions(handle, NOTIFIABLE_PERMISSION_STRINGS),
    ),
  );
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: TEST_NOW,
      deletedAt: TEST_NOW,
      ...eventAccessData({ ownerId: null }),
      participants: {
        create: [participant!.id, actor!.id].map((citizenId) => ({
          source: EventSource.APP,
          citizenId,
        })),
      },
    },
  });
  const { context } = createTestApplicationContext();

  const deleted = await findEventDeletedRecipients(context, {
    eventId: event.id,
    excludedCitizenId: actor!.id,
  });
  const updated = await findEventParticipantRecipients(context, {
    eventId: event.id,
  });

  expect(deleted?.recipients).toEqual([{ citizenId: participant!.id }]);
  expect(updated?.recipients).toEqual([]);
});

test("a notification to one citizen reaches the citizen only while the citizen can see the event, also through event;manage", async () => {
  const { event, visibilityRole } = await createRestrictedEvent();
  const citizen = await createCitizenWithPermissions(
    "citizen",
    NOTIFIABLE_PERMISSION_STRINGS,
    [visibilityRole.id],
  );
  const eventManageHolder = await createCitizenWithPermissions("event-manage", [
    ...NOTIFIABLE_PERMISSION_STRINGS,
    "event;manage",
  ]);
  const { context } = createTestApplicationContext();
  const input = { eventId: event.id, citizenId: citizen.id };

  expect((await findEventCitizenRecipient(context, input))?.recipients).toEqual(
    [{ citizenId: citizen.id }],
  );
  expect(
    (
      await findEventCitizenRecipient(context, {
        eventId: event.id,
        citizenId: eventManageHolder.id,
      })
    )?.recipients,
  ).toEqual([{ citizenId: eventManageHolder.id }]);

  // The citizen lost the visibility role before the delivery
  await prisma.roleAssignment.deleteMany({
    where: { citizenId: citizen.id, roleId: visibilityRole.id },
  });

  expect((await findEventCitizenRecipient(context, input))?.recipients).toEqual(
    [],
  );
});
