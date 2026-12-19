import {
  listActionRequests,
  requestGameAction,
  revokeOwnDesktopCompanionSignIn,
  RUNTIME_CONNECTION_TOKEN_AUDIENCE,
  type CitizenRealtimeEvent,
  type RelayActionRequest,
} from "@sam-monorepo/application";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  ActionResult,
  ActionResultReason,
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  createUpMessage,
  DownMessageType,
  GRPC_CONNECTOR,
  LOG_ENTRIES_CAPABILITY,
  LogAnalyzerEntryType,
  MINIMUM_RELAY_PROTOCOL_VERSION,
  RELAY_CLOSE_CODES,
  RELAY_LIMITS,
  RELAY_PROTOCOL_VERSION,
  RelayCloseReason,
  RuntimeKind,
  STATE_CAPABILITY_IDS,
  stateDeliveryEventPayloadSchema,
  UpMessageType,
  type ActionResultContent,
  type FeedEntriesContent,
  type FeedEntryKeysRequestContent,
} from "@sam-monorepo/domain";
import { SignJWT } from "jose";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  CHANGED_SETTINGS_FRAME,
  createGrpcFrameBlockContent,
  createGrpcFramesContent,
  createJoinPuLine,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  findStoredGrpcFrames,
  GRPC_ACTIONS_ANNOUNCEMENT,
  GRPC_ANNOUNCEMENT,
  LOG_FILE_ANNOUNCEMENT,
  PILOT_FRAME,
} from "../../../packages/application/test/remoteControlProgram.js";
import {
  createLogEntryRows,
  createOwner,
  createWatchLease,
  findCurrentStateRows,
  findLogEntryRows,
  findNumberFieldValues,
  findRuntimePresence,
  findUploadCountEvents,
  truncateAllTables,
} from "../test/database.js";
import {
  APP_BASE_URL,
  startRelay,
  type TestRelay,
} from "../test/relayHarness.js";
import { createStateDelivery } from "./delivery/index.js";

const RUNTIME_ID = "0b6f1d3e-2a4c-4e8f-9a1b-3c5d7e9f1a2b";
const OTHER_RUNTIME_ID = "7c1e5a90-3b2d-4f6e-8a7b-9c0d1e2f3a4b";

/** The WebSocket close code of `ws` for a message above `maxPayload` */
const MESSAGE_TOO_BIG_CLOSE_CODE = 1009;

/** The standard WebSocket close code for an unexpected condition of the server */
const INTERNAL_ERROR_CLOSE_CODE = 1011;

const DISCONNECT_USER_PATH = "/internal/disconnect-user";

const ONE_HOUR_MILLISECONDS = 60 * 60 * 1000;

/** The values of the header of the log file of the entry */
interface GameBuild {
  readonly game_environment: string | null;
  readonly game_build: string | null;
}

const LIVE_BUILD: GameBuild = {
  game_environment: "LIVE",
  game_build: "13220821",
};

const createJoinPuEntry = (lineNumber: number, gameBuild = LIVE_BUILD) => {
  const time = new Date(Date.UTC(2026, 10, 1, 12, 0, lineNumber));
  return {
    type: LogAnalyzerEntryType.JoinPu,
    raw_line: createJoinPuLine(time),
    event_at: time.toISOString(),
    line_number: lineNumber,
    ...gameBuild,
  };
};

/** The entries of two log files: of LIVE, and of a header without values */
const BATCH: FeedEntriesContent = {
  capability_id: CapabilityId.LogEntries,
  capability_version: LOG_ENTRIES_CAPABILITY.version,
  connector_id: ConnectorId.LogFile,
  connector_version: CONNECTOR_CATALOG[ConnectorId.LogFile].version,
  entries: [
    createJoinPuEntry(1),
    createJoinPuEntry(2, { game_environment: null, game_build: null }),
  ],
};

let relay: TestRelay | null = null;

const start = async (...options: Parameters<typeof startRelay>) => {
  relay = await startRelay(...options);
  return relay;
};

beforeEach(async () => {
  await truncateAllTables();
});

afterEach(async () => {
  const records = relay?.logRecords ?? [];
  await relay?.stop();
  relay = null;

  // A defect of the relay service shows as an error in its log
  expect(records.filter((record) => record.level === "error")).toEqual([]);
});

type TestClient = Awaited<ReturnType<TestRelay["connect"]>>["client"];

const announce = async (
  client: TestClient,
  content = LOG_FILE_ANNOUNCEMENT,
) => {
  const acknowledgement = await client.request(
    createUpMessage(UpMessageType.Announce, content),
  );
  expect(acknowledgement.result).toBe(AcknowledgementResult.Accepted);
};

/** A `grpc_frame_block` message with one frame of the shared test data */
const createGrpcFrameBlockMessage = (
  frame = PILOT_FRAME.frame,
  firstSequence = 0,
) => {
  const now = new Date();
  return createUpMessage(
    UpMessageType.GrpcFrameBlock,
    createGrpcFrameBlockContent([{ bytes: frame, observedAt: now }], {
      sentAt: now,
      firstSequence,
    }),
  );
};

