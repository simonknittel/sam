import { prisma } from "@sam-monorepo/database";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  EventSource,
  WikiPageNamespace,
} from "@sam-monorepo/database/client";
import {
  AuditEventType,
  BriefingAudienceKind,
  NotificationKind,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  briefingPageAccessData,
  eventAccessData,
} from "../../test/accessData.js";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { notifyWikiCitizenMentions } from "./notifyWikiCitizenMentions.js";

const ONE_HOUR_IN_MILLISECONDS = 60 * 60 * 1000;
const ONE_DAY_IN_MILLISECONDS = 24 * ONE_HOUR_IN_MILLISECONDS;

beforeEach(async () => {
  await truncateAllTables();
});

const createReader = async (handle: string) => {
  const role = await prisma.role.create({
    data: {
      name: `${handle}-role`,
      permissionStrings: {
        create: [
          { permissionString: "login;manage" },
          { permissionString: "event;read" },
        ],
      },
    },
  });
  return prisma.citizen.create({
    data: { handle, roleAssignments: { create: { roleId: role.id } } },
  });
};

const createEventWithRootPage = async (
  name: string,
  ownerId: string,
  readAudience: BriefingAudienceKind,
) => {
  const startTime = new Date(TEST_NOW.getTime() + ONE_DAY_IN_MILLISECONDS);
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name,
      startTime,
      endTime: new Date(startTime.getTime() + ONE_HOUR_IN_MILLISECONDS),
      ...eventAccessData({ ownerId }),
    },
  });
  const page = await prisma.wikiPage.create({
    data: {
      namespace: WikiPageNamespace.EVENT,
      title: "BRIEFING",
      slug: "briefing",
      eventId: event.id,
      ...briefingPageAccessData(readAudience, BriefingAudienceKind.Managers),
    },
  });
  return { event, page };
};

/**
 * Three pending mentions: the owner of an event with a briefing for managers
 * and a participant of an event with a briefing for participants can read
 * their page, an outsider cannot read the briefing for participants
 */
const createPendingMentions = async () => {
  const author = await createReader("author");
  const owner = await createReader("owner");
  const participant = await createReader("participant");
  const outsider = await createReader("outsider");

  const managersEvent = await createEventWithRootPage(
    "Managers",
    owner.id,
    BriefingAudienceKind.Managers,
  );
  const participantsEvent = await createEventWithRootPage(
    "Participants",
    author.id,
    BriefingAudienceKind.Participants,
  );
  await prisma.eventParticipant.create({
    data: {
      eventId: participantsEvent.event.id,
      source: EventSource.APP,
      citizenId: participant.id,
    },
  });

  const ownerMention = await prisma.wikiPageCitizenMention.create({
    data: {
      pageId: managersEvent.page.id,
      citizenId: owner.id,
      createdById: author.id,
    },
  });
  const participantMention = await prisma.wikiPageCitizenMention.create({
    data: {
      pageId: participantsEvent.page.id,
      citizenId: participant.id,
      createdById: author.id,
    },
  });
  const outsiderMention = await prisma.wikiPageCitizenMention.create({
    data: {
      pageId: participantsEvent.page.id,
      citizenId: outsider.id,
      createdById: author.id,
    },
  });

  return { ownerMention, participantMention, outsiderMention };
};

const getMentionStates = async () => {
  const mentions = await prisma.wikiPageCitizenMention.findMany({
    select: { id: true, notifiedAt: true, suppressedAt: true },
  });

  return new Map(
    mentions.map((mention) => [
      mention.id,
      mention.notifiedAt
        ? "notified"
        : mention.suppressedAt
          ? "suppressed"
          : "pending",
    ]),
  );
};

test("the owner of an app event reads a briefing for managers, a participant a briefing for participants", async () => {
  const { ownerMention, participantMention, outsiderMention } =
    await createPendingMentions();
  const { context, auditEvents, notifications } =
    createTestApplicationContext();

  const output = await notifyWikiCitizenMentions(context);

  expect(output).toEqual({
    pendingMentionCount: 3,
    notifiedMentionCount: 2,
    suppressedMentionCount: 1,
    notificationsSent: true,
  });

  const stateById = await getMentionStates();
  expect(stateById.get(ownerMention.id)).toBe("notified");
  expect(stateById.get(participantMention.id)).toBe("notified");
  expect(stateById.get(outsiderMention.id)).toBe("suppressed");

  expect(notifications).toHaveLength(2);
  expect(notifications).toEqual(
    expect.arrayContaining([
      {
        type: NotificationKind.WikiCitizenMentioned,
        payload: { mentionId: ownerMention.id },
      },
      {
        type: NotificationKind.WikiCitizenMentioned,
        payload: { mentionId: participantMention.id },
      },
    ]),
  );
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.WIKI_CITIZEN_MENTIONS_SWEPT,
      data: { notifiedCount: 2, suppressedCount: 1 },
      createdById: null,
    },
  ]);
});

