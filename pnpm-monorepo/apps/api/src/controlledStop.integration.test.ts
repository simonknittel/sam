import { createPenaltyEntryRoute } from "@sam-monorepo/api-contract/routes";
import { prisma } from "@sam-monorepo/database";
import { setTimeout as sleep } from "node:timers/promises";
import { beforeEach, expect, test } from "vitest";
import {
  createSession,
  startApi,
  truncateAllTables,
} from "../test/apiHarness.js";

/** Far below the 72 seconds of a keep-alive connection */
const MAXIMUM_STOP_MILLISECONDS = 5_000;

beforeEach(async () => {
  await truncateAllTables();
});

/** The use case waits in the write of the audit events */
const startSlowRequest = async (requestTimeoutMilliseconds?: number) => {
  const auditStarted = Promise.withResolvers<void>();
  let writtenEventCount = 0;
  const api = await startApi({
    audit: {
      create: async (events) => {
        auditStarted.resolve();
        await sleep(500);
        writtenEventCount += events.length;
      },
    },
  });
  const { sessionToken, citizenId } = await createSession("manager", {
    permissionStrings: ["penaltyEntry;create", "citizen;read"],
  });
  const request = api
    .createClient({ sessionToken }, requestTimeoutMilliseconds)
    .request(createPenaltyEntryRoute, {
      body: { citizen_id: citizenId, points: 1 },
    });
  // A rejection before the test waits for the request is no unhandled one
  request.catch(() => undefined);
  await auditStarted.promise;

  return {
    request,
    getWrittenEventCount: () => writtenEventCount,
    stop: async () => {
      const start = performance.now();
      await api.server.close();
      await api.pendingWork.waitForAll();
      return performance.now() - start;
    },
  };
};

test("completes a running request, and does not wait for its connection", async () => {
  const { request, stop } = await startSlowRequest();

  await expect(stop()).resolves.toBeLessThan(MAXIMUM_STOP_MILLISECONDS);
  await expect(request).resolves.toMatchObject({ points: 1 });
});

test("waits for the audit events of a request whose caller is gone", async () => {
  const { request, stop, getWrittenEventCount } = await startSlowRequest(300);
  await expect(request).rejects.toMatchObject({ name: "ApiRequestError" });
  expect(getWrittenEventCount()).toBe(0);

  await stop();

  expect(await prisma.penaltyEntry.count()).toBe(1);
  expect(getWrittenEventCount()).toBe(1);
});

test("the health check fails without a database", async () => {
  const { server } = await startApi({ isHealthy: false });

  expect((await server.inject("/health")).statusCode).toBe(503);
  await server.close();
});
