import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  ActionResult,
  ActionResultReason,
  CapabilityId,
  DownMessageType,
  LOG_ENTRIES_CAPABILITY,
  RELAY_LIMITS,
  RUNTIME_LIMITS,
  RateLimiter,
  RelayCloseReason,
  RuntimeKind,
  UpMessageType,
  createUpMessage,
  getRelayCloseReasonOfCode,
  isCapabilitySourceAnnounced,
  parseDownMessage,
  shouldReconnectAfterClose,
  type AnnounceContent,
  type DownMessageOfType,
  type FeedEntryKeysRequestContent,
  type UpMessage,
} from "@sam-monorepo/domain";
import { CHANNEL_CLIENT_LIMITS } from "./channelLimits.js";
import {
  ChannelEndReason,
  ChannelStatus,
  ConnectionTokenRefusedError,
  DEFAULT_TIMERS,
  INITIAL_CHANNEL_STATE,
  isProgramTurnedOff,
  type ChannelClientOptions,
  type ChannelCloseReason,
  type ChannelState,
  type ChannelStateListener,
  type ChannelTimers,
  type ChannelWebSocket,
  type ConnectionTokenGrant,
  type CreateChannelWebSocket,
  type OwnEntryKeysPage,
  type OwnEntryKeysQuery,
  type UploadBatch,
} from "./channelTypes.js";
import { getReconnectDelayMilliseconds } from "./reconnectDelay.js";

const createBrowserWebSocket: CreateChannelWebSocket = (url, handlers) => {
  const socket = new WebSocket(url);
  socket.addEventListener("open", () => handlers.onOpen());
  socket.addEventListener("message", (event) => handlers.onMessage(event.data));
  socket.addEventListener("close", (event) => handlers.onClose(event.code));
  return socket;
};

const CHANNEL_END_REASONS = new Set<ChannelCloseReason | null>(
  Object.values(ChannelEndReason),
);

const isChannelEndReason = (
  reason: ChannelCloseReason | null,
): reason is ChannelEndReason => CHANNEL_END_REASONS.has(reason);

/** The client connects again after a close for this reason */
const shouldReconnect = (reason: ChannelCloseReason | null) =>
  !isChannelEndReason(reason) && shouldReconnectAfterClose(reason);

/** The runtime makes each announcement in the same way */
const isSameAnnouncement = (first: AnnounceContent, second: AnnounceContent) =>
  JSON.stringify(first) === JSON.stringify(second);

enum ConnectionTimer {
  Handshake = "handshake",
  Heartbeat = "heartbeat",
  TokenRenewal = "token_renewal",
  TokenExpiry = "token_expiry",
  /** The next `announce`: after the rate of the relay, or after a refusal */
  Announcement = "announcement",
}

/** The state of one connection attempt, from the token request to the close */
interface Connection {
  socket: ChannelWebSocket | null;
  isWelcomed: boolean;
  /** The first `ack` of a heartbeat shows a stable connection */
  isStable: boolean;
  /** The request time of the last token that the relay accepted */
  tokenRequestedAt: number;
  outstandingHeartbeatId: string | null;
  renewal: { readonly messageId: string; readonly requestedAt: number } | null;
  /**
   * The `announce` without an `ack`. The client sends one at a time, and
   * after its `ack` the newest announcement when it is different.
   */
  pendingAnnouncement: {
    readonly messageId: string;
    readonly content: AnnounceContent;
  } | null;
  /** The client sends batches only for the parts of this announcement */
  acknowledgedAnnouncement: AnnounceContent | null;
  /** The relay limits the `announce` messages of each connection */
  readonly announcementRate: RateLimiter;
  readonly cancelTimers: Map<ConnectionTimer, () => void>;
  readonly tokenRequests: Set<AbortController>;
}

/** A request for one page of the own entry keys (see `requestOwnEntryKeys()`) */
interface OwnEntryKeysRequest {
  readonly content: FeedEntryKeysRequestContent;
  readonly resolve: (page: OwnEntryKeysPage) => void;
  readonly reject: (error: Error) => void;
  readonly cancelTimeout: () => void;
  /**
   * The id of the message on the current connection. Null: the request
   * waits for the send.
   */
  messageId: string | null;
}

