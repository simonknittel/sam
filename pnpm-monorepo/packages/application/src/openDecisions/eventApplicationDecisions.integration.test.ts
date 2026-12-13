import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { declineEventApplications } from "../events/answerEventApplications.js";
import { OpenDecisionKind } from "./openDecision.js";
import { countOpenDecisions } from "./openDecisionSources.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

const createAppEvent = (
  name: string,
  organizerId: string,
  endTime = new Date(TEST_NOW.getTime() + 3 * HOUR_IN_MILLISECONDS),
) =>
  prisma.event.create({
    data: {
      source: EventSource.APP,
      name,
      startTime: new Date(endTime.getTime() - 2 * HOUR_IN_MILLISECONDS),
      endTime,
      createdById: organizerId,
      applicationRequired: true,
    },
  });

beforeEach(async () => {
  await truncateAllTables();
});

test("an organizer sees the open applications of the own events until a decision", async () => {
  const [organizer, otherOrganizer, applicant, secondApplicant] =
    await Promise.all(
      ["organizer", "other-organizer", "applicant", "second-applicant"].map(
        (handle) =>
          createCitizenWithPermissions(handle, ["login;manage", "event;read"]),
      ),
    );
  const ownEvent = await createAppEvent("Einsatz", organizer!.id);
  const otherEvent = await createAppEvent("Fremdes Event", otherOrganizer!.id);
  const endedEvent = await createAppEvent(
    "Vorbei",
    organizer!.id,
    new Date(TEST_NOW.getTime() - HOUR_IN_MILLISECONDS),
  );
  await prisma.eventApplication.createMany({
    data: [
      { eventId: ownEvent.id, citizenId: applicant!.id },
      { eventId: ownEvent.id, citizenId: secondApplicant!.id },
      { eventId: otherEvent.id, citizenId: applicant!.id },
      { eventId: endedEvent.id, citizenId: applicant!.id },
    ],
  });

  const { context } = createTestApplicationContext();
  const organizerActor = createTestActor({
    userId: "organizer-user",
    citizen: { id: organizer!.id, handle: organizer!.handle },
    permissionStrings: ["event;read"],
  });
  const kind = OpenDecisionKind.EventApplication;

  expect(await countOpenDecisions(context, organizerActor, kind)).toBe(2);

  // `event;manage` decides the applications of all events
  const managerActor = createTestActor({
    userId: "manager-user",
    permissionStrings: ["event;read", "event;manage"],
  });
  expect(await countOpenDecisions(context, managerActor, kind)).toBe(3);

  const withoutPermissionActor = createTestActor({
    userId: "without-permission-user",
    citizen: { id: organizer!.id, handle: organizer!.handle },
  });
  expect(await countOpenDecisions(context, withoutPermissionActor, kind)).toBe(
    0,
  );

  await declineEventApplications(context, organizerActor, {
    event_id: ownEvent.id,
    citizen_ids: [applicant!.id, secondApplicant!.id],
  });

  expect(await countOpenDecisions(context, organizerActor, kind)).toBe(0);
});
