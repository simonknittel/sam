import { SpanStatusCode, trace } from "@opentelemetry/api";
import {
  appendFeedEntries,
  authenticateRuntimeConnection,
  checkRuntimeHello,
  claimRuntimePresence,
  ConflictError,
  endRuntimeLease,
  findOwnFeedEntryKeys,
  ForbiddenError,
  publishGrpcFrames,
  publishLiveGrpcFrames,
  recordFeedEntryUploadCounts,
  RemoteControlProgramErrorMessage,
  renewRuntimeLease,
  storeRuntimeAnnouncement,
  withSpan,
  type AppendFeedEntriesOutput,
  type ApplicationContext,
  type Logger,
  type OwnFeedEntryKeys,
  type OwnRuntime,
  type PublishGrpcFramesInput,
  type PublishGrpcFramesOutput,
  type PublishLiveGrpcFramesOutput,
  type RelayLiveFrame,
  type RuntimeConnection,
} from "@sam-monorepo/application";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  ACTION_RESULT_WAIT_MILLISECONDS,
  ACTIONS_PROTOCOL_VERSION,
  BinaryUpMessageType,
  ConnectorId,
  createDownMessage,
  DownMessageType,
  getRefusalReasonOfProtocolVersion,
  GRPC_CONNECTOR,
  GRPC_FRAME_BLOCK_PROTOCOL_VERSION,
  isActionRuleOn,
  isCapabilitySourceAnnounced,
  isConnectorAnnounced,
  isUpMessageTypeOfProtocolVersion,
  LIVE_LANE_PROTOCOL_VERSION,
  parseBinaryUpMessage,
  parseUpMessage,
  RateLimiter,
  RELAY_CLOSE_CODES,
  RELAY_LIMITS,
  RelayCloseReason,
  RuntimeKind,
  UpMessageType,
  type ActionCapabilityId,
  type ActionRequestContent,
  type AnnounceContent,
  type BinaryUpMessageOfType,
  type DownMessage,
  type UpMessageOfType,
} from "@sam-monorepo/domain";
import { WebSocket, type RawData } from "ws";
import type { ActionRequestBroker } from "./actionRequests.js";
import type { FeedEntryDelivery, StateDelivery } from "./delivery/index.js";
import type { LiveLanes } from "./liveLanes.js";
import { MessageLane } from "./messageLane.js";
import {
  DroppedLiveMessageReason,
  FeedEntryResult,
  GrpcFrameResult,
  StateValueResult,
  toMappingVersionAttribute,
  UnexplainedCloseReason,
  UploadResult,
  type RelayMetrics,
} from "./metrics.js";
import type { ProgramSwitch } from "./programSwitch.js";
import {
  createRateLimiter,
  type OwnerRateLimits,
  type Rate,
} from "./rateLimits.js";
import {
  MILLISECONDS_PER_SECOND,
  ONE_HOUR_MILLISECONDS,
  ONE_MINUTE_MILLISECONDS,
} from "./time.js";
import { STATE_UPLOAD_SPAN_NAME } from "./traceSampler.js";
import { UploadCounts } from "./uploadCounts.js";

/** A message that gets an `ack`: a text message or a binary block */
interface AcknowledgedMessage {
  readonly id: string;
  readonly type: UpMessageType;
}

/** A message of the history lane, with the frames of a block as bytes */
type GrpcFrameUploadMessage = AcknowledgedMessage &
  PublishGrpcFramesInput["message"];

/** The live lane of a connection while it is on */
interface LiveLane {
  readonly intervalMilliseconds: number;
  readonly rate: RateLimiter;
}

/** The times of the relay service. The tests make them shorter. */
export interface RelayTiming {
  /** The time from the start of the socket to the `welcome` */
  readonly handshakeTimeoutMilliseconds: number;
  /** The time after the expiry of the last valid token of a connection */
  readonly tokenRenewalGraceMilliseconds: number;
  /** The maximum time between two `heartbeat`s */
  readonly presenceLeaseMilliseconds: number;
  /** The relay service writes the upload counts of a connection at the latest after this time */
  readonly uploadCountPeriodMilliseconds: number;
  /** The interval of the check of the times of the open connections */
  readonly connectionCheckIntervalMilliseconds: number;
  /** The interval of the merge of the stored blocks of frames */
  readonly frameBlockMergeIntervalMilliseconds: number;
  /** The maximum time between an `action_request` and its result */
  readonly actionResultWaitMilliseconds: number;
}

export const DEFAULT_RELAY_TIMING: RelayTiming = {
  handshakeTimeoutMilliseconds: RELAY_LIMITS.handshakeTimeoutMilliseconds,
  tokenRenewalGraceMilliseconds: RELAY_LIMITS.tokenRenewalGraceMilliseconds,
  presenceLeaseMilliseconds: RELAY_LIMITS.presenceLeaseMilliseconds,
  uploadCountPeriodMilliseconds: ONE_HOUR_MILLISECONDS,
  // A close for a time limit comes a maximum of 5 seconds late
  connectionCheckIntervalMilliseconds: 5_000,
  frameBlockMergeIntervalMilliseconds: ONE_MINUTE_MILLISECONDS,
  actionResultWaitMilliseconds: ACTION_RESULT_WAIT_MILLISECONDS,
};

/** The services of the relay server that each connection uses */
export interface ConnectionHub {
  readonly context: ApplicationContext;
  readonly metrics: RelayMetrics;
  readonly feedEntryDelivery: FeedEntryDelivery;
  readonly stateDelivery: StateDelivery;
  readonly programSwitch: ProgramSwitch;
  readonly timing: RelayTiming;
  /** The limits of the owners and the runtimes, for all connections */
  readonly rateLimits: OwnerRateLimits;
  /** The waiting action requests of the app */
  readonly actionRequests: ActionRequestBroker;
  /**
   * The log of the events that clients without a valid token can cause: the
   * refusals, and the sockets without an authenticated runtime
   */
  readonly throttledLog: Logger;
  /** The log of the errors of the live lane, which can repeat with each message */
  readonly liveLaneLog: Logger;
  /** Turns the live lanes of the owners on and off */
  readonly liveLanes: Pick<LiveLanes, "recalculate">;
  /** True after the request of the app to close the connections of the user */
  readonly isUserDisconnected: (userId: string) => boolean;
  /**
   * Registers the open connection of a runtime. Gives the previous open
   * connection of the same runtime of the same owner.
   */
  readonly registerOpenConnection: (
    connection: RelayConnection,
  ) => RelayConnection | undefined;
  /** Removes the connection from the broadcasts and from the internal requests */
  readonly removeConnection: (connection: RelayConnection) => void;
}

enum ConnectionPhase {
  /** The socket is open. The relay service waits for the `hello`. */
  AwaitingHello = "awaiting_hello",
  /** The relay service checks the `hello` */
  Handshake = "handshake",
  /** The relay service sent the `welcome` */
  Open = "open",
  Closed = "closed",
}

/** The standard close code of the WebSocket protocol for an unexpected condition of the server */
const INTERNAL_ERROR_CLOSE_CODE = 1011;