/**
 * The channel client of the browser runtime: the WebSocket client for the
 * protocol of the relay service (see `protocol.ts` of the domain package).
 * It does the handshake and the announcement, sends the heartbeats, renews
 * the token, uploads the batches of `log_entries` of the runtime until their
 * `ack`, requests the keys of the own entries, and connects again after a
 * lost connection.
 */
export class ChannelClient<Batch extends UploadBatch> {
  readonly #options: ChannelClientOptions<Batch>;
  readonly #timers: ChannelTimers;
  readonly #random: () => number;
  readonly #createWebSocket: CreateChannelWebSocket;
  /**
   * The batches without an `ack`, by the id of the `feed_entries` message, in
   * the order of the send
   */
  readonly #sentBatches = new Map<string, Batch>();
  /** The relay limits the batches of each runtime, also across reconnects */
  readonly #uploadRate = new RateLimiter(
    LOG_ENTRIES_CAPABILITY.minimumUploadIntervalMilliseconds,
    CHANNEL_CLIENT_LIMITS.uploadBurstBatches,
  );
  readonly #listeners = new Set<ChannelStateListener>();
  #announcement: AnnounceContent;
  #state: ChannelState = INITIAL_CHANNEL_STATE;
  #connection: Connection | null = null;
  #failedAttemptCount = 0;
  #cancelReconnect: (() => void) | null = null;
  #cancelUploadTimer: (() => void) | null = null;
  /** The requests without an answer, in the order of the calls */
  readonly #keyRequests = new Set<OwnEntryKeysRequest>();
  readonly #keyRequestRate = new RateLimiter(
    RELAY_LIMITS.feedEntryKeyRequestIntervalMilliseconds,
    CHANNEL_CLIENT_LIMITS.feedEntryKeyRequestBurstSize,
  );
  #cancelKeyRequestTimer: (() => void) | null = null;

  constructor(options: ChannelClientOptions<Batch>) {
    this.#options = options;
    this.#timers = options.timers ?? DEFAULT_TIMERS;
    this.#random = options.random ?? Math.random;
    this.#createWebSocket = options.createWebSocket ?? createBrowserWebSocket;
    this.#announcement = options.announcement;
  }

  getState() {
    return this.#state;
  }

  /** Returns the function that ends the subscription */
  subscribe(listener: ChannelStateListener) {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  connect() {
    if (
      this.#state.status !== ChannelStatus.Idle &&
      this.#state.status !== ChannelStatus.Ended
    )
      return;

    this.#failedAttemptCount = 0;
    this.#setState({ closeReason: null });
    this.#startAttempt();
  }

  /**
   * Closes the connection. The batches without an `ack` do not go back to
   * the runtime: they do not go up after a later `connect()` (decision 27 of
   * the concept). After a lost connection, they go back for the reconnect.
   */
  disconnect() {
    this.#cancelReconnect?.();
    this.#cancelReconnect = null;
    this.#sentBatches.clear();
    if (this.#connection !== null) this.#closeConnection(this.#connection);
    this.#setState({ status: ChannelStatus.Idle, closeReason: null });
    this.#rejectUnavailableKeyRequests();
  }

  /**
   * After a change of the local access layer: sends the announcement to the
   * relay when its content changed
   */
  updateAnnouncement(announcement: AnnounceContent) {
    const isChanged = !isSameAnnouncement(announcement, this.#announcement);
    this.#announcement = announcement;

    const connection = this.#connection;
    if (isChanged && connection?.isWelcomed) this.#sendAnnouncement(connection);
  }

  /**
   * Sends the next batches of `uploads` while the relay accepted an
   * announcement that contains their connector and capability, as the rate
   * of the relay permits, and schedules the next batch. The runtime calls it
   * after new entries. Only `CHANNEL_CLIENT_LIMITS.maximumSentBatches`
   * batches wait for their `ack` at a time.
   */
  sendWaitingBatches() {
    this.#cancelUploadTimer?.();
    this.#cancelUploadTimer = null;

    const connection = this.#connection;
    const announcement = connection?.acknowledgedAnnouncement;
    if (!connection || !announcement) return;

    while (this.#sentBatches.size < CHANNEL_CLIENT_LIMITS.maximumSentBatches) {
      const now = this.#timers.now();
      const sendAt = this.#uploadRate.getNextAllowedAt();
      if (sendAt > now) {
        this.#cancelUploadTimer = this.#timers.schedule(() => {
          this.#cancelUploadTimer = null;
          this.sendWaitingBatches();
        }, sendAt - now);
        return;
      }

      const batch = this.#options.uploads.takeBatch();
      if (batch === null) return;
      // For example while the runtime cannot read the folder
      if (!isCapabilitySourceAnnounced(announcement, batch.content)) {
        this.#options.uploads.returnBatches([batch]);
        return;
      }

      this.#uploadRate.record(now);
      const message = createUpMessage(UpMessageType.FeedEntries, batch.content);
      this.#sentBatches.set(message.id, batch);
      this.#send(connection, message);
    }
  }

  /**
   * One page of the keys of the own entries of `log_entries` that the relay
   * has (`feed_entry_keys_request`). The request waits for a connection with
   * a `welcome`, obeys the rate of the relay, and goes again after a lost
   * connection or a temporary refusal. It rejects while the client does not
   * connect (`Idle` or `Ended`) or the Remote Control Program is off, when
   * the relay refuses it, and after
   * `RUNTIME_LIMITS.ownEntryKeysTimeoutMilliseconds`.
   */
  requestOwnEntryKeys({ start, end, pageCursor }: OwnEntryKeysQuery) {
    return new Promise<OwnEntryKeysPage>((resolve, reject) => {
      const unavailableReason = this.#getKeyRequestUnavailableReason();
      if (unavailableReason !== null) {
        reject(new Error(unavailableReason));
        return;
      }

      const request: OwnEntryKeysRequest = {
        content: {
          capability_id: CapabilityId.LogEntries,
          start: start.toISOString(),
          end: end.toISOString(),
          ...(pageCursor !== null && { page_cursor: pageCursor }),
        },
        resolve,
        reject,
        cancelTimeout: this.#timers.schedule(() => {
          this.#failKeyRequest(
            request,
            "The relay did not answer the request for the keys in time",
          );
          this.#sendWaitingKeyRequests();
        }, RUNTIME_LIMITS.ownEntryKeysTimeoutMilliseconds),
        messageId: null,
      };
      this.#keyRequests.add(request);
      this.#sendWaitingKeyRequests();
    });
  }

  #setState(changes: Partial<ChannelState>) {
    this.#state = { ...this.#state, ...changes };
    for (const listener of this.#listeners) listener(this.#state);
  }

  #startAttempt() {
    const connection: Connection = {
      socket: null,
      isWelcomed: false,
      isStable: false,
      tokenRequestedAt: this.#timers.now(),
      outstandingHeartbeatId: null,
      renewal: null,
      pendingAnnouncement: null,
      acknowledgedAnnouncement: null,
      announcementRate: new RateLimiter(
        RELAY_LIMITS.announceIntervalMilliseconds,
        CHANNEL_CLIENT_LIMITS.announceBurstSize,
      ),
      cancelTimers: new Map(),
      tokenRequests: new Set(),
    };
    this.#connection = connection;
    this.#setState({ status: ChannelStatus.Connecting });

    void this.#openConnection(connection);
  }

  async #openConnection(connection: Connection) {
    let grant: ConnectionTokenGrant;
    try {
      grant = await this.#requestToken(connection);
    } catch (error) {
      this.#endConnection(
        connection,
        error instanceof ConnectionTokenRefusedError ? error.reason : null,
      );
      return;
    }
    if (this.#connection !== connection) return;

    const { token, relayUrl } = grant;
    if (relayUrl === null) {
      this.#endConnection(connection, ChannelEndReason.NoRelay);
      return;
    }

    try {
      connection.socket = this.#createWebSocket(relayUrl, {
        onOpen: () => {
          if (this.#connection !== connection) return;

          this.#send(
            connection,
            createUpMessage(UpMessageType.Hello, {
              token,
              runtime_id: this.#options.runtimeId,
              runtime_kind: RuntimeKind.browser,
              runtime_version: this.#options.runtimeVersion,
            }),
          );
        },
        onMessage: (data) => {
          if (this.#connection === connection)
            this.#handleMessage(connection, data);
        },
        onClose: (code) => {
          this.#endConnection(connection, getRelayCloseReasonOfCode(code));
        },
      });
    } catch {
      this.#endConnection(connection, null);
      return;
    }

    this.#scheduleConnectionTimer(
      connection,
      ConnectionTimer.Handshake,
      RELAY_LIMITS.handshakeTimeoutMilliseconds,
      () => this.#endConnection(connection, null),
    );
  }

  /** Bounds the time of the token source, also when it ignores the signal */
  async #requestToken(connection: Connection) {
    const controller = new AbortController();
    connection.tokenRequests.add(controller);
    const cancelTimeout = this.#timers.schedule(
      () => controller.abort(new Error("The token request timed out")),
      RUNTIME_LIMITS.tokenRequestTimeoutMilliseconds,
    );

    try {
      return await Promise.race([
        this.#options.getConnectionToken(controller.signal),
        new Promise<never>((_resolve, reject) => {
          controller.signal.addEventListener(
            "abort",
            () => reject(controller.signal.reason as Error),
            { once: true },
          );
        }),
      ]);
    } finally {
      cancelTimeout();
      connection.tokenRequests.delete(controller);
    }
  }

  #send(connection: Connection, message: UpMessage) {
    connection.socket?.send(JSON.stringify(message));
  }

  #scheduleConnectionTimer(
    connection: Connection,
    timer: ConnectionTimer,
    delayMilliseconds: number,
    callback: () => void,
  ) {
    connection.cancelTimers.get(timer)?.();
    connection.cancelTimers.set(
      timer,
      this.#timers.schedule(() => {
        connection.cancelTimers.delete(timer);
        if (this.#connection === connection) callback();
      }, delayMilliseconds),
    );
  }

  #cancelConnectionTimer(connection: Connection, timer: ConnectionTimer) {
    connection.cancelTimers.get(timer)?.();
    connection.cancelTimers.delete(timer);
  }

  /** Ends the connection without a change of the status */
  #closeConnection(connection: Connection) {
    this.#connection = null;

    for (const cancelTimer of connection.cancelTimers.values()) cancelTimer();
    connection.cancelTimers.clear();
    for (const controller of connection.tokenRequests)
      controller.abort(new Error("The connection ended"));
    connection.socket?.close();

    this.#cancelUploadTimer?.();
    this.#cancelUploadTimer = null;
    // The relay removes the duplicates with the key of each entry, thus a
    // resend is safe
    if (this.#sentBatches.size > 0) {
      this.#options.uploads.returnBatches([...this.#sentBatches.values()]);
      this.#sentBatches.clear();
    }

    this.#cancelKeyRequestTimer?.();
    this.#cancelKeyRequestTimer = null;
    // The answer does not come on a different connection
    for (const request of this.#keyRequests) request.messageId = null;
  }

  /** @param reason Null for a close without a reason of the relay */
  #endConnection(connection: Connection, reason: ChannelCloseReason | null) {
    if (this.#connection !== connection) return;

    this.#closeConnection(connection);

    if (shouldReconnect(reason)) {
      this.#failedAttemptCount += 1;
      this.#cancelReconnect = this.#timers.schedule(
        () => {
          this.#cancelReconnect = null;
          this.#startAttempt();
        },
        getReconnectDelayMilliseconds(this.#failedAttemptCount, this.#random),
      );
      this.#setState({
        status: ChannelStatus.WaitingForReconnect,
        closeReason: reason ?? this.#state.closeReason,
      });
    } else {
      this.#setState({ status: ChannelStatus.Ended, closeReason: reason });
    }

    this.#rejectUnavailableKeyRequests();
  }

  #handleMessage(connection: Connection, data: unknown) {
    if (typeof data !== "string") return;

    // The relay sends a newer message type only to a runtime of a newer
    // protocol version (see `protocol.ts`). Thus a message that is not valid
    // is a defect, and the client ignores it.
    const result = parseDownMessage(data);
    if (!result.success) return;

    const { message } = result;
    switch (message.type) {
      case DownMessageType.Welcome:
        this.#handleWelcome(connection);
        break;

      case DownMessageType.Refusal:
      // The reason of the message has priority over the close code, which a
      // proxy can change
      case DownMessageType.Close:
        this.#endConnection(connection, message.content.reason);
        break;

      case DownMessageType.Acknowledgement:
        this.#handleAcknowledgement(connection, message);
        break;

      case DownMessageType.FeedEntryKeys:
        this.#handleOwnEntryKeys(message.content);
        break;

      // The browser runtime applies no actions: its announcement has no
      // action rule, thus the relay sends it no request. It refuses a
      // request at once, thus the requester does not wait for the end of
      // the time to live.
      case DownMessageType.ActionRequest:
        this.#send(
          connection,
          createUpMessage(UpMessageType.ActionResult, {
            request_id: message.content.request_id,
            result: ActionResult.Refused,
            reason: ActionResultReason.ActionsOff,
          }),
        );
        break;

      // The browser runtime has no gRPC connector, thus no live lane
      case DownMessageType.LiveLane:
        break;

      default:
        throw new Error(
          `Unknown message type: ${JSON.stringify(message satisfies never)}`,
        );
    }
  }

  #handleWelcome(connection: Connection) {
    if (connection.isWelcomed) return;

    connection.isWelcomed = true;
    this.#cancelConnectionTimer(connection, ConnectionTimer.Handshake);
    this.#scheduleHeartbeat(connection);
    this.#scheduleTokenTimers(connection);
    this.#sendAnnouncement(connection);
    this.#sendWaitingKeyRequests();

    this.#setState({
      status: ChannelStatus.Connected,
      closeReason: null,
    });
  }

  #scheduleHeartbeat(connection: Connection) {
    this.#scheduleConnectionTimer(
      connection,
      ConnectionTimer.Heartbeat,
      RELAY_LIMITS.heartbeatIntervalMilliseconds,
      () => {
        // The relay did not answer the previous heartbeat within one
        // interval. The connection is dead, for example after a lost network
        // connection without a close.
        if (connection.outstandingHeartbeatId !== null) {
          this.#endConnection(connection, null);
          return;
        }

        const heartbeat = createUpMessage(UpMessageType.Heartbeat, {});
        connection.outstandingHeartbeatId = heartbeat.id;
        this.#send(connection, heartbeat);
        this.#scheduleHeartbeat(connection);
      },
    );
  }

  /**
   * The renewal comes `tokenRenewalIntervalMilliseconds` after the request
   * of the last accepted token. Without an accepted renewal, the client
   * closes the connection when the relay also does: at the end of the grace
   * time after the expiry of the token.
   */
  #scheduleTokenTimers(connection: Connection) {
    const tokenAge = this.#timers.now() - connection.tokenRequestedAt;

    this.#scheduleConnectionTimer(
      connection,
      ConnectionTimer.TokenRenewal,
      Math.max(0, RELAY_LIMITS.tokenRenewalIntervalMilliseconds - tokenAge),
      () => void this.#renewToken(connection),
    );
    this.#scheduleConnectionTimer(
      connection,
      ConnectionTimer.TokenExpiry,
      Math.max(
        0,
        RELAY_LIMITS.connectionTokenLifetimeMilliseconds +
          RELAY_LIMITS.tokenRenewalGraceMilliseconds -
          tokenAge,
      ),
      () => this.#endConnection(connection, RelayCloseReason.TokenNotValid),
    );
  }

  #scheduleTokenRenewalRetry(connection: Connection) {
    this.#scheduleConnectionTimer(
      connection,
      ConnectionTimer.TokenRenewal,
      RUNTIME_LIMITS.retryDelayMilliseconds,
      () => void this.#renewToken(connection),
    );
  }

  async #renewToken(connection: Connection) {
    const requestedAt = this.#timers.now();
    let token: string;
    try {
      ({ token } = await this.#requestToken(connection));
    } catch (error) {
      if (this.#connection !== connection) return;

      if (error instanceof ConnectionTokenRefusedError)
        this.#endConnection(connection, error.reason);
      else this.#scheduleTokenRenewalRetry(connection);
      return;
    }
    if (this.#connection !== connection) return;

    const message = createUpMessage(UpMessageType.TokenRenewal, { token });
    connection.renewal = { messageId: message.id, requestedAt };
    this.#send(connection, message);
  }

  /**
   * Sends the newest announcement. While an `announce` waits for its `ack`
   * or for the rate of the relay, the `ack` or the timer sends the newest
   * announcement. Thus many quick changes send few messages, and the relay
   * does not refuse them.
   */
  #sendAnnouncement(connection: Connection) {
    if (connection.pendingAnnouncement !== null) return;

    const now = this.#timers.now();
    const sendAt = connection.announcementRate.getNextAllowedAt();
    if (sendAt > now) {
      this.#scheduleConnectionTimer(
        connection,
        ConnectionTimer.Announcement,
        sendAt - now,
        () => this.#sendAnnouncement(connection),
      );
      return;
    }

    this.#cancelConnectionTimer(connection, ConnectionTimer.Announcement);
    connection.announcementRate.record(now);
    const message = createUpMessage(UpMessageType.Announce, this.#announcement);
    connection.pendingAnnouncement = {
      messageId: message.id,
      content: message.content,
    };
    this.#send(connection, message);
  }

  #handleAcknowledgement(
    connection: Connection,
    message: DownMessageOfType<DownMessageType.Acknowledgement>,
  ) {
    const { content } = message;
    const isAccepted = content.result === AcknowledgementResult.Accepted;

    // Each `ack` of the relay answers a different message. Thus the order of
    // the checks does not matter.
    if (content.message_id === connection.outstandingHeartbeatId) {
      connection.outstandingHeartbeatId = null;
      if (!connection.isStable) {
        connection.isStable = true;
        this.#failedAttemptCount = 0;
      }
      return;
    }

    if (content.message_id === connection.renewal?.messageId) {
      const { requestedAt } = connection.renewal;
      connection.renewal = null;

      if (isAccepted) {
        connection.tokenRequestedAt = requestedAt;
        this.#scheduleTokenTimers(connection);
      } else {
        this.#scheduleTokenRenewalRetry(connection);
      }
      return;
    }

    const { pendingAnnouncement } = connection;
    if (content.message_id === pendingAnnouncement?.messageId) {
      connection.pendingAnnouncement = null;

      if (isAccepted) {
        connection.acknowledgedAnnouncement = pendingAnnouncement.content;
        if (
          !isSameAnnouncement(pendingAnnouncement.content, this.#announcement)
        )
          this.#sendAnnouncement(connection);
        this.sendWaitingBatches();
      } else if (
        content.error_code !== AcknowledgementErrorCode.MessageNotValid
      ) {
        this.#scheduleConnectionTimer(
          connection,
          ConnectionTimer.Announcement,
          RUNTIME_LIMITS.retryDelayMilliseconds,
          () => this.#sendAnnouncement(connection),
        );
      }
      return;
    }

    const keyRequest = this.#findKeyRequest(content.message_id);
    if (keyRequest !== undefined) {
      // The relay answers an accepted request with `feed_entry_keys`
      if (content.result === AcknowledgementResult.Refused)
        this.#handleRefusedKeyRequest(keyRequest, content.error_code);
      return;
    }

    const batch = this.#sentBatches.get(content.message_id);
    if (batch === undefined) return;

    this.#sentBatches.delete(content.message_id);
    if (content.result === AcknowledgementResult.Refused)
      this.#handleRefusedBatch(connection, batch, content.error_code);
    this.sendWaitingBatches();
  }

  /** Follows the "send again" notes of `AcknowledgementErrorCode` */
  #handleRefusedBatch(
    connection: Connection,
    batch: Batch,
    errorCode: AcknowledgementErrorCode,
  ) {
    switch (errorCode) {
      // The protocol says: do not send again
      case AcknowledgementErrorCode.MessageNotValid:
      case AcknowledgementErrorCode.EntriesNotValid:
        break;

      // The uploads wait for the `ack` of a new `announce`
      case AcknowledgementErrorCode.CapabilityNotAnnounced:
        this.#options.uploads.returnBatches([batch]);
        connection.acknowledgedAnnouncement = null;
        this.#sendAnnouncement(connection);
        break;

      case AcknowledgementErrorCode.RateLimitExceeded:
        this.#options.uploads.returnBatches([batch]);
        this.#uploadRate.pause(
          this.#timers.now(),
          LOG_ENTRIES_CAPABILITY.minimumUploadIntervalMilliseconds,
        );
        break;

      case AcknowledgementErrorCode.TokenNotValid:
      case AcknowledgementErrorCode.InternalError:
        this.#options.uploads.returnBatches([batch]);
        this.#uploadRate.pause(
          this.#timers.now(),
          RUNTIME_LIMITS.retryDelayMilliseconds,
        );
        break;

      default:
        throw new Error(`Unknown error code: ${errorCode satisfies never}`);
    }
  }

  /** Null while the client can get an answer of the relay */
  #getKeyRequestUnavailableReason() {
    const { status } = this.#state;
    if (status === ChannelStatus.Idle || status === ChannelStatus.Ended)
      return "The channel client does not connect to the relay";
    // The relay refuses each connection while the program is off
    if (isProgramTurnedOff(this.#state))
      return "The Remote Control Program is turned off";
    return null;
  }

  /** After a change of the status or of the close reason */
  #rejectUnavailableKeyRequests() {
    const reason = this.#getKeyRequestUnavailableReason();
    if (reason === null) return;

    for (const request of [...this.#keyRequests])
      this.#failKeyRequest(request, reason);
  }

  #failKeyRequest(request: OwnEntryKeysRequest, reason: string) {
    if (!this.#keyRequests.delete(request)) return;

    request.cancelTimeout();
    request.reject(new Error(reason));
  }

  #findKeyRequest(messageId: string) {
    return [...this.#keyRequests].find(
      (request) => request.messageId === messageId,
    );
  }

  #handleOwnEntryKeys(
    content: DownMessageOfType<DownMessageType.FeedEntryKeys>["content"],
  ) {
    const request = this.#findKeyRequest(content.message_id);
    if (request === undefined) return;

    this.#keyRequests.delete(request);
    request.cancelTimeout();
    request.resolve({
      keys: content.keys,
      nextPageCursor: content.next_page_cursor,
    });
    this.#sendWaitingKeyRequests();
  }

  /** Follows the "send again" notes of `AcknowledgementErrorCode` */
  #handleRefusedKeyRequest(
    request: OwnEntryKeysRequest,
    errorCode: AcknowledgementErrorCode,
  ) {
    switch (errorCode) {
      case AcknowledgementErrorCode.MessageNotValid:
      case AcknowledgementErrorCode.CapabilityNotAnnounced:
      case AcknowledgementErrorCode.EntriesNotValid:
        this.#failKeyRequest(
          request,
          `The relay refused the request for the keys: ${errorCode}`,
        );
        this.#sendWaitingKeyRequests();
        break;

      case AcknowledgementErrorCode.RateLimitExceeded:
        request.messageId = null;
        this.#keyRequestRate.pause(
          this.#timers.now(),
          RELAY_LIMITS.feedEntryKeyRequestIntervalMilliseconds,
        );
        this.#sendWaitingKeyRequests();
        break;

      case AcknowledgementErrorCode.TokenNotValid:
      case AcknowledgementErrorCode.InternalError:
        request.messageId = null;
        this.#keyRequestRate.pause(
          this.#timers.now(),
          RUNTIME_LIMITS.retryDelayMilliseconds,
        );
        this.#sendWaitingKeyRequests();
        break;

      default:
        throw new Error(`Unknown error code: ${errorCode satisfies never}`);
    }
  }

  /**
   * Sends the next waiting request on a connection with a `welcome`, as the
   * rate permits, or schedules it. Only one request at a time: the data lane
   * of the relay keeps only a few messages, and the relay refuses a message
   * when the lane is full.
   */
  #sendWaitingKeyRequests() {
    this.#cancelKeyRequestTimer?.();
    this.#cancelKeyRequestTimer = null;

    const connection = this.#connection;
    if (!connection?.isWelcomed) return;

    const requests = [...this.#keyRequests];
    if (requests.some((request) => request.messageId !== null)) return;

    const [request] = requests;
    if (request === undefined) return;

    const now = this.#timers.now();
    const requestAt = this.#keyRequestRate.getNextAllowedAt();
    if (requestAt > now) {
      this.#cancelKeyRequestTimer = this.#timers.schedule(() => {
        this.#cancelKeyRequestTimer = null;
        this.#sendWaitingKeyRequests();
      }, requestAt - now);
      return;
    }

    this.#keyRequestRate.record(now);
    const message = createUpMessage(
      UpMessageType.FeedEntryKeysRequest,
      request.content,
    );
    request.messageId = message.id;
    this.#send(connection, message);
  }
}
