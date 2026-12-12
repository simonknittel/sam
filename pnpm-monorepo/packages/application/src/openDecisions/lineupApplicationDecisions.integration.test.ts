import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import { beforeEach, expect, test } from "vitest";
import { eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { assignEventPosition } from "../lineup/assignEventPosition.js";
import { OpenDecisionKind } from "./openDecision.js";
import { countOpenDecisions } from "./openDecisionSources.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;
const LINEUP_PERMISSIONS = ["event;read", "ship;read"];

beforeEach(async () => {
  await truncateAllTables();
});

test("an organizer sees the empty positions with applications until the assignment", async () => {
  const [organizer, applicant, secondApplicant, assignedCitizen] =
    await Promise.all(
      ["organizer", "applicant", "second-applicant", "assigned"].map((handle) =>
        createCitizenWithPermissions(handle, [
          "login;manage",
          ...LINEUP_PERMISSIONS,
        ]),
      ),
    );
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(TEST_NOW.getTime() + HOUR_IN_MILLISECONDS),
      endTime: new Date(TEST_NOW.getTime() + 3 * HOUR_IN_MILLISECONDS),
      ...eventAccessData({ ownerId: organizer!.id }),
    },
  });
  const [emptyPosition, filledPosition] = await Promise.all([
    prisma.eventPosition.create({
      data: { eventId: event.id, name: "Pilot" },
    }),
    prisma.eventPosition.create({
      data: {
        eventId: event.id,
        name: "Gunner",
        citizenId: assignedCitizen!.id,
      },
    }),
  ]);
  await prisma.eventPositionApplication.createMany({
    data: [
      // One decision: one assignment decides both applications
      { positionId: emptyPosition.id, citizenId: applicant!.id },
      { positionId: emptyPosition.id, citizenId: secondApplicant!.id },
      // The assignment decided the position already
      { positionId: filledPosition.id, citizenId: applicant!.id },
    ],
  });

  const { context } = createTestApplicationContext();
  const organizerActor = createTestActor({
    userId: "organizer-user",
    citizen: { id: organizer!.id, handle: organizer!.handle },
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const kind = OpenDecisionKind.LineupPositionApplication;

  expect(await countOpenDecisions(context, organizerActor, kind)).toBe(1);

  // The lineup page needs `ship;read` too
  const withoutShipReadActor = createTestActor({
    userId: "organizer-user",
    citizen: { id: organizer!.id, handle: organizer!.handle },
    permissionStrings: ["event;read"],
  });
  expect(await countOpenDecisions(context, withoutShipReadActor, kind)).toBe(0);

  // A participant who is no organizer decides nothing
  const applicantActor = createTestActor({
    userId: "applicant-user",
    citizen: { id: applicant!.id, handle: applicant!.handle },
    permissionStrings: LINEUP_PERMISSIONS,
  });
  expect(await countOpenDecisions(context, applicantActor, kind)).toBe(0);

  await assignEventPosition(context, organizerActor, {
    position_id: emptyPosition.id,
    citizen_id: applicant!.id,
  });

  expect(await countOpenDecisions(context, organizerActor, kind)).toBe(0);
});