/** Opens a connection of a desktop companion, and waits for the `welcome` */
const connectDesktopCompanion = async (
  { openClient, signInDesktopCompanion }: TestRelay,
  owner: Awaited<ReturnType<typeof createOwner>>,
  runtimeId = RUNTIME_ID,
  protocolVersion = RELAY_PROTOCOL_VERSION,
) => {
  const { issueToken } = await signInDesktopCompanion(owner);
  const client = await openClient();
  client.sendHello(await issueToken(runtimeId), runtimeId, {
    runtimeKind: RuntimeKind.desktop_companion,
    protocolVersion,
  });
  await client.waitForMessage(DownMessageType.Welcome);
  return client;
};

const upload = (client: TestClient, batch = BATCH) =>
  client.request(createUpMessage(UpMessageType.FeedEntries, batch));

const sendHeartbeat = (client: TestClient) =>
  client.request(createUpMessage(UpMessageType.Heartbeat, {}));

/** A time window of the key requests without entries */
const EMPTY_KEY_WINDOW = {
  start: new Date(Date.UTC(2026, 9, 1)).toISOString(),
  end: new Date(Date.UTC(2026, 9, 2)).toISOString(),
};

const createKeysRequest = (
  content: Omit<
    FeedEntryKeysRequestContent,
    "capability_id"
  > = EMPTY_KEY_WINDOW,
) =>
  createUpMessage(UpMessageType.FeedEntryKeysRequest, {
    capability_id: CapabilityId.LogEntries,
    ...content,
  });

const requestKeys = async (
  client: TestClient,
  content: Omit<FeedEntryKeysRequestContent, "capability_id">,
) => {
  const request = createKeysRequest(content);
  client.send(request);
  return (
    await client.waitForMessage(
      DownMessageType.FeedEntryKeys,
      (answer) => answer.content.message_id === request.id,
    )
  ).content;
};

const expectRefusal = async (client: TestClient, reason: RelayCloseReason) => {
  await expect(
    client.waitForMessage(DownMessageType.Refusal),
  ).resolves.toMatchObject({ content: { reason } });
  await expect(client.waitForClose()).resolves.toEqual({
    code: RELAY_CLOSE_CODES[reason],
  });
};

const expectClose = async (client: TestClient, reason: RelayCloseReason) => {
  await expect(
    client.waitForMessage(DownMessageType.Close),
  ).resolves.toMatchObject({ content: { reason } });
  await expect(client.waitForClose()).resolves.toEqual({
    code: RELAY_CLOSE_CODES[reason],
  });
};

test("a runtime with a valid token connects, announces and uploads", async () => {
  const { connect, deliveries } = await start();
  const owner = await createOwner();

  const { client, welcome } = await connect(owner, RUNTIME_ID);
  expect(welcome.content).toEqual({});

  await announce(client);
  expect(client.getMessages().map((message) => message.type)).toEqual([
    DownMessageType.Welcome,
    DownMessageType.Acknowledgement,
  ]);
  await expect(
    findRuntimePresence(owner.citizenId, RUNTIME_ID),
  ).resolves.toEqual({
    leaseExpiresAt: expect.any(Date),
    announcement: LOG_FILE_ANNOUNCEMENT,
    oauthGrantId: null,
  });

  await expect(upload(client)).resolves.toEqual({
    message_id: expect.any(String),
    result: AcknowledgementResult.Accepted,
    new_entry_count: 2,
  });
  await expect(findLogEntryRows(owner.citizenId)).resolves.toEqual([
    {
      type: LogAnalyzerEntryType.JoinPu,
      lineNumber: 1,
      runtimeId: RUNTIME_ID,
      gameEnvironment: "LIVE",
      gameBuild: "13220821",
    },
    {
      type: LogAnalyzerEntryType.JoinPu,
      lineNumber: 2,
      runtimeId: RUNTIME_ID,
      gameEnvironment: null,
      gameBuild: null,
    },
  ]);
  expect(deliveries).toEqual([
    {
      ownerCitizenId: owner.citizenId,
      capabilityId: CapabilityId.LogEntries,
      entries: [
        expect.objectContaining({ lineNumber: 1 }),
        expect.objectContaining({ lineNumber: 2 }),
      ],
    },
  ]);

  // The close ends the lease and writes the counts of the connection
  await client.close();
  await vi.waitFor(async () => {
    const lease = await findRuntimePresence(owner.citizenId, RUNTIME_ID);
    expect(lease?.leaseExpiresAt.getTime()).toBeLessThanOrEqual(Date.now());
  });
  await expect(findUploadCountEvents()).resolves.toEqual([
    {
      createdById: owner.userId,
      data: expect.objectContaining({
        ownerCitizenId: owner.citizenId,
        runtimeId: RUNTIME_ID,
        capabilityId: CapabilityId.LogEntries,
        newEntryCount: 2,
        duplicateEntryCount: 0,
        refusedEntryCount: 0,
      }),
    },
  ]);
});

test("a resend after a reconnect makes no duplicate", async () => {
  const { connect } = await start();
  const owner = await createOwner();

  const first = await connect(owner, RUNTIME_ID);
  await announce(first.client);
  await expect(upload(first.client)).resolves.toMatchObject({
    new_entry_count: 2,
  });
  await first.client.close();

  const second = await connect(owner, RUNTIME_ID);
  await announce(second.client);
  await expect(upload(second.client)).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    new_entry_count: 0,
  });
  await expect(findLogEntryRows(owner.citizenId)).resolves.toHaveLength(2);
});

