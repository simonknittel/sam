import { prisma } from "@sam-monorepo/database";
import {
  EventSource,
  TaskRewardType,
  TaskVisibility,
} from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  CalendarEntryType,
  CalendarListStatus,
  type LocalDateRange,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import type { CalendarEntry } from "./calendarEntry.js";
import { findCalendarEntries } from "./findCalendarEntries.js";

/** Monday, 2026-06-15, 12:00 in Europe/Berlin */
const NOW = new Date("2026-06-15T10:00:00.000Z");

const JUNE: LocalDateRange = {
  start: { year: 2026, month: 6, day: 1 },
  end: { year: 2026, month: 6, day: 30 },
};

const NEXT_SEVEN_DAYS: LocalDateRange = {
  start: { year: 2026, month: 6, day: 15 },
  end: { year: 2026, month: 6, day: 21 },
};

const ALL_TYPE_PERMISSIONS = [
  "event;read",
  "citizen;read",
  "task;read",
  "silcBalanceOfCurrentCitizen;read",
  "profitDistributionCycle;read",
  "ownPenaltyEntry;read",
];

const LOGIN_PERMISSION = "login;manage";

const toKeys = (entries: readonly CalendarEntry[]) =>
  entries.map((entry) => entry.key);

const createViewerActor = async (permissionStrings: readonly string[]) => {
  const citizen = await createCitizenWithPermissions("viewer", [
    LOGIN_PERMISSION,
  ]);

  return {
    citizen,
    actor: createTestActor({
      userId: "viewer-user",
      citizen: { id: citizen.id, handle: citizen.handle },
      permissionStrings,
    }),
  };
};

const createEvent = (
  name: string,
  startTime: string,
  endTime: string | null = null,
) =>
  prisma.event.create({
    data: {
      source: EventSource.APP,
      name,
      startTime: new Date(startTime),
      endTime: endTime && new Date(endTime),
      ...eventAccessData({ ownerId: null }),
    },
  });

const createTaskWithAssignee = (
  title: string,
  citizenId: string,
  data: Partial<Prisma.TaskUncheckedCreateInput> = {},
) =>
  prisma.task.create({
    data: {
      title,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm",
      visibility: TaskVisibility.PUBLIC,
      expiresAt: new Date("2026-06-21T10:00:00.000Z"),
      assignments: { create: { citizenId } },
      ...data,
    },
  });

beforeEach(async () => {
  await truncateAllTables();
});