/** The code of the error of `ws` for a message above `maxPayload` */
const MESSAGE_TOO_LARGE_ERROR_CODE = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";

/**
 * The rates of the control messages of one connection. Each rate is far
 * above a correct runtime, and bounds the work for the database:
 *
 * - `heartbeat`: one each `RELAY_LIMITS.heartbeatIntervalMilliseconds`
 *   (15 seconds).
 * - `token_renewal`: one each `RELAY_LIMITS.tokenRenewalIntervalMilliseconds`,
 *   and one each 10 seconds after a refused renewal.
 * - `announce`: one after each change of the settings of the owner.
 */
const CONTROL_MESSAGE_RATES = {
  heartbeat: { intervalMilliseconds: 5_000, burstSize: 3 },
  tokenRenewal: { intervalMilliseconds: 10_000, burstSize: 3 },
  announce: { intervalMilliseconds: 1_000, burstSize: 5 },
} as const satisfies Record<string, Rate>;

/**
 * The binary messages of one connection before the relay service reads them,
 * also while the live lane is off. A correct runtime sends a maximum of 4 live
 * messages and one block each second.
 */
const BINARY_MESSAGE_RATE: Rate = { intervalMilliseconds: 100, burstSize: 20 };

/**
 * A `heartbeat` renews the lease in the database only when the last renewal
 * is older. A correct runtime sends one `heartbeat` each 15 seconds, thus
 * each of its heartbeats renews the lease, and the lease
 * (`RELAY_LIMITS.presenceLeaseMilliseconds`) stays far longer.
 */
const MINIMUM_LEASE_RENEWAL_INTERVAL_MILLISECONDS = 10_000;

const RUNTIME_ID_SPAN_ATTRIBUTE = "remote_control_program.runtime_id";

/**
 * A correct runtime has at most one `heartbeat`, one `token_renewal`, one
 * `feed_entry_keys_request` and some `announce`s waiting, and the rate limit
 * lets through a burst of `RELAY_LIMITS.uploadBurstBatches` batches. The
 * limit bounds the memory of one connection: 8 batches of the maximum size
 * are 4 MB.
 */
const MAXIMUM_WAITING_MESSAGES_PER_LANE = 8;

/**
 * The live messages that wait for the message before them. Above it, the relay
 * service is too slow for the rate, and the newest values are more important
 * than each message: the history lane brings all frames again.
 */
const MAXIMUM_WAITING_LIVE_MESSAGES = 4;

/** The value of the attribute `message_type` for a message that the relay service cannot read */
const MESSAGE_TYPE_NOT_VALID = "not_valid";

/**
 * Null for an error that is not a decision about the connection: a
 * temporary error of the relay service, for example of the database
 */
const getCloseReasonOfError = (error: unknown): RelayCloseReason | null => {
  if (error instanceof ForbiddenError)
    switch (error.message) {
      case RemoteControlProgramErrorMessage.ConnectionTokenNotValid:
        return RelayCloseReason.TokenNotValid;
      case RemoteControlProgramErrorMessage.ProgramTurnedOff:
        return RelayCloseReason.ProgramTurnedOff;
      // Banned, deleted, no citizen, no clearance or no permission
      default:
        return RelayCloseReason.AccessDenied;
    }

  if (
    error instanceof ConflictError &&
    error.message === RemoteControlProgramErrorMessage.TooManyRuntimes
  )
    return RelayCloseReason.TooManyRuntimes;

  return null;
};

const isTokenNotValidError = (error: unknown) =>
  error instanceof ForbiddenError &&
  error.message === RemoteControlProgramErrorMessage.ConnectionTokenNotValid;

/**
 * The reason for a first message that is not a valid `hello`. A runtime of a
 * newer protocol version can send a `hello` that this relay service cannot
 * read: it gets `protocol_version_too_new`. All other runtimes did not send
 * a valid token.
 */
const getRefusalReasonOfInvalidHello = (protocolVersion: number | null) =>
  (protocolVersion === null
    ? null
    : getRefusalReasonOfProtocolVersion(protocolVersion)) ??
  RelayCloseReason.TokenNotValid;

const toBuffer = (data: RawData) => {
  if (Buffer.isBuffer(data)) return data;
  if (Array.isArray(data)) return Buffer.concat(data);
  return Buffer.from(data);
};

/**
 * One WebSocket connection of a runtime (see the protocol in `protocol.ts`
 * of the domain package and `docs/architecture/remote-control-program/README.md#relay`).
 *
 * The sequence of the messages of one connection: the relay service reads
 * each message at its arrival, and then runs it in one of three lanes. Each
 * lane runs its messages one after the other, in the sequence of their
 * arrival, and the lanes run in parallel.
 *
 * - The control lane: `heartbeat` and `token_renewal`. Thus a slow upload
 *   never delays the `ack` of a `heartbeat`, which the runtime needs within
 *   `RELAY_LIMITS.heartbeatIntervalMilliseconds`.
 * - The data lane: `announce`, `feed_entries`, `feed_entry_keys_request`
 *   and the history lane of the frames (`grpc_frames` or
 *   `grpc_frame_block`), and the hourly upload counts. Thus the relay service
 *   checks each upload against the announcement that the runtime sent before
 *   the upload, stores the uploads in the sequence in which the runtime sent
 *   them, and reads the keys after the batches before the request.
 * - The live lane: `grpc_live_frames`. Thus a slow transaction of the history
 *   lane does not delay the values of the viewers. These messages get no
 *   `ack`, and the relay service can drop them.
 *
 * An `action_result` needs no lane: the relay service finishes the waiting
 * action request at once (`ActionRequestBroker`).
 *
 * The rate limits apply at the arrival of a message: a message above its
 * rate gets its `ack` at once and does not go into a lane. The limits of the
 * uploads are in the hub (`OwnerRateLimits`), thus a new connection does not
 * reset them.
 */