test("refuses a token that is not valid and a page of a different origin", async () => {
  const { openClient, issueToken } = await start();
  const owner = await createOwner();
  const expiredToken = await issueToken(
    owner,
    RUNTIME_ID,
    new Date(Date.now() - 2 * RELAY_LIMITS.connectionTokenLifetimeMilliseconds),
  );

  const client = await openClient();
  client.sendHello(expiredToken, RUNTIME_ID);
  await expectRefusal(client, RelayCloseReason.TokenNotValid);

  await expect(
    openClient({ origin: "https://other.example.com" }),
  ).rejects.toThrow("403");
});

test("renews the token over the open connection, and closes the connection at the end of the grace time", async () => {
  const { connect, issueToken, signingKey } = await start({
    timing: {
      tokenRenewalGraceMilliseconds: 0,
      connectionCheckIntervalMilliseconds: 50,
    },
  });
  const owner = await createOwner();
  const { client } = await connect(owner, RUNTIME_ID);

  await expect(
    client.request(
      createUpMessage(UpMessageType.TokenRenewal, {
        token: await issueToken(owner, RUNTIME_ID),
      }),
    ),
  ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted });

  // A token that is not valid does not close the connection, the runtime tries again
  await expect(
    client.request(
      createUpMessage(UpMessageType.TokenRenewal, { token: "not-a-token" }),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Refused,
    error_code: AcknowledgementErrorCode.TokenNotValid,
  });

  // A token that expires in two seconds, without a grace time
  const shortToken = await new SignJWT({
    citizen_id: owner.citizenId,
    runtime_id: RUNTIME_ID,
    admin_mode: false,
  })
    .setProtectedHeader({ alg: signingKey.algorithm, kid: signingKey.keyId })
    .setIssuer(APP_BASE_URL)
    .setAudience(RUNTIME_CONNECTION_TOKEN_AUDIENCE)
    .setSubject(owner.userId)
    .setIssuedAt()
    .setExpirationTime("2 seconds")
    .sign(signingKey.privateKey);
  await expect(
    client.request(
      createUpMessage(UpMessageType.TokenRenewal, { token: shortToken }),
    ),
  ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted });

  await expectClose(client, RelayCloseReason.TokenNotValid);
});

test("a desktop companion connects with a token of its OAuth grant, its presence keeps the grant, and its sign-out closes the connection at the next renewal", async () => {
  const {
    openClient,
    signInDesktopCompanion,
    createAppContext,
    createOwnerActor,
  } = await start();
  const owner = await createOwner();
  const { grantId, issueToken } = await signInDesktopCompanion(owner);
  // The program got the token of the renewal before the sign-out
  const helloToken = await issueToken(RUNTIME_ID);
  const renewalToken = await issueToken(RUNTIME_ID);

  const client = await openClient();
  client.sendHello(helloToken, RUNTIME_ID, {
    runtimeKind: RuntimeKind.desktop_companion,
  });
  await client.waitForMessage(DownMessageType.Welcome);
  await expect(
    findRuntimePresence(owner.citizenId, RUNTIME_ID),
  ).resolves.toMatchObject({ oauthGrantId: grantId });
  await announce(client);
  await expect(upload(client)).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    new_entry_count: 2,
  });

  // The sign-out in the sharing popover
  await expect(
    revokeOwnDesktopCompanionSignIn(
      createAppContext(),
      createOwnerActor(owner),
      { grant_id: grantId },
    ),
  ).resolves.toEqual({ isChanged: true });
  await expect(sendHeartbeat(client)).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
  });

  client.send(
    createUpMessage(UpMessageType.TokenRenewal, { token: renewalToken }),
  );
  await expectClose(client, RelayCloseReason.AccessDenied);
});

