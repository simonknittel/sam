import { prisma } from "@sam-monorepo/database";
import { NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../test/applicationContext.js";
import {
  CLEARED_USER,
  createCitizenWithPermissions,
} from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { ReminderKey } from "../reminders/reminders.js";
import { sendDueFleetUpdateReminder } from "./sendDueFleetUpdateReminder.js";

/** Relative to `TEST_NOW` (2026-06-15), the reminder comes after 4 months */
const SIX_MONTHS_AGO = new Date("2025-12-15T10:00:00.000Z");
const FIVE_MONTHS_AGO = new Date("2026-01-15T10:00:00.000Z");
const THREE_MONTHS_AGO = new Date("2026-03-15T10:00:00.000Z");

let variantId: string;

const createShipOwner = (handle: string, welcomedAt: Date) =>
  createCitizenWithPermissions(handle, ["login;manage", "ship;manage"], [], {
    ...CLEARED_USER,
    welcomedAt,
  });

const createShip = (ownerId: string, changedAt: Date) =>
  prisma.ship.create({
    data: { ownerId, variantId, createdAt: changedAt, updatedAt: changedAt },
  });

const sendReminder = async (
  citizenId: string,
  options?: Parameters<typeof createTestApplicationContext>[0],
) => {
  const { context, notifications } = createTestApplicationContext(options);

  await sendDueFleetUpdateReminder(context, { citizenId });

  return notifications;
};

beforeEach(async () => {
  await truncateAllTables();

  const manufacturer = await prisma.manufacturer.create({
    data: { name: "Manufacturer" },
  });
  const series = await prisma.series.create({
    data: { name: "Series", manufacturerId: manufacturer.id },
  });
  ({ id: variantId } = await prisma.variant.create({
    data: { name: "Variant", seriesId: series.id },
  }));
});

test("requests the reminder when the ships did not change for 4 months", async () => {
  const citizen = await createShipOwner("owner", SIX_MONTHS_AGO);
  await createShip(citizen.id, FIVE_MONTHS_AGO);

  expect(await sendReminder(citizen.id)).toEqual([
    {
      type: NotificationKind.FleetUpdateReminder,
      payload: { citizenId: citizen.id },
    },
  ]);
});

test("requests no reminder when a ship changed in the last 4 months", async () => {
  const citizen = await createShipOwner("owner", SIX_MONTHS_AGO);
  await createShip(citizen.id, FIVE_MONTHS_AGO);
  await createShip(citizen.id, THREE_MONTHS_AGO);

  expect(await sendReminder(citizen.id)).toEqual([]);
});

test("requests one reminder for each time without a change", async () => {
  const citizen = await createShipOwner("owner", SIX_MONTHS_AGO);
  await createShip(citizen.id, FIVE_MONTHS_AGO);

  expect(await sendReminder(citizen.id)).toHaveLength(1);
  expect(await sendReminder(citizen.id)).toEqual([]);

  // The citizen changed a ship after the last reminder
  const changedCitizen = await createShipOwner("changed", SIX_MONTHS_AGO);
  await prisma.sentReminder.create({
    data: {
      citizenId: changedCitizen.id,
      reminderKey: ReminderKey.FleetUpdate,
      occurrenceKey: SIX_MONTHS_AGO.toISOString(),
    },
  });
  await createShip(changedCitizen.id, FIVE_MONTHS_AGO);

  expect(await sendReminder(changedCitizen.id)).toHaveLength(1);
});

test("the next visit sends a reminder whose trigger failed", async () => {
  const citizen = await createShipOwner("owner", SIX_MONTHS_AGO);
  await createShip(citizen.id, FIVE_MONTHS_AGO);

  await sendReminder(citizen.id, {
    notifications: {
      trigger: async () => {
        throw new Error("EventBridge is not available");
      },
    },
  });
  expect(await prisma.sentReminder.count()).toBe(0);

  expect(await sendReminder(citizen.id)).toHaveLength(1);
  expect(await prisma.sentReminder.count()).toBe(1);
});

test("a citizen who cannot get the reminder gets no sent reminder", async () => {
  // Without a confirmed email, the citizen does not pass the clearance
  const citizen = await createCitizenWithPermissions(
    "owner",
    ["login;manage", "ship;manage"],
    [],
    { welcomedAt: SIX_MONTHS_AGO },
  );
  await createShip(citizen.id, FIVE_MONTHS_AGO);

  expect(await sendReminder(citizen.id)).toEqual([]);
  expect(await prisma.sentReminder.count()).toBe(0);
});

test("the time of a citizen without ships starts with the first login", async () => {
  const newCitizen = await createShipOwner("new", THREE_MONTHS_AGO);
  expect(await sendReminder(newCitizen.id)).toEqual([]);

  const citizen = await createShipOwner("old", FIVE_MONTHS_AGO);
  expect(await sendReminder(citizen.id)).toHaveLength(1);
});