test("a failed notification trigger keeps the mentions pending until the next run", async () => {
  const { ownerMention, participantMention, outsiderMention } =
    await createPendingMentions();
  const { context: failingContext } = createTestApplicationContext({
    notifications: {
      trigger: async () => {
        throw new Error("The event bus does not answer");
      },
    },
  });

  const output = await notifyWikiCitizenMentions(failingContext);

  expect(output.notificationsSent).toBe(false);
  const stateById = await getMentionStates();
  expect(stateById.get(ownerMention.id)).toBe("pending");
  expect(stateById.get(participantMention.id)).toBe("pending");
  expect(stateById.get(outsiderMention.id)).toBe("suppressed");

  const { context: workingContext, notifications } =
    createTestApplicationContext();

  const nextOutput = await notifyWikiCitizenMentions(workingContext);

  expect(nextOutput).toEqual({
    pendingMentionCount: 2,
    notifiedMentionCount: 2,
    suppressedMentionCount: 0,
    notificationsSent: true,
  });
  expect(notifications).toHaveLength(2);
  const nextStateById = await getMentionStates();
  expect(nextStateById.get(ownerMention.id)).toBe("notified");
  expect(nextStateById.get(participantMention.id)).toBe("notified");
});

test("a mention on a briefing of a deleted event or of an event that the citizen cannot see is suppressed, a holder of event;manage gets it", async () => {
  const author = await createReader("author");
  const participant = await createReader("participant");
  const eventManageRole = await prisma.role.create({
    data: {
      name: "event-manage-role",
      permissionStrings: { create: { permissionString: "event;manage" } },
    },
  });
  const eventManageHolder = await createReader("event-manage-holder");
  await prisma.roleAssignment.create({
    data: { citizenId: eventManageHolder.id, roleId: eventManageRole.id },
  });
  const restrictedEvent = await createEventWithRootPage(
    "Restricted",
    author.id,
    BriefingAudienceKind.Participants,
  );
  const deletedEvent = await createEventWithRootPage(
    "Deleted",
    author.id,
    BriefingAudienceKind.Participants,
  );
  const visibilityRole = await prisma.role.create({
    data: { name: "Visibility role" },
  });
  await prisma.event.update({
    where: { id: restrictedEvent.event.id },
    data: {
      accessGrants: {
        deleteMany: { granteeKind: AccessGrantGranteeKind.everyone },
        create: {
          granteeKind: AccessGrantGranteeKind.role,
          granteeRoleId: visibilityRole.id,
          level: AccessGrantLevel.view,
        },
      },
    },
  });
  await prisma.event.update({
    where: { id: deletedEvent.event.id },
    data: { deletedAt: TEST_NOW },
  });
  await prisma.eventParticipant.createMany({
    data: [restrictedEvent, deletedEvent].map(({ event }) => ({
      eventId: event.id,
      source: EventSource.APP,
      citizenId: participant.id,
    })),
  });
  await prisma.wikiPageCitizenMention.createMany({
    data: [restrictedEvent, deletedEvent].map(({ page }) => ({
      pageId: page.id,
      citizenId: participant.id,
      createdById: author.id,
    })),
  });
  const eventManageMention = await prisma.wikiPageCitizenMention.create({
    data: {
      pageId: restrictedEvent.page.id,
      citizenId: eventManageHolder.id,
      createdById: author.id,
    },
  });
  const { context, notifications } = createTestApplicationContext();

  const output = await notifyWikiCitizenMentions(context);

  expect(output).toEqual({
    pendingMentionCount: 3,
    notifiedMentionCount: 1,
    suppressedMentionCount: 2,
    notificationsSent: true,
  });
  expect(notifications).toEqual([
    {
      type: NotificationKind.WikiCitizenMentioned,
      payload: { mentionId: eventManageMention.id },
    },
  ]);
});