test("limits the uploads of a runtime also across a reconnect, and closes a connection with too many errors or with a message above the size limit", async () => {
  const { connect } = await start();
  const owner = await createOwner();

  const first = await connect(owner, RUNTIME_ID);
  await announce(first.client);
  // The burst of the rate limit, then one batch above the rate
  const batches = Array.from(
    { length: RELAY_LIMITS.uploadBurstBatches + 1 },
    () => createUpMessage(UpMessageType.FeedEntries, BATCH),
  );
  for (const batch of batches) first.client.send(batch);
  const acknowledgements = await Promise.all(
    batches.map((batch) => first.client.waitForAcknowledgement(batch)),
  );
  expect(
    acknowledgements.map((acknowledgement) => acknowledgement.content.result),
  ).toEqual([
    ...Array.from(
      { length: RELAY_LIMITS.uploadBurstBatches },
      () => AcknowledgementResult.Accepted,
    ),
    AcknowledgementResult.Refused,
  ]);
  expect(acknowledgements.at(-1)?.content).toMatchObject({
    error_code: AcknowledgementErrorCode.RateLimitExceeded,
  });

  // A new connection of the runtime continues the rate, within one interval of the capability
  await first.client.close();
  const second = await connect(owner, RUNTIME_ID);
  await announce(second.client);
  await expect(upload(second.client)).resolves.toMatchObject({
    result: AcknowledgementResult.Refused,
    error_code: AcknowledgementErrorCode.RateLimitExceeded,
  });

  // Each message with a valid envelope but no valid content gets its `ack`
  const notValidMessages = Array.from(
    { length: RELAY_LIMITS.maximumErrorsPerMinute },
    () => ({
      type: UpMessageType.Heartbeat,
      id: crypto.randomUUID(),
      protocol_version: RELAY_PROTOCOL_VERSION,
      content: "not valid",
    }),
  );
  for (const message of notValidMessages)
    second.client.send(JSON.stringify(message));
  await expect(
    Promise.all(
      notValidMessages.map(
        async (message) =>
          (await second.client.waitForAcknowledgement(message)).content,
      ),
    ),
  ).resolves.toEqual(
    notValidMessages.map((message) => ({
      message_id: message.id,
      result: AcknowledgementResult.Refused,
      error_code: AcknowledgementErrorCode.MessageNotValid,
    })),
  );
  // The batch above the rate and these messages are 11 errors in one minute
  await expectClose(second.client, RelayCloseReason.TooManyErrors);

  const third = await connect(owner, RUNTIME_ID);
  third.client.send("x".repeat(RELAY_LIMITS.maximumMessageBytes + 1));
  await expect(third.client.waitForClose()).resolves.toEqual({
    code: MESSAGE_TOO_BIG_CLOSE_CODE,
  });
});

test("limits the heartbeats of a connection", async () => {
  const { connect } = await start();
  const owner = await createOwner();
  const { client } = await connect(owner, RUNTIME_ID);

  const heartbeats = Array.from({ length: 4 }, () =>
    createUpMessage(UpMessageType.Heartbeat, {}),
  );
  for (const heartbeat of heartbeats) client.send(heartbeat);

  await expect(
    Promise.all(
      heartbeats.map(
        async (heartbeat) =>
          (await client.waitForAcknowledgement(heartbeat)).content,
      ),
    ),
  ).resolves.toEqual([
    expect.objectContaining({ result: AcknowledgementResult.Accepted }),
    expect.objectContaining({ result: AcknowledgementResult.Accepted }),
    expect.objectContaining({ result: AcknowledgementResult.Accepted }),
    expect.objectContaining({
      result: AcknowledgementResult.Refused,
      error_code: AcknowledgementErrorCode.RateLimitExceeded,
    }),
  ]);
});

test("limits the hellos of an owner, and a refused hello keeps the presence of the open connection", async () => {
  const { connect, openClient, issueToken } = await start();
  const owner = await createOwner();
  const open = await connect(owner, RUNTIME_ID);
  await announce(open.client);

  // The other 9 hellos of the limit of 10 in one minute. Each connection replaces the previous connection of its runtime.
  for (let helloCount = 1; helloCount < 10; helloCount++)
    await connect(owner, OTHER_RUNTIME_ID);

  const refused = await openClient();
  refused.sendHello(await issueToken(owner, RUNTIME_ID), RUNTIME_ID);
  await expectRefusal(refused, RelayCloseReason.TooManyErrors);

  await expect(sendHeartbeat(open.client)).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
  });
  const lease = await findRuntimePresence(owner.citizenId, RUNTIME_ID);
  expect(lease?.leaseExpiresAt.getTime()).toBeGreaterThan(Date.now());
  expect(lease?.announcement).toEqual(LOG_FILE_ANNOUNCEMENT);
});

test("limits the sockets that wait for their welcome", async () => {
  const { openClient, issueToken } = await start({
    maximumUnauthenticatedSockets: 1,
  });
  const owner = await createOwner();

  const waiting = await openClient();
  await expect(openClient()).rejects.toThrow("503");

  // An open connection does not count
  waiting.sendHello(await issueToken(owner, RUNTIME_ID), RUNTIME_ID);
  await waiting.waitForMessage(DownMessageType.Welcome);
  await expect(openClient()).resolves.toBeDefined();
});

test("a key set of the app that cannot be read is an internal error, not a token that is not valid", async () => {
  const { openClient, issueToken, getHttpUrl, setKeySetAvailable, logRecords } =
    await start();
  const owner = await createOwner();
  const token = await issueToken(owner, RUNTIME_ID);
  setKeySetAvailable(false);

  // The runtime connects again after its delay
  const client = await openClient();
  client.sendHello(token, RUNTIME_ID);
  await expect(client.waitForClose()).resolves.toEqual({
    code: INTERNAL_ERROR_CLOSE_CODE,
  });

  // The app sends the request again
  const response = await fetch(getHttpUrl(DISCONNECT_USER_PATH), {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(5_000),
  });
  expect(response.status).toBe(503);

  expect(
    logRecords
      .filter((record) => record.level === "error")
      .map((record) => record.message),
  ).toEqual([
    "The handshake of a runtime failed",
    "The key set of the app cannot be read",
  ]);
  // The errors that the test expects
  logRecords.splice(0);
});

