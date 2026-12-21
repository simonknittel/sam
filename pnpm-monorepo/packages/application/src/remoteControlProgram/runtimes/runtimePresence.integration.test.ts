import { RELAY_LIMITS, RuntimeKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  LOG_FILE_ANNOUNCEMENT,
} from "../../../test/remoteControlProgram.js";
import { ConflictError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { claimRuntimePresence } from "./claimRuntimePresence.js";
import { endRuntimeLease } from "./endRuntimeLease.js";
import { listOwnRuntimes } from "./listOwnRuntimes.js";
import { renewRuntimeLease } from "./renewRuntimeLease.js";
import { storeRuntimeAnnouncement } from "./storeRuntimeAnnouncement.js";

const RUNTIME_ID = "0b6f1d3e-2a4c-4e8f-9a1b-3c5d7e9f1a2b";

beforeEach(async () => {
  await truncateAllTables();
});

const createOwner = () =>
  createCitizenActor("owner", ["remoteControlProgram;use"]);

const createHello = (runtimeId: string, runtimeVersion = "1.0.0") => ({
  runtime_id: runtimeId,
  runtime_kind: RuntimeKind.browser,
  runtime_version: runtimeVersion,
  oauth_grant_id: null,
});

const addMilliseconds = (date: Date, milliseconds: number) =>
  new Date(date.getTime() + milliseconds);

test("claims the presence of a runtime at the open, stores its announcement, and renews and ends its lease", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();

  const first = await claimRuntimePresence(
    context,
    owner,
    createHello(RUNTIME_ID),
  );
  expect(first).toEqual({
    runtimeId: RUNTIME_ID,
    kind: RuntimeKind.browser,
    runtimeVersion: "1.0.0",
    isOnline: true,
    connectedAt: TEST_NOW,
    leaseExpiresAt: addMilliseconds(
      TEST_NOW,
      RELAY_LIMITS.presenceLeaseMilliseconds,
    ),
    announcement: null,
  });
  await expect(
    storeRuntimeAnnouncement(context, owner, {
      runtime_id: RUNTIME_ID,
      announcement: LOG_FILE_ANNOUNCEMENT,
    }),
  ).resolves.toMatchObject({ announcement: LOG_FILE_ANNOUNCEMENT });

  // The next open connection of the same runtime starts without the announcement
  const reconnectedAt = addMilliseconds(TEST_NOW, 60_000);
  const reconnectContext = createTestApplicationContext({
    now: reconnectedAt,
  }).context;
  const second = await claimRuntimePresence(
    reconnectContext,
    owner,
    createHello(RUNTIME_ID, "1.1.0"),
  );
  expect(second).toMatchObject({
    runtimeVersion: "1.1.0",
    connectedAt: reconnectedAt,
    announcement: null,
  });

  const heartbeatAt = addMilliseconds(reconnectedAt, 15_000);
  const heartbeatContext = createTestApplicationContext({
    now: heartbeatAt,
  }).context;
  await expect(
    renewRuntimeLease(heartbeatContext, owner, { runtime_id: RUNTIME_ID }),
  ).resolves.toMatchObject({
    isOnline: true,
    leaseExpiresAt: addMilliseconds(
      heartbeatAt,
      RELAY_LIMITS.presenceLeaseMilliseconds,
    ),
  });

  // The close of the replaced first connection keeps the lease of the second
  await expect(
    endRuntimeLease(heartbeatContext, owner, {
      runtime_id: RUNTIME_ID,
      connected_at: first.connectedAt,
    }),
  ).resolves.toEqual({ isEnded: false });
  await expect(
    endRuntimeLease(heartbeatContext, owner, {
      runtime_id: RUNTIME_ID,
      connected_at: second.connectedAt,
    }),
  ).resolves.toEqual({ isEnded: true });

  await expect(listOwnRuntimes(heartbeatContext, owner)).resolves.toEqual({
    runtimes: [],
  });
});

test("refuses a runtime above the limit of the owner until a different runtime goes offline", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();
  const runtimeIds = Array.from(
    { length: RELAY_LIMITS.maximumRuntimesPerOwner + 1 },
    () => crypto.randomUUID(),
  );
  const onlineRuntimeIds = runtimeIds.slice(0, -1);
  const extraRuntimeId = runtimeIds.at(-1)!;
  for (const runtimeId of onlineRuntimeIds)
    await claimRuntimePresence(context, owner, createHello(runtimeId));

  const tooManyRuntimes = new ConflictError(
    RemoteControlProgramErrorMessage.TooManyRuntimes,
  );
  await expect(
    claimRuntimePresence(context, owner, createHello(extraRuntimeId)),
  ).rejects.toThrow(tooManyRuntimes);
  // A runtime that is online already connects again
  await expect(
    claimRuntimePresence(context, owner, createHello(onlineRuntimeIds[0]!)),
  ).resolves.toMatchObject({ isOnline: true });

  const [, offlineRuntimeId] = onlineRuntimeIds;
  await endRuntimeLease(context, owner, {
    runtime_id: offlineRuntimeId!,
    connected_at: TEST_NOW,
  });
  await expect(
    claimRuntimePresence(context, owner, createHello(extraRuntimeId)),
  ).resolves.toMatchObject({ runtimeId: extraRuntimeId });
});
