import {
  NotFoundError,
  PaginationErrorMessage,
  PenaltyEntryErrorMessage,
  PenaltyEntryStatus,
  ValidationError,
} from "@sam-monorepo/api-contract";
import * as contract from "@sam-monorepo/api-contract/routes";
import {
  createPenaltyEntryRoute,
  deletePenaltyEntryRoute,
  listOwnOpenTasksRoute,
  listPenaltyEntriesRoute,
} from "@sam-monorepo/api-contract/routes";
import { prisma } from "@sam-monorepo/database";
import { AuditEventType, CursorDirection } from "@sam-monorepo/domain";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import {
  createSession,
  startApi,
  TEST_NOW,
  truncateAllTables,
  type TestApi,
} from "../../test/apiHarness.js";

const isApiRoute = (value: unknown): value is contract.ApiRoute =>
  typeof value === "object" && value !== null && "operationId" in value;

const FIRST_PAGE = {
  status: PenaltyEntryStatus.Active,
  limit: 1,
  direction: CursorDirection.Next,
};

let api: TestApi;

beforeAll(async () => {
  api = await startApi();
});

afterAll(async () => {
  await api.server.close();
});

beforeEach(async () => {
  await truncateAllTables();
});

test("creates, lists and deletes penalty entries", async () => {
  const manager = await createSession("manager", {
    permissionStrings: [
      "penaltyEntry;create",
      "penaltyEntry;read",
      "penaltyEntry;delete",
      "citizen;read",
    ],
  });
  const client = api.createClient({ sessionToken: manager.sessionToken });
  const expiresAt = new Date(TEST_NOW.getTime() + 1_000);

  const created = await client.request(createPenaltyEntryRoute, {
    body: {
      citizen_id: manager.citizenId,
      points: 3,
      reason: "Zu spät",
      expires_at: expiresAt,
    },
  });
  await client.request(createPenaltyEntryRoute, {
    body: { citizen_id: manager.citizenId, points: 1 },
  });

  expect(created).toMatchObject({
    points: 3,
    reason: "Zu spät",
    expires_at: expiresAt.toISOString(),
    created_by: { handle: "manager" },
  });
  expect(api.auditEvents[0]).toMatchObject({
    type: AuditEventType.PENALTY_ENTRY_CREATED,
    createdById: manager.userId,
  });

  const firstPage = await client.request(listPenaltyEntriesRoute, {
    query: FIRST_PAGE,
  });
  expect(firstPage.entries).toHaveLength(1);
  expect(firstPage.previous_cursor).toBeNull();

  const secondPage = await client.request(listPenaltyEntriesRoute, {
    query: { ...FIRST_PAGE, cursor: firstPage.next_cursor ?? undefined },
  });
  await expect(
    client.request(listPenaltyEntriesRoute, {
      query: {
        ...FIRST_PAGE,
        direction: CursorDirection.Prev,
        cursor: secondPage.previous_cursor ?? undefined,
      },
    }),
  ).resolves.toMatchObject({ entries: firstPage.entries });

  await expect(
    client.request(deletePenaltyEntryRoute, {
      params: { penalty_entry_id: created.id },
    }),
  ).resolves.toMatchObject({ deleted_at: TEST_NOW.toISOString() });
  await expect(
    client.request(deletePenaltyEntryRoute, {
      params: { penalty_entry_id: created.id },
    }),
  ).rejects.toEqual(new NotFoundError(PenaltyEntryErrorMessage.NotFound));
});

test("gives the errors of the input to the caller", async () => {
  const { sessionToken, citizenId } = await createSession("manager", {
    permissionStrings: [
      "penaltyEntry;create",
      "penaltyEntry;read",
      "citizen;read",
    ],
  });
  const client = api.createClient({ sessionToken });

  await expect(
    client.request(listPenaltyEntriesRoute, {
      query: { ...FIRST_PAGE, cursor: "cm00000000000000000000000" },
    }),
  ).rejects.toEqual(new ValidationError(PaginationErrorMessage.UnknownCursor));

  await expect(
    client.request(createPenaltyEntryRoute, {
      body: { citizen_id: citizenId, points: 0 },
    }),
  ).rejects.toMatchObject({ name: "ApiRequestError", status: 400 });
  expect(await prisma.penaltyEntry.count()).toBe(0);
});

test("gives the own open tasks with dates", async () => {
  const { sessionToken, citizenId } = await createSession("member", {
    permissionStrings: ["task;read"],
  });
  const expiresAt = new Date(TEST_NOW.getTime() + 1_000);
  await prisma.task.create({
    data: {
      title: "Fracht abholen",
      visibility: "PUBLIC",
      rewardType: "TEXT",
      rewardTypeTextValue: "Ruhm",
      createdAt: TEST_NOW,
      expiresAt,
      assignments: { create: { citizenId } },
    },
  });

  const { tasks } = await api
    .createClient({ sessionToken })
    .request(listOwnOpenTasksRoute, {});

  expect(tasks).toEqual([
    {
      id: expect.any(String),
      title: "Fracht abholen",
      createdAt: TEST_NOW,
      completedAt: null,
      expiresAt,
      repeatable: 1,
      cancelledAt: null,
      deletedAt: null,
      assignments: [
        {
          citizenId,
          citizen: { id: citizenId, handle: "member", deletedAt: null },
        },
      ],
      _count: { completions: 0 },
    },
  ]);
});

test("answers an unknown route with a problem", async () => {
  const unknownRoute = await fetch(new URL("/v1/unknown", api.baseUrl));
  expect(unknownRoute.status).toBe(404);
  await expect(unknownRoute.json()).resolves.toMatchObject({
    code: "route_not_found",
  });
});

test("has each route of the contract", () => {
  const missingRoutes = Object.values<unknown>(contract)
    .filter(isApiRoute)
    .filter(
      ({ method, surface, path }) =>
        !api.server.hasRoute({ method, url: `${surface}${path}` }),
    )
    .map(({ operationId }) => operationId);

  expect(missingRoutes).toEqual([]);
});