export class RelayConnection {
  readonly #socket: WebSocket;
  readonly #hub: ConnectionHub;
  readonly #controlLane: MessageLane;
  readonly #dataLane: MessageLane;
  readonly #liveMessageLane: MessageLane;
  readonly #heartbeatRate = createRateLimiter(CONTROL_MESSAGE_RATES.heartbeat);
  readonly #tokenRenewalRate = createRateLimiter(
    CONTROL_MESSAGE_RATES.tokenRenewal,
  );
  readonly #announceRate = createRateLimiter(CONTROL_MESSAGE_RATES.announce);
  readonly #binaryMessageRate = createRateLimiter(BINARY_MESSAGE_RATE);
  readonly #feedEntryKeyRequestRate = createRateLimiter({
    intervalMilliseconds: RELAY_LIMITS.feedEntryKeyRequestIntervalMilliseconds,
    burstSize: RELAY_LIMITS.feedEntryKeyRequestBurstSize,
  });
  readonly #finished = Promise.withResolvers<void>();
  /** The end of the time for the `welcome` */
  readonly #handshakeTimer: ReturnType<typeof setTimeout>;
  #phase = ConnectionPhase.AwaitingHello;
  /** The running handshake. It does not reject. */
  #handshake: Promise<void> = Promise.resolve();
  /** The result of the last accepted token. Null before the authentication. */
  #runtime: RuntimeConnection | null = null;
  /** The `connectedAt` of `claimRuntimePresence()`: the lease of this connection */
  #connectedAt: Date | null = null;
  /** The protocol version of the `hello`. It applies to the full connection. */
  #protocolVersion: number | null = null;
  /** The last announcement that the relay service stored */
  #announcement: AnnounceContent | null = null;
  /** Null while the live lane is off */
  #liveLane: LiveLane | null = null;
  #newestLiveFrame: RelayLiveFrame | null = null;
  /** The attributes of the open connection in the metrics. Null before the `welcome`. */
  #metricAttributes: {
    readonly protocol_version: string;
    readonly runtime_kind: RuntimeKind;
  } | null = null;
  #uploadCounts: UploadCounts | null = null;
  #isUploadCountRecordWaiting = false;
  #lastHeartbeatAt = 0;
  /** The time of the last write of the lease */
  #leaseRenewedAt = 0;
  /** The times of the errors of the runtime in the last minute */
  #errorTimes: number[] = [];

  constructor(socket: WebSocket, hub: ConnectionHub) {
    this.#socket = socket;
    this.#hub = hub;
    this.#handshakeTimer = setTimeout(
      () => this.#handleHandshakeTimeout(),
      hub.timing.handshakeTimeoutMilliseconds,
    );

    const logLaneError = (error: unknown) => {
      hub.context.log.error("A task of a runtime connection failed", {
        ...this.#getLogIds(),
        error,
      });
    };
    this.#controlLane = new MessageLane(
      MAXIMUM_WAITING_MESSAGES_PER_LANE,
      logLaneError,
    );
    this.#dataLane = new MessageLane(
      MAXIMUM_WAITING_MESSAGES_PER_LANE,
      logLaneError,
    );

    this.#liveMessageLane = new MessageLane(
      MAXIMUM_WAITING_LIVE_MESSAGES,
      logLaneError,
    );

    socket.on("message", (data, isBinary) => {
      this.#handleData(toBuffer(data), isBinary);
    });
    socket.on("error", (error) => this.#handleSocketError(error));
    socket.on("close", (code) => this.#handleSocketClose(code));
  }

  /** Resolves after the relay service wrote the counts and ended the lease */
  get finished() {
    return this.#finished.promise;
  }

  get isOpen() {
    return this.#phase === ConnectionPhase.Open;
  }

  /** Null before the authentication of the `hello` */
  get userId() {
    return this.#runtime?.userId ?? null;
  }

  /** Null before the authentication of the `hello` */
  get ownerCitizenId() {
    return this.#runtime?.citizenId ?? null;
  }

  /** Null before the authentication of the `hello` */
  get runtimeId() {
    return this.#runtime?.runtimeId ?? null;
  }

  /** The start of the presence of the connection. Null before the claim of the presence. */
  get connectedAt() {
    return this.#connectedAt;
  }

  /**
   * True when the connection can get the action requests of the capability:
   * open, of protocol 6 or higher, and the last announcement has the action
   * rule of the capability on
   */
  canApplyActions(capabilityId: ActionCapabilityId) {
    return (
      this.isOpen &&
      this.#protocolVersion !== null &&
      this.#protocolVersion >= ACTIONS_PROTOCOL_VERSION &&
      this.#announcement !== null &&
      isActionRuleOn(this.#announcement, capabilityId)
    );
  }

  /** Never on a connection below protocol 6 (see `canApplyActions()`) */
  sendActionRequest(content: ActionRequestContent) {
    this.#send(createDownMessage(DownMessageType.ActionRequest, content));
  }

  /**
   * True when the runtime can get `live_lane`: an open connection of protocol
   * 8 or higher, whose last announcement has the gRPC connector with its
   * switch on. Without the realtime server, no viewer can get the values.
   */
  get canUseLiveLane() {
    return (
      this.isOpen &&
      this.#hub.context.realtime !== null &&
      this.#protocolVersion !== null &&
      this.#protocolVersion >= LIVE_LANE_PROTOCOL_VERSION &&
      this.#runtime?.runtimeKind === RuntimeKind.desktop_companion &&
      this.#announcement !== null &&
      isConnectorAnnounced(
        this.#announcement,
        ConnectorId.Grpc,
        GRPC_CONNECTOR.version,
      ) &&
      this.#announcement.local_access_layer.connector_rules.some(
        (rule) => rule.connector_id === ConnectorId.Grpc && rule.is_on,
      )
    );
  }

  /**
   * An interval only with `canUseLiveLane`. Sends `live_lane` only when the
   * interval changes. Null turns the live lane off.
   */
  setLiveLaneInterval(intervalMilliseconds: number | null) {
    if (intervalMilliseconds === (this.#liveLane?.intervalMilliseconds ?? null))
      return;

    if (intervalMilliseconds === null) this.#endLiveLane();
    else
      this.#liveLane = {
        intervalMilliseconds,
        rate: new RateLimiter(
          intervalMilliseconds,
          RELAY_LIMITS.uploadBurstBatches,
        ),
      };
    this.#send(
      createDownMessage(DownMessageType.LiveLane, {
        interval_milliseconds: intervalMilliseconds,
      }),
    );
  }

  #endLiveLane() {
    this.#liveLane = null;
    this.#newestLiveFrame = null;
  }

  /** Only the owner can read it. Null while the live lane is off, and before its first frame. */
  get newestLiveFrame() {
    return this.#newestLiveFrame;
  }

  /**
   * Sends `close` (or `refusal` in the handshake) with the reason, and closes
   * the socket with the code of the reason
   */
  close(reason: RelayCloseReason) {
    this.#closeWithReason(
      reason,
      this.#phase === ConnectionPhase.Handshake
        ? DownMessageType.Refusal
        : DownMessageType.Close,
    );
  }

  /**
   * Applies the time limits of an open connection. The relay server calls it
   * at an interval. The time limit of the handshake has its own timer.
   */
  check(now: number) {
    const { timing } = this.#hub;
    const runtime = this.#runtime;
    if (this.#phase !== ConnectionPhase.Open || runtime === null) return;

    if (
      now >
      runtime.tokenExpiresAt.getTime() + timing.tokenRenewalGraceMilliseconds
    )
      this.close(RelayCloseReason.TokenNotValid);
    else if (now - this.#lastHeartbeatAt > timing.presenceLeaseMilliseconds)
      this.close(RelayCloseReason.HeartbeatMissing);
    else if (
      this.#uploadCounts !== null &&
      now - this.#uploadCounts.periodStartedAt.getTime() >=
        timing.uploadCountPeriodMilliseconds
    )
      this.#scheduleUploadCountRecord();
  }

  #handleData(data: Buffer, isBinary: boolean) {
    switch (this.#phase) {
      case ConnectionPhase.AwaitingHello:
        this.#handleFirstMessage(isBinary ? null : data.toString("utf8"));
        break;

      // The runtime sends its next message after the `welcome`
      case ConnectionPhase.Handshake:
        this.#hub.metrics.messages.add(1, {
          message_type: MESSAGE_TYPE_NOT_VALID,
        });
        this.#recordError();
        break;

      case ConnectionPhase.Open:
        if (isBinary) this.#handleBinaryMessage(data);
        else this.#handleMessage(data.toString("utf8"));
        break;

      case ConnectionPhase.Closed:
        break;

      default:
        throw new Error(`Unknown phase: ${this.#phase satisfies never}`);
    }
  }

  /** The socket did not get its `welcome` in time */
  #handleHandshakeTimeout() {
    switch (this.#phase) {
      case ConnectionPhase.AwaitingHello:
        this.close(RelayCloseReason.TokenNotValid);
        break;

      // The use cases of the handshake did not answer in time, for example a database that does not answer
      case ConnectionPhase.Handshake:
        this.#hub.context.log.error(
          "The handshake of a runtime took too long",
          this.#getLogIds(),
        );
        this.#closeWithInternalError();
        break;

      case ConnectionPhase.Open:
      case ConnectionPhase.Closed:
        break;

      default:
        throw new Error(`Unknown phase: ${this.#phase satisfies never}`);
    }
  }

  #handleFirstMessage(text: string | null) {
    const result = text === null ? null : parseUpMessage(text);
    if (result?.success && result.message.type === UpMessageType.Hello) {
      const hello = result.message;
      this.#hub.metrics.messages.add(1, { message_type: hello.type });
      this.#phase = ConnectionPhase.Handshake;
      this.#handshake = withSpan(
        this.#hub.context,
        "handleRuntimeHello",
        async (span) => {
          span.setAttribute(
            RUNTIME_ID_SPAN_ATTRIBUTE,
            hello.content.runtime_id,
          );
          await this.#runHandshake(hello);
        },
      ).catch((error: unknown) => {
        // The handshake handles the errors of the use cases. This is a defect of the relay service.
        this.#hub.context.log.error("The handshake of a runtime failed", {
          ...this.#getLogIds(),
          error,
        });
        this.#closeWithInternalError();
      });
      return;
    }

    this.#hub.metrics.messages.add(1, { message_type: MESSAGE_TYPE_NOT_VALID });
    this.#closeWithReason(
      getRefusalReasonOfInvalidHello(
        result === null
          ? null
          : result.success
            ? result.message.protocol_version
            : result.protocolVersion,
      ),
      DownMessageType.Refusal,
    );
  }

  async #runHandshake(hello: UpMessageOfType<UpMessageType.Hello>) {
    const { context } = this.#hub;
    const versionRefusal = getRefusalReasonOfProtocolVersion(
      hello.protocol_version,
    );
    if (versionRefusal !== null) {
      this.close(versionRefusal);
      return;
    }

    let runtime: RuntimeConnection;
    try {
      runtime = await authenticateRuntimeConnection(context, {
        token: hello.content.token,
        runtime_id: hello.content.runtime_id,
        runtime_kind: hello.content.runtime_kind,
      });
    } catch (error) {
      this.#closeAfterHandshakeError(error, hello.content.runtime_id);
      return;
    }
    if (this.#isClosed()) return;
    // From now on, the internal request "disconnect user" finds the connection
    this.#runtime = runtime;
    // The use case can read the user before a ban, and the request "disconnect user" can come before this line
    if (this.#hub.isUserDisconnected(runtime.userId)) {
      this.close(RelayCloseReason.AccessDenied);
      return;
    }
    // The runtime connects again after its delay
    if (!this.#hub.rateLimits.tryTakeHello(runtime.citizenId, Date.now())) {
      this.close(RelayCloseReason.TooManyErrors);
      return;
    }

    try {
      await checkRuntimeHello(context, runtime.actor, {
        runtime_id: runtime.runtimeId,
      });
    } catch (error) {
      this.#closeAfterHandshakeError(error, runtime.runtimeId);
      return;
    }
    // Until the claim, the handshake changes nothing of an open connection of the same runtime
    if (this.#isClosed()) return;

    let presence: OwnRuntime;
    try {
      presence = await claimRuntimePresence(context, runtime.actor, {
        runtime_id: runtime.runtimeId,
        runtime_kind: hello.content.runtime_kind,
        runtime_version: hello.content.runtime_version,
        oauth_grant_id: runtime.oauthGrantId,
      });
    } catch (error) {
      this.#closeAfterHandshakeError(error, runtime.runtimeId);
      return;
    }
    // Also for a connection that closed in the meantime: the cleanup ends its lease
    this.#connectedAt = presence.connectedAt;
    if (this.#isClosed()) return;

    this.#open(hello, presence);
  }

  #open(hello: UpMessageOfType<UpMessageType.Hello>, presence: OwnRuntime) {
    const { context, metrics, programSwitch } = this.#hub;

    this.#phase = ConnectionPhase.Open;
    this.#protocolVersion = hello.protocol_version;
    clearTimeout(this.#handshakeTimer);
    const now = Date.now();
    this.#lastHeartbeatAt = now;
    this.#leaseRenewedAt = now;
    this.#uploadCounts = new UploadCounts(presence.connectedAt);
    this.#hub.registerOpenConnection(this)?.close(RelayCloseReason.Replaced);
    this.#send(createDownMessage(DownMessageType.Welcome, {}));
    this.#metricAttributes = {
      protocol_version: String(hello.protocol_version),
      runtime_kind: hello.content.runtime_kind,
    };
    metrics.openConnections.add(1, this.#metricAttributes);
    context.log.info("Opened a runtime connection", {
      ...this.#getLogIds(),
      runtimeKind: hello.content.runtime_kind,
      runtimeVersion: hello.content.runtime_version,
      protocolVersion: hello.protocol_version,
    });

    // A change in the handshake: `checkRuntimeHello()` read the older values
    if (programSwitch.isTurnedOff())
      this.close(RelayCloseReason.ProgramTurnedOff);
  }

  #closeAfterHandshakeError(error: unknown, runtimeId: string) {
    if (this.#isClosed()) return;

    const reason = getCloseReasonOfError(error);
    if (reason !== null) {
      this.close(reason);
      return;
    }

    this.#hub.context.log.error("The handshake of a runtime failed", {
      ...this.#getLogIds(),
      runtimeId,
      error,
    });
    trace.getActiveSpan()?.setStatus({ code: SpanStatusCode.ERROR });
    this.#closeWithInternalError();
  }

  /** The message has an id only when its envelope is valid */
  #refuseNotValidMessage(messageId: string | null) {
    this.#hub.metrics.messages.add(1, { message_type: MESSAGE_TYPE_NOT_VALID });
    if (messageId)
      this.#refuse(
        messageId,
        MESSAGE_TYPE_NOT_VALID,
        AcknowledgementErrorCode.MessageNotValid,
      );
    this.#recordError();
  }

  #handleBinaryMessage(data: Buffer) {
    if (
      this.#protocolVersion === null ||
      this.#protocolVersion < LIVE_LANE_PROTOCOL_VERSION ||
      !this.#binaryMessageRate.tryTake(Date.now())
    ) {
      this.#refuseNotValidMessage(null);
      return;
    }

    const result = parseBinaryUpMessage(data);
    if (!result.success) {
      this.#refuseNotValidMessage(result.messageId);
      return;
    }

    const { message } = result;
    this.#hub.metrics.messages.add(1, { message_type: message.type });
    switch (message.type) {
      case BinaryUpMessageType.GrpcFrameBlock:
        this.#uploadGrpcFrames({
          id: message.id,
          type: UpMessageType.GrpcFrameBlock,
          content: message.content,
          frames: message.frames,
        });
        break;

      case BinaryUpMessageType.GrpcLiveFrames:
        this.#hub.metrics.liveMessageSize.record(data.length);
        this.#handleLiveFrames(message);
        break;

      default:
        throw new Error(
          `Unknown message type: ${JSON.stringify(message satisfies never)}`,
        );
    }
  }

  #handleMessage(text: string) {
    const { metrics } = this.#hub;
    const result = parseUpMessage(text);
    if (!result.success) {
      this.#refuseNotValidMessage(result.messageId);
      return;
    }

    const { message } = result;
    metrics.messages.add(1, { message_type: message.type });
    const now = Date.now();
    if (
      this.#protocolVersion !== null &&
      !isUpMessageTypeOfProtocolVersion(message.type, this.#protocolVersion)
    ) {
      this.#refuseMessage(message, AcknowledgementErrorCode.MessageNotValid);
      this.#recordError();
      return;
    }

    switch (message.type) {
      case UpMessageType.Hello:
        this.#refuseMessage(message, AcknowledgementErrorCode.MessageNotValid);
        this.#recordError();
        break;

      case UpMessageType.Heartbeat:
        this.#lastHeartbeatAt = now;
        if (this.#isWithinRate(this.#heartbeatRate.tryTake(now), message))
          this.#enqueue(this.#controlLane, message, () =>
            this.#renewLease(message),
          );
        break;

      case UpMessageType.TokenRenewal:
        if (this.#isWithinRate(this.#tokenRenewalRate.tryTake(now), message))
          this.#enqueue(this.#controlLane, message, () =>
            this.#renewToken(message),
          );
        break;

      case UpMessageType.Announce:
        if (this.#isWithinRate(this.#announceRate.tryTake(now), message))
          this.#enqueue(this.#dataLane, message, () =>
            this.#storeAnnouncement(message),
          );
        break;

      case UpMessageType.FeedEntries:
        if (this.#isUploadPermitted(message, now))
          this.#enqueue(this.#dataLane, message, () =>
            withSpan(
              this.#hub.context,
              "handleRuntimeFeedEntries",
              async (span) => {
                span.setAttribute(
                  RUNTIME_ID_SPAN_ATTRIBUTE,
                  this.#requireRuntime().runtimeId,
                );
                await this.#appendFeedEntries(message);
              },
            ),
          );
        break;

      case UpMessageType.FeedEntryKeysRequest:
        if (
          this.#isWithinRate(
            this.#feedEntryKeyRequestRate.tryTake(now),
            message,
          )
        )
          this.#enqueue(this.#dataLane, message, () =>
            withSpan(
              this.#hub.context,
              "handleRuntimeFeedEntryKeysRequest",
              async (span) => {
                span.setAttribute(
                  RUNTIME_ID_SPAN_ATTRIBUTE,
                  this.#requireRuntime().runtimeId,
                );
                await this.#sendOwnFeedEntryKeys(message);
              },
            ),
          );
        break;

      case UpMessageType.GrpcFrames:
        this.#uploadGrpcFrames(message);
        break;

      // Only protocol 7: a later protocol sends the block in a binary message
      case UpMessageType.GrpcFrameBlock: {
        const { frames, ...content } = message.content;
        this.#uploadGrpcFrames({
          id: message.id,
          type: message.type,
          content,
          frames: Buffer.from(frames, "base64"),
        });
        break;
      }

      // Needs no lane: the relay service finishes the waiting request at once
      case UpMessageType.ActionResult: {
        const runtime = this.#requireRuntime();
        this.#hub.actionRequests.complete(
          runtime.citizenId,
          runtime.runtimeId,
          message.content,
        );
        this.#acknowledge(message);
        break;
      }

      default:
        throw new Error(
          `Unknown message type: ${JSON.stringify(message satisfies never)}`,
        );
    }
  }

  /**
   * A full control lane is a defect of the runtime. A full data lane comes
   * from a slow database: the runtime sends the batch again after a pause.
   */
  #enqueue(
    lane: MessageLane,
    message: AcknowledgedMessage,
    task: () => Promise<void>,
  ) {
    if (lane.enqueue(task)) return;

    this.#refuseMessage(message, AcknowledgementErrorCode.InternalError);
    if (lane === this.#controlLane) this.#recordError();
  }

  /**
   * Refuses a message above its rate with `rate_limit_exceeded`. The refusal
   * counts as an error: a correct runtime stays below each rate (for the
   * uploads, one batch below the burst of the relay service).
   */
  #isWithinRate(isAllowed: boolean, message: AcknowledgedMessage) {
    if (isAllowed) return true;

    this.#refuseMessage(message, AcknowledgementErrorCode.RateLimitExceeded);
    this.#recordError();
    return false;
  }

  /**
   * The rate of the capability of the runtime, then the hourly budget of the
   * entries of the owner. A batch above the budget is not an error: the
   * runtime sends it again after a pause, until the budget has space.
   */
  #isUploadPermitted(
    message: UpMessageOfType<UpMessageType.FeedEntries>,
    now: number,
  ) {
    const { rateLimits, metrics } = this.#hub;
    const runtime = this.#requireRuntime();
    const batch = message.content;

    const isWithinRate = rateLimits.tryTakeUpload(
      {
        ownerCitizenId: runtime.citizenId,
        runtimeId: runtime.runtimeId,
        source: batch.capability_id,
      },
      now,
    );
    if (!this.#isWithinRate(isWithinRate, message)) return false;

    if (rateLimits.tryTakeEntries(runtime.citizenId, batch.entries.length, now))
      return true;

    metrics.uploadBudgetRefusals.add(1, {
      capability_id: batch.capability_id,
    });
    this.#refuseMessage(message, AcknowledgementErrorCode.RateLimitExceeded);
    return false;
  }

  /** The history lane: the relay service stores the frames */
  #uploadGrpcFrames(message: GrpcFrameUploadMessage) {
    if (!this.#isGrpcFrameUploadPermitted(message, Date.now())) return;

    this.#enqueue(this.#dataLane, message, () =>
      withSpan(this.#hub.context, STATE_UPLOAD_SPAN_NAME, async (span) => {
        span.setAttribute(
          RUNTIME_ID_SPAN_ATTRIBUTE,
          this.#requireRuntime().runtimeId,
        );
        await this.#publishGrpcFrames(message);
      }),
    );
  }

  #dropLiveMessage(reason: DroppedLiveMessageReason) {
    this.#hub.metrics.droppedLiveMessages.add(1, { reason });
  }

  /**
   * A message above the rate or after the end of the live lane is not an
   * error: the runtime can have sent it before it got `live_lane`
   */
  #handleLiveFrames(
    message: BinaryUpMessageOfType<BinaryUpMessageType.GrpcLiveFrames>,
  ) {
    if (this.#requireRuntime().runtimeKind !== RuntimeKind.desktop_companion) {
      this.#dropLiveMessage(DroppedLiveMessageReason.Refused);
      this.#recordError();
      return;
    }

    if (this.#liveLane === null)
      this.#dropLiveMessage(DroppedLiveMessageReason.TurnedOff);
    else if (!this.#liveLane.rate.tryTake(Date.now()))
      this.#dropLiveMessage(DroppedLiveMessageReason.RateLimit);
    else if (
      !this.#liveMessageLane.enqueue(() => this.#publishLiveFrames(message))
    )
      this.#dropLiveMessage(DroppedLiveMessageReason.Overload);
  }

  /** Records no trace span: an owner with a viewer sends some messages each second */
  async #publishLiveFrames(
    message: BinaryUpMessageOfType<BinaryUpMessageType.GrpcLiveFrames>,
  ) {
    const { context, liveLaneLog, stateDelivery } = this.#hub;
    const runtime = this.#requireRuntime();

    let output: PublishLiveGrpcFramesOutput;
    try {
      output = await publishLiveGrpcFrames(context, runtime.actor, {
        runtime_id: runtime.runtimeId,
        announcement: this.#announcement,
        message,
      });
    } catch (error) {
      const reason = getCloseReasonOfError(error);
      if (reason !== null) {
        this.close(reason);
        return;
      }

      this.#dropLiveMessage(DroppedLiveMessageReason.Failed);
      // No ids of citizens and no values
      liveLaneLog.error("A live message of a runtime failed", { error });
      return;
    }

    if (output.result === AcknowledgementResult.Refused) {
      this.#dropLiveMessage(DroppedLiveMessageReason.Refused);
      if (output.errorCode === AcknowledgementErrorCode.MessageNotValid)
        this.#recordError();
      return;
    }
    // The live lane can end while the use case runs
    if (this.#liveLane === null) {
      this.#dropLiveMessage(DroppedLiveMessageReason.TurnedOff);
      return;
    }

    this.#newestLiveFrame = output.newestFrame;
    stateDelivery.deliver({
      ownerCitizenId: runtime.citizenId,
      states: output.states,
      newestFrameAt: output.newestFrame.observedAt,
    });
  }

  /**
   * Only the desktop companion has the gRPC connector, and the uploads of
   * the frames of a runtime have a rate
   */
  #isGrpcFrameUploadPermitted(message: GrpcFrameUploadMessage, now: number) {
    const runtime = this.#requireRuntime();
    if (runtime.runtimeKind !== RuntimeKind.desktop_companion) {
      this.#refuseMessage(message, AcknowledgementErrorCode.MessageNotValid);
      this.#recordError();
      return false;
    }

    return this.#isWithinRate(
      this.#hub.rateLimits.tryTakeUpload(
        {
          ownerCitizenId: runtime.citizenId,
          runtimeId: runtime.runtimeId,
          source: ConnectorId.Grpc,
        },
        now,
      ),
      message,
    );
  }

  async #renewLease(message: UpMessageOfType<UpMessageType.Heartbeat>) {
    const runtime = this.#requireRuntime();
    const now = Date.now();
    if (
      now - this.#leaseRenewedAt <
      MINIMUM_LEASE_RENEWAL_INTERVAL_MILLISECONDS
    ) {
      this.#acknowledge(message);
      return;
    }

    try {
      await renewRuntimeLease(this.#hub.context, runtime.actor, {
        runtime_id: runtime.runtimeId,
      });
      this.#leaseRenewedAt = now;
      this.#acknowledge(message);
    } catch (error) {
      this.#handleUseCaseError(error, message);
    }
  }

  /**
   * Checks the new token like the `hello`: also the ban, the citizen and the
   * permission. The new token must have the user, the citizen and the OAuth
   * grant of the connection, because the presence keeps the grant of the
   * `hello`. A token that is not valid does not close the connection: the
   * runtime tries again until the end of the grace time of its last valid
   * token (see `check()`).
   */
  async #renewToken(message: UpMessageOfType<UpMessageType.TokenRenewal>) {
    const runtime = this.#requireRuntime();

    try {
      const renewed = await authenticateRuntimeConnection(this.#hub.context, {
        token: message.content.token,
        runtime_id: runtime.runtimeId,
        runtime_kind: runtime.runtimeKind,
      });
      if (
        renewed.userId !== runtime.userId ||
        renewed.citizenId !== runtime.citizenId ||
        renewed.oauthGrantId !== runtime.oauthGrantId
      ) {
        this.#refuseTokenRenewal(message);
        return;
      }

      this.#runtime = renewed;
      this.#acknowledge(message);
    } catch (error) {
      if (isTokenNotValidError(error)) this.#refuseTokenRenewal(message);
      else this.#handleUseCaseError(error, message);
    }
  }

  #refuseTokenRenewal(message: UpMessageOfType<UpMessageType.TokenRenewal>) {
    this.#hub.context.log.info("Refused the token renewal of a runtime", {
      ...this.#getLogIds(),
    });
    this.#refuseMessage(message, AcknowledgementErrorCode.TokenNotValid);
  }

  async #storeAnnouncement(message: UpMessageOfType<UpMessageType.Announce>) {
    const runtime = this.#requireRuntime();
    const announcement = this.#toAnnouncementOfProtocolVersion(message.content);

    try {
      await storeRuntimeAnnouncement(this.#hub.context, runtime.actor, {
        runtime_id: runtime.runtimeId,
        announcement,
      });
    } catch (error) {
      this.#handleUseCaseError(error, message);
      return;
    }

    this.#announcement = announcement;
    this.#acknowledge(message);
    // Else the runtime continues after the next start of the game, also without a viewer
    if (!this.canUseLiveLane) this.setLiveLaneInterval(null);
    void this.#hub.liveLanes.recalculate(runtime.citizenId);
  }

  /**
   * A runtime below protocol 6 applies no actions: its stored announcement
   * has no action rules, thus the app answers `unavailable` at once
   */
  #toAnnouncementOfProtocolVersion(
    announcement: AnnounceContent,
  ): AnnounceContent {
    if (
      this.#protocolVersion !== null &&
      this.#protocolVersion >= ACTIONS_PROTOCOL_VERSION
    )
      return announcement;

    return {
      ...announcement,
      local_access_layer: {
        ...announcement.local_access_layer,
        action_rules: [],
      },
    };
  }

  async #appendFeedEntries(
    message: UpMessageOfType<UpMessageType.FeedEntries>,
  ) {
    const { context, metrics, feedEntryDelivery } = this.#hub;
    const runtime = this.#requireRuntime();
    const batch = message.content;

    if (
      this.#announcement === null ||
      !isCapabilitySourceAnnounced(this.#announcement, batch)
    ) {
      this.#refuseMessage(
        message,
        AcknowledgementErrorCode.CapabilityNotAnnounced,
      );
      return;
    }

    const startedAt = performance.now();
    const recordDuration = (result: UploadResult) =>
      metrics.uploadDuration.record(
        (performance.now() - startedAt) / MILLISECONDS_PER_SECOND,
        { capability_id: batch.capability_id, result },
      );

    let output: AppendFeedEntriesOutput;
    try {
      output = await appendFeedEntries(context, runtime.actor, {
        runtime_id: runtime.runtimeId,
        batch,
      });
    } catch (error) {
      recordDuration(UploadResult.Failed);
      this.#handleUseCaseError(error, message);
      return;
    }

    const { counts } = output;
    this.#uploadCounts?.add(batch.capability_id, counts);
    for (const [result, count] of [
      [FeedEntryResult.New, counts.newEntryCount],
      [FeedEntryResult.Duplicate, counts.duplicateEntryCount],
      [FeedEntryResult.Refused, counts.refusedEntryCount],
    ] as const)
      if (count > 0)
        metrics.uploadedEntries.add(count, {
          capability_id: batch.capability_id,
          result,
        });

    if (output.result === AcknowledgementResult.Refused) {
      recordDuration(UploadResult.Refused);
      this.#refuseMessage(message, output.errorCode);
      if (
        output.errorCode === AcknowledgementErrorCode.MessageNotValid ||
        output.errorCode === AcknowledgementErrorCode.EntriesNotValid
      )
        this.#recordError();
      return;
    }

    recordDuration(UploadResult.Accepted);
    this.#acknowledge(message, counts.newEntryCount);
    // Also after a close in the meantime: the entries are stored
    if (output.newEntries.length > 0)
      feedEntryDelivery.deliver({
        ownerCitizenId: runtime.citizenId,
        capabilityId: batch.capability_id,
        entries: output.newEntries,
      });
  }

  /** The use case checks the announcement, the catalog and the schema */
  async #publishGrpcFrames(message: GrpcFrameUploadMessage) {
    const { context, metrics, stateDelivery, liveLanes } = this.#hub;
    const runtime = this.#requireRuntime();

    const startedAt = performance.now();
    const recordDuration = (result: UploadResult) =>
      metrics.stateUploadDuration.record(
        (performance.now() - startedAt) / MILLISECONDS_PER_SECOND,
        { result },
      );

    let output: PublishGrpcFramesOutput;
    try {
      output = await publishGrpcFrames(context, runtime.actor, {
        runtime_id: runtime.runtimeId,
        announcement: this.#announcement,
        message,
      });
    } catch (error) {
      recordDuration(UploadResult.Failed);
      this.#handleUseCaseError(error, message);
      return;
    }

    if (output.result === AcknowledgementResult.Refused) {
      recordDuration(UploadResult.Refused);
      this.#refuseMessage(message, output.errorCode);
      if (output.errorCode === AcknowledgementErrorCode.MessageNotValid)
        this.#recordError();
      return;
    }

    recordDuration(UploadResult.Accepted);
    const { frames } = output;
    const mappingVersion = toMappingVersionAttribute(frames.mappingVersion);
    const isMapped = frames.mappingVersion !== null;
    for (const [result, count] of [
      [
        GrpcFrameResult.Decoded,
        isMapped ? frames.frameCount - frames.notDecodedFrameCount : 0,
      ],
      [GrpcFrameResult.NotDecoded, frames.notDecodedFrameCount],
      [GrpcFrameResult.WithoutMapping, isMapped ? 0 : frames.frameCount],
    ] as const)
      if (count > 0)
        metrics.uploadedGrpcFrames.add(count, {
          mapping_version: mappingVersion,
          result,
        });
    for (const { capabilityId, field } of frames.refusedFields)
      metrics.refusedStateFields.add(1, {
        capability_id: capabilityId,
        field,
        mapping_version: mappingVersion,
      });
    for (const state of output.states)
      metrics.uploadedStateValues.add(1, {
        capability_id: state.capability_id,
        result: StateValueResult.Stored,
      });
    for (const capabilityId of output.staleCapabilityIds)
      metrics.uploadedStateValues.add(1, {
        capability_id: capabilityId,
        result: StateValueResult.Stale,
      });
    for (const [capabilityId, rowCount] of output.historyRowCounts)
      metrics.stateHistoryRows.add(rowCount, { capability_id: capabilityId });

    this.#acknowledge(message);
    // Also after a close in the meantime: the states are stored
    if (output.states.length > 0)
      stateDelivery.deliver({
        ownerCitizenId: runtime.citizenId,
        states: output.states,
        newestFrameAt: null,
      });
    void liveLanes.recalculate(runtime.citizenId);
  }

  /**
   * Answers with `feed_entry_keys` instead of an `ack`. The actor of the
   * connection is the owner, thus the keys are only the own keys.
   */
  async #sendOwnFeedEntryKeys(
    message: UpMessageOfType<UpMessageType.FeedEntryKeysRequest>,
  ) {
    const runtime = this.#requireRuntime();
    const { start, end, page_cursor } = message.content;

    let page: OwnFeedEntryKeys;
    try {
      page = await findOwnFeedEntryKeys(this.#hub.context, runtime.actor, {
        start: new Date(start),
        end: new Date(end),
        pageCursor: page_cursor,
      });
    } catch (error) {
      this.#handleUseCaseError(error, message);
      return;
    }

    this.#send(
      createDownMessage(DownMessageType.FeedEntryKeys, {
        message_id: message.id,
        keys: page.keys,
        next_page_cursor: page.nextPageCursor,
      }),
    );
  }

  /**
   * A decision of a use case about the connection closes it, for example
   * `access_denied` after a lost permission. A different error is temporary:
   * the runtime sends the message again.
   */
  #handleUseCaseError(error: unknown, message: AcknowledgedMessage) {
    const reason = getCloseReasonOfError(error);
    if (reason !== null) {
      this.close(reason);
      return;
    }

    this.#hub.context.log.error("A message of a runtime failed", {
      ...this.#getLogIds(),
      messageType: message.type,
      error,
    });
    trace.getActiveSpan()?.setStatus({ code: SpanStatusCode.ERROR });
    this.#refuseMessage(message, AcknowledgementErrorCode.InternalError);
  }

  #scheduleUploadCountRecord() {
    if (this.#isUploadCountRecordWaiting) return;

    // In the data lane, after the uploads of the period
    this.#isUploadCountRecordWaiting = this.#dataLane.enqueue(async () => {
      this.#isUploadCountRecordWaiting = false;
      await this.#recordUploadCounts();
    });
  }

  /** Writes the counts of the current period and starts the next period */
  async #recordUploadCounts() {
    const runtime = this.#runtime;
    if (runtime === null || this.#uploadCounts === null) return;

    const period = this.#uploadCounts.takePeriod(new Date());
    for (const [capabilityId, counts] of period.countsByCapability)
      try {
        await recordFeedEntryUploadCounts(this.#hub.context, runtime.actor, {
          runtime_id: runtime.runtimeId,
          capability_id: capabilityId,
          counts,
          period_started_at: period.startedAt,
          period_ended_at: period.endedAt,
        });
      } catch (error) {
        this.#hub.context.log.error("Failed to record the upload counts", {
          ...this.#getLogIds(),
          capabilityId,
          error,
        });
      }
  }

  /** More than `RELAY_LIMITS.maximumErrorsPerMinute` errors close the connection */
  #recordError() {
    const now = Date.now();
    this.#errorTimes = this.#errorTimes.filter(
      (time) => now - time < ONE_MINUTE_MILLISECONDS,
    );
    this.#errorTimes.push(now);

    if (this.#errorTimes.length > RELAY_LIMITS.maximumErrorsPerMinute)
      this.close(RelayCloseReason.TooManyErrors);
  }

  #acknowledge(message: AcknowledgedMessage, newEntryCount?: number) {
    this.#send(
      createDownMessage(DownMessageType.Acknowledgement, {
        message_id: message.id,
        result: AcknowledgementResult.Accepted,
        ...(newEntryCount !== undefined && { new_entry_count: newEntryCount }),
      }),
    );
  }

  #refuseMessage(
    message: AcknowledgedMessage,
    errorCode: AcknowledgementErrorCode,
  ) {
    this.#refuse(message.id, message.type, errorCode);
  }

  #refuse(
    messageId: string,
    messageType: string,
    errorCode: AcknowledgementErrorCode,
  ) {
    this.#hub.metrics.refusedMessages.add(1, {
      message_type: messageType,
      error_code: errorCode,
    });
    this.#send(
      createDownMessage(DownMessageType.Acknowledgement, {
        message_id: messageId,
        result: AcknowledgementResult.Refused,
        error_code: errorCode,
      }),
    );
  }

  #send(message: DownMessage) {
    if (this.#socket.readyState === WebSocket.OPEN)
      this.#socket.send(JSON.stringify(message));
  }

  #closeWithReason(
    reason: RelayCloseReason,
    messageType: DownMessageType.Refusal | DownMessageType.Close,
  ) {
    if (this.#isClosed()) return;

    const { context, metrics } = this.#hub;
    const isRefusal = messageType === DownMessageType.Refusal;
    this.#send(
      isRefusal
        ? createDownMessage(DownMessageType.Refusal, { reason })
        : createDownMessage(DownMessageType.Close, { reason }),
    );
    this.#socket.close(RELAY_CLOSE_CODES[reason], reason);

    (isRefusal ? metrics.refusals : metrics.closes).add(1, { reason });
    (isRefusal ? this.#hub.throttledLog : this.#getLog()).info(
      isRefusal
        ? "Refused a runtime connection"
        : "Closed a runtime connection",
      { ...this.#getLogIds(), reason },
    );
    this.#end();
  }

  /** The runtime connects again after a delay (see `shouldReconnectAfterClose`) */
  #closeWithInternalError() {
    if (this.#isClosed()) return;

    this.#socket.close(INTERNAL_ERROR_CLOSE_CODE);
    this.#hub.metrics.closes.add(1, {
      reason: UnexplainedCloseReason.InternalError,
    });
    this.#end();
  }

  /** `ws` closes the socket after the error */
  #handleSocketError(error: Error) {
    if (this.#isClosed()) return;

    const code = "code" in error ? String(error.code) : undefined;
    const reason =
      code === MESSAGE_TOO_LARGE_ERROR_CODE
        ? UnexplainedCloseReason.MessageTooLarge
        : UnexplainedCloseReason.ProtocolError;
    this.#hub.metrics.closes.add(1, { reason });
    this.#getLog().warn("A runtime connection failed", {
      ...this.#getLogIds(),
      reason,
      errorCode: code,
    });
    this.#end();
  }

  #handleSocketClose(code: number) {
    if (this.#isClosed()) return;

    this.#hub.metrics.closes.add(1, {
      reason: UnexplainedCloseReason.ClosedByRuntime,
    });
    this.#getLog().info("The runtime closed its connection", {
      ...this.#getLogIds(),
      code,
    });
    this.#end();
  }

  #end() {
    this.#phase = ConnectionPhase.Closed;
    clearTimeout(this.#handshakeTimer);
    this.#endLiveLane();
    this.#hub.removeConnection(this);

    this.#cleanUp()
      .catch((error: unknown) => {
        this.#hub.context.log.error(
          "The cleanup of a runtime connection failed",
          {
            ...this.#getLogIds(),
            error,
          },
        );
      })
      .finally(() => this.#finished.resolve());
  }

  /**
   * Writes the upload counts and ends the lease, after the running messages
   */
  async #cleanUp() {
    await this.#handshake;
    await Promise.all([
      this.#controlLane.stop(),
      this.#dataLane.stop(),
      this.#liveMessageLane.stop(),
    ]);

    const runtime = this.#runtime;
    // A desktop companion of a lower protocol loses its frames without a connection
    if (
      runtime !== null &&
      this.#protocolVersion !== null &&
      this.#protocolVersion < GRPC_FRAME_BLOCK_PROTOCOL_VERSION
    )
      this.#hub.context.stateUploadMemory?.forgetRuntime({
        ownerId: runtime.citizenId,
        runtimeId: runtime.runtimeId,
      });

    const connectedAt = this.#connectedAt;
    if (runtime !== null && connectedAt !== null) {
      await this.#recordUploadCounts();

      try {
        await endRuntimeLease(this.#hub.context, runtime.actor, {
          runtime_id: runtime.runtimeId,
          connected_at: connectedAt,
        });
      } catch (error) {
        this.#hub.context.log.error("Failed to end the lease of a runtime", {
          ...this.#getLogIds(),
          error,
        });
      }
    }

    if (this.#metricAttributes !== null)
      this.#hub.metrics.openConnections.add(-1, this.#metricAttributes);
  }

  /** A method, thus TypeScript does not keep the narrowed phase across an `await` */
  #isClosed() {
    return this.#phase === ConnectionPhase.Closed;
  }

  /** For the handlers of the messages after the `welcome` */
  #requireRuntime() {
    if (this.#runtime === null)
      throw new Error("The connection has no authenticated runtime");

    return this.#runtime;
  }

  /** A socket without an authenticated runtime can come from a client without a valid token */
  #getLog() {
    return this.#runtime === null
      ? this.#hub.throttledLog
      : this.#hub.context.log;
  }

  /** The ids of the user, the citizen and the runtime. Never a token. */
  #getLogIds() {
    const runtime = this.#runtime;
    return runtime === null
      ? {}
      : {
          userId: runtime.userId,
          citizenId: runtime.citizenId,
          runtimeId: runtime.runtimeId,
        };
  }
}
