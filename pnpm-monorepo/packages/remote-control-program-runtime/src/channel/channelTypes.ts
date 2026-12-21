import {
  RelayCloseReason,
  type AnnounceContent,
  type FeedEntriesContent,
} from "@sam-monorepo/domain";

/** The types of the channel client (see `channelClient.ts`) */

export type FeedEntry = FeedEntriesContent["entries"][number];

export enum ChannelStatus {
  /** `connect()` did not start the client, or `disconnect()` stopped it */
  Idle = "idle",
  /** The client gets a token, opens the connection and waits for the `welcome` */
  Connecting = "connecting",
  /** The relay sent the `welcome` */
  Connected = "connected",
  /** The client waits for the delay before the next attempt */
  WaitingForReconnect = "waiting_for_reconnect",
  /**
   * The client does not connect again, for example after `update_necessary`
   * or without a relay (see `closeReason`). A call of `connect()` starts a
   * new attempt.
   */
  Ended = "ended",
}

/** Why the client ended without a close of the relay */
export enum ChannelEndReason {
  /** The app has no relay service: the runtime works only on this machine */
  NoRelay = "no_relay",
  /**
   * The app refused the token, because the session of the user ended (401).
   * The user must log in again.
   */
  SessionExpired = "session_expired",
  /**
   * The session belongs to a different citizen now, for example after a
   * login with a different account in a different tab. The runtime must not
   * upload with the token of a different citizen. The page must load again.
   */
  CitizenChanged = "citizen_changed",
}

export type ChannelCloseReason = RelayCloseReason | ChannelEndReason;

export interface ChannelState {
  readonly status: ChannelStatus;
  /**
   * The last reason of a refusal or a close since the last `welcome`. A close
   * without a reason (for example a lost network connection) keeps the
   * previous reason. `access_denied` also comes from a token that the app
   * refused (403), and `token_not_valid` from a token renewal that did not
   * succeed within the grace time.
   */
  readonly closeReason: ChannelCloseReason | null;
}

export const INITIAL_CHANNEL_STATE: ChannelState = {
  status: ChannelStatus.Idle,
  closeReason: null,
};

/** The Unleash flag of the organization turned off the Remote Control Program */
export const isProgramTurnedOff = (state: ChannelState) =>
  state.closeReason === RelayCloseReason.ProgramTurnedOff;

/** The reasons of the token source for a refused token */
export type ConnectionTokenRefusalReason =
  | RelayCloseReason.AccessDenied
  | ChannelEndReason.SessionExpired
  | ChannelEndReason.CitizenChanged;

/**
 * The token source throws this error when it refuses the connection token:
 * the app refused it (for example without `remoteControlProgram;use`,
 * without a citizen, after a ban, or without a session), or the token is
 * for a different citizen. The client then ends with the reason as its
 * `closeReason`. After a different error of the token source, the client
 * tries again.
 */
export class ConnectionTokenRefusedError extends Error {
  readonly reason: ConnectionTokenRefusalReason;

  constructor(reason: ConnectionTokenRefusalReason, options?: ErrorOptions) {
    super(`The connection token was refused: ${reason}`, options);
    this.name = "ConnectionTokenRefusedError";
    this.reason = reason;
  }
}

/** The answer of the token source */
export interface ConnectionTokenGrant {
  readonly token: string;
  /**
   * The WebSocket URL of the relay service. Null when the app has no relay
   * service.
   */
  readonly relayUrl: URL | null;
}

/** The calls of the WebSocket that the client receives */
export interface ChannelWebSocketHandlers {
  readonly onOpen: () => void;
  readonly onMessage: (data: unknown) => void;
  readonly onClose: (code: number) => void;
}

/** The part of a WebSocket that the client uses */
export interface ChannelWebSocket {
  send(data: string): void;
  close(): void;
}

export type CreateChannelWebSocket = (
  url: URL,
  handlers: ChannelWebSocketHandlers,
) => ChannelWebSocket;

export interface ChannelTimers {
  /**
   * A time in milliseconds that does not go back, as `performance.now()`
   * gives it
   */
  readonly now: () => number;
  /**
   * Calls the callback once after the delay. The returned function cancels
   * the call.
   */
  readonly schedule: (
    callback: () => void,
    delayMilliseconds: number,
  ) => () => void;
}

/** `performance.now()` and `setTimeout()` */
export const DEFAULT_TIMERS: ChannelTimers = {
  now: () => performance.now(),
  schedule: (callback, delayMilliseconds) => {
    const handle = setTimeout(callback, delayMilliseconds);
    return () => clearTimeout(handle);
  },
};

/** One `feed_entries` message of the waiting entries of the runtime */
export interface UploadBatch {
  readonly content: FeedEntriesContent;
}

/**
 * The entries of the runtime that wait for the upload (its outbox). The
 * client takes the next batch only when it can send it. Thus the rules of
 * the local access layer apply right before each send, also before a send
 * again.
 */
export interface UploadSource<Batch extends UploadBatch> {
  /**
   * Removes the next batch from the waiting entries, and returns it. Null
   * when no entry waits.
   */
  readonly takeBatch: () => Batch | null;
  /**
   * Puts the batches back in front of the waiting entries, in their order:
   * the batches without an `ack` after a lost connection, and a batch that
   * the relay refused for a short time
   */
  readonly returnBatches: (batches: readonly Batch[]) => void;
}

export interface ChannelClientOptions<Batch extends UploadBatch> {
  /** The id that the runtime makes once and keeps (see `runtimeIdSchema`) */
  readonly runtimeId: string;
  readonly runtimeVersion: string;
  /** The first announcement. `updateAnnouncement()` changes it. */
  readonly announcement: AnnounceContent;
  /**
   * Gives a new connection token and the URL of the relay, for the `hello`
   * and for each renewal. It throws `ConnectionTokenRefusedError` when it
   * refuses the token. The client aborts the signal after
   * `RUNTIME_LIMITS.tokenRequestTimeoutMilliseconds`.
   */
  readonly getConnectionToken: (
    signal: AbortSignal,
  ) => Promise<ConnectionTokenGrant>;
  readonly uploads: UploadSource<Batch>;
  /** The browser `WebSocket` by default */
  readonly createWebSocket?: CreateChannelWebSocket;
  /** `DEFAULT_TIMERS` by default */
  readonly timers?: ChannelTimers;
  /** `Math.random()` by default */
  readonly random?: () => number;
}

export type ChannelStateListener = (state: ChannelState) => void;

/** A time window of the own entries of `log_entries`. `end` is exclusive. */
export interface OwnEntryKeysQuery {
  readonly start: Date;
  readonly end: Date;
  /** The `nextPageCursor` of the previous page. Null for the first page. */
  readonly pageCursor: string | null;
}

export interface OwnEntryKeysPage {
  /** The keys (`RawMatch.hash`) of the own entries that the relay has */
  readonly keys: readonly string[];
  /** Null on the last page */
  readonly nextPageCursor: string | null;
}