test("the Unleash flag of the program closes the connections and refuses new ones", async () => {
  const { connect, openClient, issueToken, setProgramTurnedOff } =
    await start();
  const owner = await createOwner();
  const { client } = await connect(owner, RUNTIME_ID);
  await announce(client);

  setProgramTurnedOff(true);
  await expectClose(client, RelayCloseReason.ProgramTurnedOff);

  const nextClient = await openClient();
  nextClient.sendHello(await issueToken(owner, RUNTIME_ID), RUNTIME_ID);
  await expectRefusal(nextClient, RelayCloseReason.ProgramTurnedOff);
});

test("a ban closes the connections, also in their handshake", async () => {
  const {
    connect,
    openClient,
    createAppContext,
    createOwnerActor,
    getHttpUrl,
    issueToken,
  } = await start();
  const owner = await createOwner();
  const { client } = await connect(owner, RUNTIME_ID);
  await announce(client);

  // An internal request without a valid token changes nothing
  const disconnectUrl = getHttpUrl(DISCONNECT_USER_PATH);
  const withoutToken = await fetch(disconnectUrl, {
    method: "POST",
    signal: AbortSignal.timeout(5_000),
  });
  const withConnectionToken = await fetch(disconnectUrl, {
    method: "POST",
    headers: {
      authorization: `Bearer ${await issueToken(owner, RUNTIME_ID)}`,
    },
    signal: AbortSignal.timeout(5_000),
  });
  expect([withoutToken.status, withConnectionToken.status]).toEqual([401, 401]);

  // The ban of the app. The database has no ban: like a handshake that read the user before the ban.
  await createAppContext().relay?.disconnectUser(owner.userId);
  await expectClose(client, RelayCloseReason.AccessDenied);

  const inHandshake = await openClient();
  inHandshake.sendHello(await issueToken(owner, RUNTIME_ID), RUNTIME_ID);
  await expectRefusal(inHandshake, RelayCloseReason.AccessDenied);
});

test("a second connection of the same runtime replaces the older connection", async () => {
  const { connect, getHttpUrl } = await start();
  const owner = await createOwner();

  const older = await connect(owner, RUNTIME_ID);
  const newer = await connect(owner, RUNTIME_ID);

  await expectClose(older.client, RelayCloseReason.Replaced);
  await expect(sendHeartbeat(newer.client)).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
  });
  // The close of the older connection does not end the lease of the newer connection
  const lease = await findRuntimePresence(owner.citizenId, RUNTIME_ID);
  expect(lease?.leaseExpiresAt.getTime()).toBeGreaterThan(Date.now());

  const health = await fetch(getHttpUrl("/health"), {
    signal: AbortSignal.timeout(5_000),
  });
  expect(health.status).toBe(200);
});

test("a runtime gets the keys of its own entries in the time window in pages", async () => {
  const { connect } = await start();
  const owner = await createOwner();
  const otherOwner = await createOwner("other");
  const windowStart = new Date(Date.UTC(2026, 10, 1));
  const windowEnd = new Date(windowStart.getTime() + ONE_HOUR_MILLISECONDS);
  const getTimeInWindow = (seconds: number) =>
    new Date(windowStart.getTime() + seconds * 1_000);
  const ownKeys = await createLogEntryRows(
    owner.citizenId,
    Array.from(
      { length: RELAY_LIMITS.maximumFeedEntryKeysPerPage + 1 },
      (_, index) => getTimeInWindow(index),
    ),
  );
  await createLogEntryRows(owner.citizenId, [
    new Date(windowStart.getTime() - 1),
    windowEnd,
  ]);
  await createLogEntryRows(otherOwner.citizenId, [getTimeInWindow(3_000)]);
  const { client } = await connect(owner, RUNTIME_ID);

  const window = {
    start: windowStart.toISOString(),
    end: windowEnd.toISOString(),
  };
  const firstPage = await requestKeys(client, window);
  expect(firstPage.keys).toHaveLength(RELAY_LIMITS.maximumFeedEntryKeysPerPage);
  expect(firstPage.next_page_cursor).toBe(firstPage.keys.at(-1));

  const lastPage = await requestKeys(client, {
    ...window,
    page_cursor: firstPage.next_page_cursor ?? undefined,
  });
  expect(lastPage).toEqual({
    message_id: expect.any(String),
    keys: [expect.any(String)],
    next_page_cursor: null,
  });
  // No key of a different owner and no key outside of the time window
  expect([...firstPage.keys, ...lastPage.keys]).toEqual(ownKeys.toSorted());
  // The answer replaces the `ack`
  expect(client.getMessages(DownMessageType.Acknowledgement)).toEqual([]);
});

test("refuses a hello of a protocol version below the minimum with update_necessary", async () => {
  const { openClient, issueToken } = await start();
  const owner = await createOwner();

  const client = await openClient();
  client.sendHello(await issueToken(owner, RUNTIME_ID), RUNTIME_ID, {
    protocolVersion: MINIMUM_RELAY_PROTOCOL_VERSION - 1,
  });
  await expectRefusal(client, RelayCloseReason.UpdateNecessary);
});

