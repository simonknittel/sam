import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import { PastePlacement } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ForbiddenError } from "../errors.js";
import { pasteLineupPosition } from "./pasteLineupPosition.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

const createCitizen = (handle: string) =>
  prisma.citizen.create({
    data: { handle },
    select: { id: true, handle: true },
  });

/** The organizer manages the positions of the own event */
const createAppEventWithPosition = async (
  organizerId: string,
  lineupEnabled: boolean,
) => {
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(TEST_NOW.getTime() + HOUR_IN_MILLISECONDS),
      ...eventAccessData({ ownerId: organizerId }),
      lineupEnabled,
    },
  });
  const position = await prisma.eventPosition.create({
    data: { eventId: event.id, name: `Posten von ${organizerId}` },
  });

  return { event, position };
};

beforeEach(async () => {
  await truncateAllTables();
});

test("a paste needs the read of the source lineup and the management of the target lineup", async () => {
  const [organizer, otherOrganizer] = await Promise.all(
    ["organizer", "other-organizer"].map(createCitizen),
  );
  const actor = createTestActor({
    userId: "organizer",
    citizen: organizer!,
    permissionStrings: ["event;read", "ship;read"],
  });
  const own = await createAppEventWithPosition(organizer!.id, false);
  const readable = await createAppEventWithPosition(otherOrganizer!.id, true);
  const hidden = await createAppEventWithPosition(otherOrganizer!.id, false);
  const { context } = createTestApplicationContext();

  const output = await pasteLineupPosition(context, actor, {
    source_position_id: readable.position.id,
    target_position_id: own.position.id,
    placement: PastePlacement.Inside,
  });

  expect(output).toEqual({ position_count: 1 });
  expect(
    await prisma.eventPosition.count({
      where: { eventId: own.event.id, parentPositionId: own.position.id },
    }),
  ).toBe(1);

  await expect(
    pasteLineupPosition(context, actor, {
      source_position_id: hidden.position.id,
      target_position_id: own.position.id,
      placement: PastePlacement.Inside,
    }),
  ).rejects.toThrow(ForbiddenError);

  await expect(
    pasteLineupPosition(context, actor, {
      source_position_id: own.position.id,
      target_position_id: readable.position.id,
      placement: PastePlacement.Inside,
    }),
  ).rejects.toThrow(ForbiddenError);

  expect(
    await prisma.eventPosition.count({
      where: { eventId: { in: [readable.event.id, hidden.event.id] } },
    }),
  ).toBe(2);
});