describe("findCalendarEntries", () => {
  test("each type shows only the entries that the actor may see", async () => {
    const salaryRole = await prisma.role.create({
      data: {
        name: "Pilot",
        silcSalaries: {
          create: [
            { value: 100, dayOfMonth: 4 },
            // June has no 31st, thus the salary is due on June 30
            { value: 50, dayOfMonth: 31 },
          ],
        },
      },
    });
    // The actor cannot see this role, thus its name stays out
    const hiddenSalaryRole = await prisma.role.create({
      data: {
        name: "Hidden salary role",
        silcSalaries: {
          create: [
            { value: 30, dayOfMonth: 4 },
            { value: 20, dayOfMonth: 31 },
          ],
        },
      },
    });
    const { citizen: viewer, actor } = await createViewerActor([
      ...ALL_TYPE_PERMISSIONS,
      `otherRole;read;roleId=${salaryRole.id}`,
    ]);
    const other = await createCitizenWithPermissions(
      "other",
      [LOGIN_PERMISSION],
      [],
      { birthdayDay: 10, birthdayMonth: 6 },
    );
    // Cannot sign in, thus the calendar leaves the birthday out
    await prisma.citizen.create({
      data: { handle: "no-login", birthdayDay: 11, birthdayMonth: 6 },
    });

    const restrictedRole = await prisma.role.create({
      data: { name: "Restricted" },
    });
    const publicEvent = await prisma.event.create({
      data: {
        source: EventSource.APP,
        name: "Public",
        startTime: new Date("2026-06-20T18:00:00.000Z"),
        ...eventAccessData({ ownerId: null }),
      },
    });
    await prisma.event.create({
      data: {
        source: EventSource.APP,
        name: "Restricted",
        startTime: new Date("2026-06-20T18:00:00.000Z"),
        ...eventAccessData({
          ownerId: null,
          isPublic: false,
          viewerRoleIds: [restrictedRole.id],
        }),
      },
    });

    const ownTask = await createTaskWithAssignee("Own", viewer.id);
    await createTaskWithAssignee("Own cancelled", viewer.id, {
      cancelledAt: NOW,
    });
    await createTaskWithAssignee("Own deleted", viewer.id, { deletedAt: NOW });
    await createTaskWithAssignee("Other", other.id);

    await prisma.roleAssignment.createMany({
      data: [
        { citizenId: viewer.id, roleId: salaryRole.id },
        { citizenId: other.id, roleId: salaryRole.id },
        { citizenId: viewer.id, roleId: hiddenSalaryRole.id },
      ],
    });
    for (const { receiverId, role } of [
      { receiverId: viewer.id, role: salaryRole },
      { receiverId: viewer.id, role: hiddenSalaryRole },
      { receiverId: other.id, role: salaryRole },
    ])
      await prisma.silcTransaction.create({
        data: {
          receiverId,
          value: role === salaryRole ? 100 : 30,
          salaryRoleId: role.id,
          salaryDate: new Date("2026-06-04T00:00:00.000Z"),
        },
      });

    const ownPenaltyEntry = await prisma.penaltyEntry.create({
      data: {
        citizenId: viewer.id,
        points: 2,
        expiresAt: new Date("2026-06-25T10:00:00.000Z"),
      },
    });
    await prisma.penaltyEntry.create({
      data: {
        citizenId: viewer.id,
        points: 3,
        expiresAt: new Date("2026-06-25T10:00:00.000Z"),
        deletedAt: NOW,
      },
    });
    await prisma.penaltyEntry.create({
      data: {
        citizenId: other.id,
        points: 4,
        expiresAt: new Date("2026-06-25T10:00:00.000Z"),
      },
    });

    // Of two cycles in the collection phase, a member sees only the first
    const visibleCycle = await prisma.profitDistributionCycle.create({
      data: {
        title: "Visible",
        collectionEndsAt: new Date("2026-06-28T10:00:00.000Z"),
      },
    });
    await prisma.profitDistributionCycle.create({
      data: {
        title: "Hidden",
        collectionEndsAt: new Date("2026-06-20T10:00:00.000Z"),
      },
    });

    const { context } = createTestApplicationContext({ now: NOW });
    const entries = await findCalendarEntries(context, actor, {
      range: JUNE,
    });

    expect(toKeys(entries)).toEqual([
      "silc_salary:2026-06-04",
      `birthday:${other.id}:2026-06-10`,
      `event:${publicEvent.id}`,
      `task_deadline:${ownTask.id}`,
      `penalty_expiry:${ownPenaltyEntry.id}`,
      `profit_distribution:${visibleCycle.id}:collection`,
      "silc_salary:2026-06-30",
    ]);
    expect(
      entries.flatMap((entry) =>
        entry.type === CalendarEntryType.SilcSalary
          ? [
              {
                value: entry.value,
                roleNames: entry.roleNames,
              },
            ]
          : [],
      ),
    ).toEqual([
      // The booking of the past day, then the forecast of today
      { value: 130, roleNames: ["Pilot"] },
      { value: 70, roleNames: ["Pilot"] },
    ]);
  });

  test("an actor without permissions and without a citizen sees only the seasonal entries and the game patches", async () => {
    const actor = createTestActor({ userId: "guest-user" });
    await createCitizenWithPermissions("birthday", [LOGIN_PERMISSION], [], {
      birthdayDay: 24,
      birthdayMonth: 12,
    });
    await prisma.event.create({
      data: {
        source: EventSource.APP,
        name: "Christmas party",
        startTime: new Date("2026-12-24T18:00:00.000Z"),
        ...eventAccessData({ ownerId: null }),
      },
    });
    const [firstPatch, wipePatch] = await prisma.gamePatch.createManyAndReturn({
      data: [
        // 00:30 on the first day of the range in Europe/Berlin
        {
          version: "4.5.0",
          releasedAt: new Date("2026-12-19T23:30:00.000Z"),
        },
        {
          version: "4.6.0",
          name: "Neujahr",
          releasedAt: new Date("2026-12-31T16:00:00.000Z"),
          isWipe: true,
        },
        // 00:30 on the day after the range in Europe/Berlin
        {
          version: "4.7.0",
          releasedAt: new Date("2027-01-05T23:30:00.000Z"),
        },
      ],
    });
    const { context } = createTestApplicationContext({ now: NOW });

    const entries = await findCalendarEntries(context, actor, {
      range: {
        start: { year: 2026, month: 12, day: 20 },
        end: { year: 2027, month: 1, day: 5 },
      },
    });

    expect(toKeys(entries)).toEqual([
      `game_patch:${firstPatch!.id}`,
      "seasonal:christmas:2026-12-24",
      "seasonal:christmas:2026-12-25",
      "seasonal:christmas:2026-12-26",
      "seasonal:new-year:2026-12-31",
      `game_patch:${wipePatch!.id}`,
      "seasonal:new-year:2027-01-01",
    ]);
    expect(
      entries.find((entry) => entry.key === `game_patch:${firstPatch!.id}`),
    ).toMatchObject({ date: { year: 2026, month: 12, day: 20 } });
    expect(
      entries.find((entry) => entry.key === `game_patch:${wipePatch!.id}`),
    ).toMatchObject({
      date: { year: 2026, month: 12, day: 31 },
      time: new Date("2026-12-31T16:00:00.000Z"),
      href: null,
      version: "4.6.0",
      name: "Neujahr",
      isWipe: true,
    });
  });

  test("the upcoming list holds what did not finish and the past list holds the rest", async () => {
    const { citizen: viewer, actor } = await createViewerActor([
      "event;read",
      "citizen;read",
      "task;read",
    ]);
    const birthdayToday = await createCitizenWithPermissions(
      "birthday-today",
      [LOGIN_PERMISSION],
      [],
      { birthdayDay: 15, birthdayMonth: 6 },
    );
    const birthdayYesterday = await createCitizenWithPermissions(
      "birthday-yesterday",
      [LOGIN_PERMISSION],
      [],
      { birthdayDay: 14, birthdayMonth: 6 },
    );

    const endedToday = await createEvent(
      "Ended today",
      "2026-06-15T07:00:00.000Z",
      "2026-06-15T09:00:00.000Z",
    );
    const noEndOverFourHoursAgo = await createEvent(
      "No end, over 4 hours ago",
      "2026-06-15T05:59:00.000Z",
    );
    const noEndUnderFourHoursAgo = await createEvent(
      "No end, under 4 hours ago",
      "2026-06-15T06:01:00.000Z",
    );
    const runningSinceYesterday = await createEvent(
      "Running since yesterday",
      "2026-06-14T10:00:00.000Z",
      "2026-06-16T10:00:00.000Z",
    );
    const laterToday = await createEvent(
      "Later today",
      "2026-06-15T18:00:00.000Z",
    );
    // A task deadline is a point in time, thus the 4 hours do not apply
    const expiredTask = await createTaskWithAssignee("Expired", viewer.id, {
      expiresAt: new Date("2026-06-15T09:59:00.000Z"),
    });
    const openTask = await createTaskWithAssignee("Open", viewer.id, {
      expiresAt: new Date("2026-06-15T10:01:00.000Z"),
    });
    const { context } = createTestApplicationContext({ now: NOW });

    expect(
      toKeys(
        await findCalendarEntries(context, actor, {
          range: NEXT_SEVEN_DAYS,
          status: CalendarListStatus.Upcoming,
        }),
      ),
    ).toEqual([
      `event:${runningSinceYesterday.id}`,
      `birthday:${birthdayToday.id}:2026-06-15`,
      `event:${noEndUnderFourHoursAgo.id}`,
      `task_deadline:${openTask.id}`,
      `event:${laterToday.id}`,
    ]);
    expect(
      toKeys(
        await findCalendarEntries(context, actor, {
          range: {
            start: { year: 2026, month: 6, day: 1 },
            end: { year: 2026, month: 6, day: 15 },
          },
          status: CalendarListStatus.Past,
        }),
      ),
    ).toEqual([
      `birthday:${birthdayYesterday.id}:2026-06-14`,
      `event:${noEndOverFourHoursAgo.id}`,
      `event:${endedToday.id}`,
      `task_deadline:${expiredTask.id}`,
    ]);
    expect(
      await findCalendarEntries(context, actor, {
        range: {
          start: { year: 2026, month: 6, day: 22 },
          end: { year: 2026, month: 6, day: 28 },
        },
        status: CalendarListStatus.Upcoming,
      }),
    ).toEqual([]);
  });

  test("an event without an end that started before midnight still shows after midnight", async () => {
    const { actor } = await createViewerActor(["event;read"]);
    // 23:30 in Europe/Berlin
    const event = await createEvent("Late", "2026-06-14T21:30:00.000Z");
    // 20:00 in Europe/Berlin, thus more than 4 hours ago
    await createEvent("Too early", "2026-06-14T18:00:00.000Z");
    // 00:10 in Europe/Berlin
    const { context } = createTestApplicationContext({
      now: new Date("2026-06-14T22:10:00.000Z"),
    });

    expect(
      toKeys(
        await findCalendarEntries(context, actor, {
          range: NEXT_SEVEN_DAYS,
          status: CalendarListStatus.Upcoming,
        }),
      ),
    ).toEqual([`event:${event.id}`]);
  });
});