test("limits the key requests of a connection", async () => {
  const { connect } = await start();
  const owner = await createOwner();

  const { client } = await connect(owner, RUNTIME_ID);
  // The burst of the limit, then one request above the rate
  const requests = Array.from(
    { length: RELAY_LIMITS.feedEntryKeyRequestBurstSize },
    () => createKeysRequest(),
  );
  const requestAboveRate = createKeysRequest();
  for (const request of [...requests, requestAboveRate]) client.send(request);

  await expect(
    client.waitForAcknowledgement(requestAboveRate),
  ).resolves.toMatchObject({
    content: {
      result: AcknowledgementResult.Refused,
      error_code: AcknowledgementErrorCode.RateLimitExceeded,
    },
  });
  // The other requests wait in the data lane, or get `internal_error` when it is full
  await expect(
    client.waitForMessage(
      DownMessageType.FeedEntryKeys,
      (answer) => answer.content.message_id === requests[0]?.id,
    ),
  ).resolves.toMatchObject({ content: { keys: [], next_page_cursor: null } });
});

test("a desktop companion uploads frames: the relay stores the states, the history and the frames, delivers the states to a viewer with a grant, and limits the rate of the uploads", async () => {
  const testRelay = await start();
  const { stateDeliveries, connect, context } = testRelay;
  const owner = await createOwner();
  const client = await connectDesktopCompanion(testRelay, owner);
  await announce(client, GRPC_ANNOUNCEMENT);
  await expect(client.request(createGrpcFrameBlockMessage())).resolves.toEqual({
    message_id: expect.any(String),
    result: AcknowledgementResult.Accepted,
  });
  await expect(findCurrentStateRows(owner.citizenId)).resolves.toEqual([
    {
      capabilityId: CapabilityId.GameSession,
      runtimeId: RUNTIME_ID,
      value: PILOT_FRAME.expected.game_session,
    },
    {
      capabilityId: CapabilityId.Location,
      runtimeId: RUNTIME_ID,
      value: PILOT_FRAME.expected.location,
    },
    {
      capabilityId: CapabilityId.PlayerStatus,
      runtimeId: RUNTIME_ID,
      value: PILOT_FRAME.expected.player_status,
    },
    {
      capabilityId: CapabilityId.WalletBalance,
      runtimeId: RUNTIME_ID,
      value: PILOT_FRAME.expected.wallet_balance,
    },
  ]);
  const healthPath = "vitals.health.current";
  const { health } = PILOT_FRAME.expected.player_status!.vitals!;
  await expect(
    findNumberFieldValues(owner.citizenId, healthPath),
  ).resolves.toEqual([health.current]);
  await expect(findStoredGrpcFrames()).resolves.toMatchObject([
    { runtimeId: RUNTIME_ID, bytes: PILOT_FRAME.frame },
  ]);
  expect(stateDeliveries).toEqual([
    {
      ownerCitizenId: owner.citizenId,
      states: [
        expect.objectContaining({
          capability_id: CapabilityId.PlayerStatus,
          owner_id: owner.citizenId,
          connector_id: ConnectorId.Grpc,
        }),
        expect.objectContaining({ capability_id: CapabilityId.WalletBalance }),
        expect.objectContaining({ capability_id: CapabilityId.Location }),
        expect.objectContaining({ capability_id: CapabilityId.GameSession }),
      ],
    },
  ]);

  // The delivery sends the states to the watching viewers with a grant: the grant gives only `player_status`
  const viewer = await createOwner("viewer");
  await createShareGrantRow(owner.citizenId, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  for (const capabilityId of STATE_CAPABILITY_IDS)
    await createWatchLease(viewer.citizenId, capabilityId, [owner.citizenId]);
  const publishedEvents: CitizenRealtimeEvent[] = [];
  const stateDelivery = createStateDelivery({
    context: {
      ...context,
      realtime: {
        terminateUserConnections: async () => undefined,
        publishToCitizens: async (events) => {
          publishedEvents.push(...events);
        },
      },
    },
    maximumEventPayloadBytes: 100 * 1_024,
  });
  stateDelivery.deliver(stateDeliveries[0]!);
  await stateDelivery.close();
  expect(
    publishedEvents.map((event) => ({
      citizenId: event.citizenId,
      states: stateDeliveryEventPayloadSchema.parse(event.data).states,
    })),
  ).toEqual([
    {
      citizenId: viewer.citizenId,
      states: [
        expect.objectContaining({
          capability_id: CapabilityId.PlayerStatus,
          value: PILOT_FRAME.expected.player_status,
        }),
      ],
    },
  ]);

  // The burst of the rate with one block and its resends, then one message above the rate
  const messages = Array.from({ length: RELAY_LIMITS.uploadBurstBatches }, () =>
    createGrpcFrameBlockMessage(CHANGED_SETTINGS_FRAME.frame, 1),
  );
  for (const message of messages) client.send(message);
  const acknowledgements = await Promise.all(
    messages.map(
      async (message) => (await client.waitForAcknowledgement(message)).content,
    ),
  );
  expect(acknowledgements.at(-1)).toMatchObject({
    result: AcknowledgementResult.Refused,
    error_code: AcknowledgementErrorCode.RateLimitExceeded,
  });
  expect(
    acknowledgements
      .slice(0, -1)
      .every(
        (acknowledgement) =>
          acknowledgement.result === AcknowledgementResult.Accepted,
      ),
  ).toBe(true);
  // The relay delivers the new values at once, and ignores the resends
  expect(stateDeliveries).toHaveLength(2);
  expect(stateDeliveries[1]).toEqual({
    ownerCitizenId: owner.citizenId,
    states: Object.values(CHANGED_SETTINGS_FRAME.expected).map((value) =>
      expect.objectContaining({ value }),
    ),
  });
  await expect(findStoredGrpcFrames()).resolves.toHaveLength(2);

  // A browser runtime has no gRPC connector
  const { client: browserClient } = await connect(owner, OTHER_RUNTIME_ID);
  await announce(browserClient, GRPC_ANNOUNCEMENT);
  await expect(
    browserClient.request(createGrpcFrameBlockMessage()),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Refused,
    error_code: AcknowledgementErrorCode.MessageNotValid,
  });

  // The stream continues after a reconnect, also with a resend
  await client.close();
  const nextClient = await connectDesktopCompanion(testRelay, owner);
  await announce(nextClient, GRPC_ANNOUNCEMENT);
  // The rate of the runtime also applies to its next connection
  await vi.waitFor(
    () =>
      expect(
        nextClient.request(
          createGrpcFrameBlockMessage(CHANGED_SETTINGS_FRAME.frame, 1),
        ),
      ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted }),
    {
      timeout: 5 * GRPC_CONNECTOR.minimumUploadIntervalMilliseconds,
      interval: 250,
    },
  );
  await expect(findStoredGrpcFrames()).resolves.toHaveLength(2);
});

test("a desktop companion of protocol 6 uploads frames, and the relay forgets its upload state at the close", async () => {
  const testRelay = await start();
  const owner = await createOwner();
  const client = await connectDesktopCompanion(testRelay, owner, RUNTIME_ID, 6);
  await announce(client, GRPC_ANNOUNCEMENT);
  const message = createUpMessage(
    UpMessageType.GrpcFrames,
    createGrpcFramesContent([
      { bytes: PILOT_FRAME.frame, observedAt: new Date() },
    ]),
  );

  await expect(client.request(message)).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
  });
  await expect(findStoredGrpcFrames()).resolves.toMatchObject([
    { runtimeId: RUNTIME_ID, bytes: PILOT_FRAME.frame },
  ]);

  const memory = testRelay.context.stateUploadMemory!;
  const runtime = { ownerId: owner.citizenId, runtimeId: RUNTIME_ID };
  expect(memory.get(runtime)).toBeDefined();
  await client.close();
  await vi.waitFor(() => {
    expect(memory.get(runtime)).toBeUndefined();
  });
});

/** The first `action_request` that is not one of the known requests */
const waitForActionRequest = (
  client: TestClient,
  knownRequestIds: readonly string[] = [],
) =>
  client.waitForMessage(
    DownMessageType.ActionRequest,
    (message) => !knownRequestIds.includes(message.content.request_id),
  );

const sendActionResult = (
  client: TestClient,
  requestId: string,
  result: ActionResultContent["result"],
  reason: string | null = null,
) =>
  client.request(
    createUpMessage(UpMessageType.ActionResult, {
      request_id: requestId,
      result,
      reason,
    }),
  );

test("an action request of the app reaches the desktop companion of the owner, which answers with the result, and the app records it in the action log", async () => {
  const testRelay = await start();
  const { createAppContext, createOwnerActor, logRecords } = testRelay;
  const owner = await createOwner();
  const client = await connectDesktopCompanion(testRelay, owner);
  await announce(client, GRPC_ACTIONS_ANNOUNCEMENT);
  const actor = createOwnerActor(owner);

  // The clock of an app context stands still: each request gets a new one
  const applied = requestGameAction(createAppContext(), actor, {
    owner_citizen_id: owner.citizenId,
    action_name: "v_invoke_ping",
    hold_milliseconds: 500,
  });
  const appliedRequest = await waitForActionRequest(client);
  expect(appliedRequest.content).toEqual({
    request_id: expect.any(String),
    capability_id: CapabilityId.GameActions,
    capability_version: 1,
    action_name: "v_invoke_ping",
    hold_milliseconds: 500,
    time_to_live_milliseconds: 10_000,
  });
  // A runtime sends no reason for `applied`
  await expect(
    sendActionResult(
      client,
      appliedRequest.content.request_id,
      ActionResult.Applied,
      "ignored",
    ),
  ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted });
  await expect(applied).resolves.toMatchObject({
    requestId: appliedRequest.content.request_id,
    runtimeId: RUNTIME_ID,
    result: ActionResult.Applied,
    reason: null,
  });

  const failed = requestGameAction(createAppContext(), actor, {
    owner_citizen_id: owner.citizenId,
    action_name: "v_lights_on",
    hold_milliseconds: null,
  });
  const failedRequest = await waitForActionRequest(client, [
    appliedRequest.content.request_id,
  ]);
  await sendActionResult(
    client,
    failedRequest.content.request_id,
    ActionResult.Failed,
    ActionResultReason.RateLimited,
  );
  await expect(failed).resolves.toMatchObject({
    result: ActionResult.Failed,
    reason: ActionResultReason.RateLimited,
  });

  // A second result of a finished request: the relay service ignores it
  await expect(
    sendActionResult(
      client,
      appliedRequest.content.request_id,
      ActionResult.Failed,
    ),
  ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted });
  expect(logRecords).toContainEqual(
    expect.objectContaining({
      level: "info",
      message: "Ignored an action result without a waiting request",
    }),
  );

  await expect(
    listActionRequests(createAppContext(), actor, {
      owner_citizen_id: owner.citizenId,
      limit: 25,
    }),
  ).resolves.toMatchObject({
    requests: [
      { actionName: "v_lights_on", result: ActionResult.Failed },
      { actionName: "v_invoke_ping", result: ActionResult.Applied },
    ],
  });
});

test("the relay service sends an action request only to the newest runtime with protocol 6 and the action rule on, answers expired without a result, refuses a known request id, limits the requests and follows the Unleash flag", async () => {
  const testRelay = await start({
    timing: { actionResultWaitMilliseconds: 300 },
  });
  const { createAppContext, setProgramTurnedOff, getHttpUrl } = testRelay;
  const owner = await createOwner();
  const requester = await createOwner("requester");
  const { relay } = createAppContext();
  if (relay === null) throw new Error("The app has no relay service");
  const createRequest = (
    ownerCitizenId = owner.citizenId,
  ): RelayActionRequest => ({
    requestId: crypto.randomUUID(),
    ownerCitizenId,
    requesterCitizenId: requester.citizenId,
    actionName: "v_lights_on",
    holdMilliseconds: null,
  });
  const noRuntime = {
    result: ActionResult.Unavailable,
    reason: ActionResultReason.NoRuntime,
    runtimeId: null,
  };

  // Protocol 5: its announcement has no action rules
  const olderClient = await connectDesktopCompanion(
    testRelay,
    owner,
    RUNTIME_ID,
    MINIMUM_RELAY_PROTOCOL_VERSION,
  );
  await announce(olderClient, GRPC_ACTIONS_ANNOUNCEMENT);
  await expect(
    findRuntimePresence(owner.citizenId, RUNTIME_ID),
  ).resolves.toMatchObject({
    announcement: {
      local_access_layer: { action_rules: [] },
    },
  });
  await expect(relay.requestAction(createRequest())).resolves.toEqual(
    noRuntime,
  );
  await expect(
    olderClient.request(
      createUpMessage(UpMessageType.ActionResult, {
        request_id: crypto.randomUUID(),
        result: ActionResult.Applied,
        reason: null,
      }),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Refused,
    error_code: AcknowledgementErrorCode.MessageNotValid,
  });
  // The switch of the actions is off
  const newerClient = await connectDesktopCompanion(
    testRelay,
    owner,
    OTHER_RUNTIME_ID,
  );
  await announce(newerClient, GRPC_ANNOUNCEMENT);
  await expect(relay.requestAction(createRequest())).resolves.toEqual(
    noRuntime,
  );

  // Two runtimes with the rule on: the newest presence gets the request
  await announce(newerClient, GRPC_ACTIONS_ANNOUNCEMENT);
  const newestClient = await connectDesktopCompanion(
    testRelay,
    owner,
    RUNTIME_ID,
  );
  await announce(newestClient, GRPC_ACTIONS_ANNOUNCEMENT);
  const expiredRequest = createRequest();
  await expect(relay.requestAction(expiredRequest)).resolves.toEqual({
    result: ActionResult.Expired,
    reason: ActionResultReason.NoResult,
    runtimeId: RUNTIME_ID,
  });
  await expect(waitForActionRequest(newestClient)).resolves.toMatchObject({
    content: { request_id: expiredRequest.requestId },
  });
  expect(newerClient.getMessages(DownMessageType.ActionRequest)).toEqual([]);
  // A result after the end of the wait
  await expect(
    sendActionResult(
      newestClient,
      expiredRequest.requestId,
      ActionResult.Applied,
    ),
  ).resolves.toMatchObject({ result: AcknowledgementResult.Accepted });

  // A copy of the token of a request
  await expect(relay.requestAction(expiredRequest)).rejects.toThrow("409");
  const withoutToken = await fetch(getHttpUrl("/internal/request-action"), {
    method: "POST",
    signal: AbortSignal.timeout(5_000),
  });
  expect(withoutToken.status).toBe(401);

  // 5 at once, then 2 in each second, for each requester and owner
  const ownerWithoutRuntime = await createOwner("ownerWithoutRuntime");
  const answers = [];
  for (let index = 0; index < 6; index++)
    answers.push(
      await relay.requestAction(createRequest(ownerWithoutRuntime.citizenId)),
    );
  expect(answers).toEqual([
    ...Array.from({ length: 5 }, () => noRuntime),
    {
      result: ActionResult.Refused,
      reason: ActionResultReason.TooManyRequests,
      runtimeId: null,
    },
  ]);

  setProgramTurnedOff(true);
  await expect(
    relay.requestAction({
      ...createRequest(),
      requesterCitizenId: owner.citizenId,
    }),
  ).resolves.toEqual({
    result: ActionResult.Refused,
    reason: ActionResultReason.ProgramTurnedOff,
    runtimeId: null,
  });
});
