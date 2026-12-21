import * as z from "zod";
import {
  MAXIMUM_LOG_ANALYZER_RAW_LINE_LENGTH,
  MAXIMUM_LOG_ANALYZER_UPLOAD_ENTRIES,
} from "../logAnalyzer/logAnalyzerEntries.js";

/**
 * The catalog of the Remote Control Program: the Unleash flag, the
 * capabilities, the connectors, the runtime kinds and the limits of the relay.
 * The runtimes, the relay service and the consumers share it (see
 * `docs/architecture/remote-control-program/README.md#capabilities`).
 *
 * A released version of a capability does not change (principle 10). To
 * change a capability, add a new version.
 */

/**
 * The Unleash flag of the Remote Control Program (see "Switches" of the
 * concept). It is a kill switch: when the flag is on, the full Remote Control
 * Program is off. The connectors and the capabilities have no flags of their
 * own. Without a value of the flag (no Unleash in the stack, or Unleash is
 * not available), the program stays on. The flag `DisableMcpServer` of the
 * app works the same way. The flag is a switch of the organization: the app
 * and the relay service read it without the context of a user, thus a
 * strategy can only select an app name (for example the app of one
 * Playwright worker).
 *
 * The flag is also in the flag list of the Unleash bootstrap in
 * `compose.yml` and in `UNLEASH_FLAG` of `apps/playwright/fixtures/unleash.ts`.
 */
export enum RemoteControlProgramUnleashFlag {
  /**
   * The relay refuses and closes the connections of the runtimes, and the
   * consumers read no data
   */
  DisableRemoteControlProgram = "DisableRemoteControlProgram",
}

/**
 * All capability ids, also the deprecated ids (see
 * `DEPRECATED_CAPABILITY_IDS`). The ids are immutable data, like the audit
 * event types: old audit events and old grants contain them. Never remove an
 * id.
 */
export enum CapabilityId {
  LogEntries = "log_entries",
  /** Deprecated: `player_status` replaces it */
  PlayerVitals = "player_vitals",
  /** Deprecated: `player_status` replaces it */
  ShipStatus = "ship_status",
  PlayerStatus = "player_status",
  WalletBalance = "wallet_balance",
  /** The actions of the game (see `GAME_ACTIONS_CAPABILITY`) */
  GameActions = "game_actions",
  /** See `LOCATION_CAPABILITY` */
  Location = "location",
  /** See `GAME_SESSION_CAPABILITY` */
  GameSession = "game_session",
}

/**
 * The capabilities that are not in the catalog any more. Their ids and their
 * labels stay, thus old audit events and revoked grants still show. The
 * protocol does not accept them, and the forms of the grants do not offer
 * them.
 */
export const DEPRECATED_CAPABILITY_IDS = [
  CapabilityId.PlayerVitals,
  CapabilityId.ShipStatus,
] as const satisfies readonly CapabilityId[];

export type DeprecatedCapabilityId = (typeof DEPRECATED_CAPABILITY_IDS)[number];

/** The capabilities of the catalog: all ids without the deprecated ids */
export type CatalogCapabilityId = Exclude<CapabilityId, DeprecatedCapabilityId>;

const isCatalogCapabilityId = (
  capabilityId: CapabilityId,
): capabilityId is CatalogCapabilityId =>
  !(DEPRECATED_CAPABILITY_IDS as readonly CapabilityId[]).includes(
    capabilityId,
  );

/** In the order of `CapabilityId` */
export const CATALOG_CAPABILITY_IDS = Object.values(CapabilityId).filter(
  isCatalogCapabilityId,
);

/** For example for the capabilities of a new grant */
export const catalogCapabilityIdSchema = z.enum(CATALOG_CAPABILITY_IDS);

export enum CapabilityKind {
  /** Entries that the relay appends. Each entry has a time and a unique key. */
  Feed = "feed",
  /**
   * A value that changes. The latest value is the current state, and the
   * relay keeps the history of the values.
   */
  State = "state",
  /**
   * A request of a consumer to the game client, and a result from the
   * runtime (see "Action lifecycle" of the concept)
   */
  Action = "action",
}

export enum CapabilitySensitivity {
  Normal = "normal",
  /**
   * For example the location or the wallet balance. A fact for the choice of
   * the defaults: the sharing popover shows no warning for it.
   */
  High = "high",
}

export enum ConnectorId {
  LogFile = "log_file",
  /** See `GRPC_CONNECTOR` */
  Grpc = "grpc",
}

/**
 * The kinds of the runtimes: the values of the Prisma enum of the table of
 * the runtimes, which `runtime_kind` of the protocol also uses. The browser
 * runtime runs in a SAM tab of a Chromium browser. The desktop companion is
 * a program on the machine with an OAuth login. The relay service accepts a
 * kind only with the source of its connection token (see
 * `authenticateRuntimeConnection()`). A new kind is a compatible change of
 * the protocol: a runtime of an older release never sends it.
 */
export { RemoteControlProgramRuntimeKind as RuntimeKind } from "@sam-monorepo/database/browser";

export interface FeedCapabilityDefinition {
  readonly id: CatalogCapabilityId;
  /** The current version. A released version does not change. */
  readonly version: number;
  readonly kind: CapabilityKind.Feed;
  /**
   * A runtime sends a maximum of one batch of the capability in this
   * interval. The relay refuses the batches above this rate (see
   * `RELAY_LIMITS.uploadBurstBatches`).
   */
  readonly minimumUploadIntervalMilliseconds: number;
  readonly sensitivity: CapabilitySensitivity;
  readonly maximumEntriesPerBatch: number;
}

/**
 * The relay derives the values of the states from the uploads of the
 * runtimes (see `grpcFrameMappings.ts`). No runtime uploads the value of a
 * state.
 */
export interface StateCapabilityDefinition {
  readonly id: CatalogCapabilityId;
  /** The current version. A released version does not change. */
  readonly version: number;
  readonly kind: CapabilityKind.State;
  /** A consumer shows a value as stale after this age */
  readonly staleAfterMilliseconds: number;
  readonly sensitivity: CapabilitySensitivity;
}

/**
 * A request to the game client. The relay sends it to one runtime of the
 * owner, and the runtime answers with the result (see "Action lifecycle" of
 * the concept).
 */
export interface ActionCapabilityDefinition {
  readonly id: CatalogCapabilityId;
  /** The current version. A released version does not change. */
  readonly version: number;
  readonly kind: CapabilityKind.Action;
  /**
   * A runtime does not apply a request after this time from its arrival
   * (result `expired`). A relative time, thus a wrong clock of the machine
   * does not change it.
   */
  readonly timeToLiveMilliseconds: number;
}

export type CapabilityDefinition =
  | FeedCapabilityDefinition
  | StateCapabilityDefinition
  | ActionCapabilityDefinition;

/** The matched lines of `Game.log` (see "Log Analyzer" of the concept) */
export const LOG_ENTRIES_CAPABILITY = {
  id: CapabilityId.LogEntries,
  /**
   * Version 2 adds the game environment and the build number of the log file
   * to each entry (decision 17). The relay accepts only version 2.
   */
  version: 2,
  kind: CapabilityKind.Feed,
  /**
   * One batch each second gives a live log without a perceptible delay. A
   * request for older entries with 5,000 entries (50 batches) takes
   * approximately one minute.
   */
  minimumUploadIntervalMilliseconds: 1_000,
  /**
   * The raw lines contain the names of other players, the server and the
   * location of the owner, and SAM keeps them permanently (decision 12)
   */
  sensitivity: CapabilitySensitivity.High,
  maximumEntriesPerBatch: MAXIMUM_LOG_ANALYZER_UPLOAD_ENTRIES,
  maximumRawLineLength: MAXIMUM_LOG_ANALYZER_RAW_LINE_LENGTH,
} as const satisfies FeedCapabilityDefinition & {
  readonly maximumRawLineLength: number;
};

/** The stale time of the states of the gRPC connector */
const GRPC_STALE_AFTER_MILLISECONDS = 30_000;

/**
 * The vitals, the seat and the surroundings of the player, the powered
 * vehicle in which the player sits, the weapons of the seat, the tracked
 * contract and the last life event (see `stateValues.ts`)
 */
export const PLAYER_STATUS_CAPABILITY = {
  id: CapabilityId.PlayerStatus,
  /**
   * Version 3 follows the official schema of Star Citizen 5.0 (decision 69):
   * null for the values that the game does not give (for example the hull
   * and the shields of a vehicle without them), the corrected flight
   * settings and boost, more values (for example the CrimeStat, the
   * radiation, the warning lamps and the weapon preset), and the last life
   * event (decision 70). Version 4 (mapping version 4, decision 75) gives
   * null for a tracked contract without a title. The relay accepts only
   * version 4 (decision 56).
   */
  version: 4,
  kind: CapabilityKind.State,
  staleAfterMilliseconds: GRPC_STALE_AFTER_MILLISECONDS,
  sensitivity: CapabilitySensitivity.Normal,
} as const satisfies StateCapabilityDefinition;

/** The money of the player in the game (see `stateValues.ts`) */
export const WALLET_BALANCE_CAPABILITY = {
  id: CapabilityId.WalletBalance,
  version: 1,
  kind: CapabilityKind.State,
  staleAfterMilliseconds: GRPC_STALE_AFTER_MILLISECONDS,
  sensitivity: CapabilitySensitivity.High,
} as const satisfies StateCapabilityDefinition;

/**
 * Where the player is: the location from the system down to the area, the
 * jurisdiction and the armistice zone (see `stateValues.ts`). High
 * sensitivity, like the wallet balance.
 */
export const LOCATION_CAPABILITY = {
  id: CapabilityId.Location,
  version: 1,
  kind: CapabilityKind.State,
  staleAfterMilliseconds: GRPC_STALE_AFTER_MILLISECONDS,
  sensitivity: CapabilitySensitivity.High,
} as const satisfies StateCapabilityDefinition;

/**
 * The state of the game client: the main menu, the loading or the universe,
 * the game mode and the debug info (see `stateValues.ts`)
 */
export const GAME_SESSION_CAPABILITY = {
  id: CapabilityId.GameSession,
  version: 1,
  kind: CapabilityKind.State,
  staleAfterMilliseconds: GRPC_STALE_AFTER_MILLISECONDS,
  sensitivity: CapabilitySensitivity.Normal,
} as const satisfies StateCapabilityDefinition;

/**
 * The actions of the game client that its Game Telemetry lists
 * (`GAME_ACTIONS` of `gameActions.ts`). A request names one action and an
 * optional hold time.
 */
export const GAME_ACTIONS_CAPABILITY = {
  id: CapabilityId.GameActions,
  version: 1,
  kind: CapabilityKind.Action,
  timeToLiveMilliseconds: 10_000,
  /** The longest hold time of a holdable action */
  maximumHoldMilliseconds: 10_000,
} as const satisfies ActionCapabilityDefinition & {
  readonly maximumHoldMilliseconds: number;
};

export const CAPABILITY_CATALOG = {
  [CapabilityId.LogEntries]: LOG_ENTRIES_CAPABILITY,
  [CapabilityId.PlayerStatus]: PLAYER_STATUS_CAPABILITY,
  [CapabilityId.WalletBalance]: WALLET_BALANCE_CAPABILITY,
  [CapabilityId.GameActions]: GAME_ACTIONS_CAPABILITY,
  [CapabilityId.Location]: LOCATION_CAPABILITY,
  [CapabilityId.GameSession]: GAME_SESSION_CAPABILITY,
} as const satisfies Readonly<
  Record<CatalogCapabilityId, CapabilityDefinition>
>;

/** The capabilities of the kind "state", in the order of the catalog */
export const STATE_CAPABILITY_IDS = [
  CapabilityId.PlayerStatus,
  CapabilityId.WalletBalance,
  CapabilityId.Location,
  CapabilityId.GameSession,
] as const satisfies readonly CatalogCapabilityId[];

export type StateCapabilityId = (typeof STATE_CAPABILITY_IDS)[number];

/**
 * The shortest stale time of the states. The relay applies it to all states
 * of a frame, and the history of the fields to the pauses of the observation.
 */
export const GRPC_STATE_STALE_AFTER_MILLISECONDS = Math.min(
  ...STATE_CAPABILITY_IDS.map(
    (capabilityId) => CAPABILITY_CATALOG[capabilityId].staleAfterMilliseconds,
  ),
);

/** The capabilities of the kind "action", in the order of the catalog */
export const ACTION_CAPABILITY_IDS = [
  CapabilityId.GameActions,
] as const satisfies readonly CatalogCapabilityId[];

export type ActionCapabilityId = (typeof ACTION_CAPABILITY_IDS)[number];

/** The capabilities of the kinds "state" and "feed": the data of the catalog */
export type ReadableCapabilityId = Exclude<
  CatalogCapabilityId,
  ActionCapabilityId
>;

const isReadableCapabilityId = (
  capabilityId: CatalogCapabilityId,
): capabilityId is ReadableCapabilityId =>
  CAPABILITY_CATALOG[capabilityId].kind !== CapabilityKind.Action;

/**
 * The capabilities that a live grant and a history grant give, in the order
 * of `CapabilityId`. A grant for actions (the operation `request`) gives only
 * the capabilities of `ACTION_CAPABILITY_IDS`.
 */
export const READABLE_CAPABILITY_IDS = CATALOG_CAPABILITY_IDS.filter(
  isReadableCapabilityId,
);

export const readableCapabilityIdSchema = z.enum(READABLE_CAPABILITY_IDS);

export const actionCapabilityIdSchema = z.enum(ACTION_CAPABILITY_IDS);

export interface ConnectorDefinition {
  readonly id: ConnectorId;
  /**
   * The current version of the connector. Each stored value records it
   * (principle 13). Increase it when the connector changes the data that it
   * uploads. All implementations of a connector (TypeScript and Rust) with
   * the same version upload the same data for the shared test data.
   */
  readonly version: number;
  readonly capabilityIds: readonly CatalogCapabilityId[];
}

/**
 * The gRPC interface of the game client. Only the desktop companion has it.
 * The connector uploads the frames of `TelemetryStream` without a change
 * (`grpc_frame_block` and `grpc_live_frames` of the protocol). The relay
 * derives the values of the capabilities from the frames (see
 * `grpcFrameMappings.ts`).
 */
export const GRPC_CONNECTOR = {
  id: ConnectorId.Grpc,
  /**
   * Version 3 uploads the frames without a change, and leaves out each frame
   * that is byte-identical to the frame before it
   */
  version: 3,
  /** The states that the relay derives from the frames */
  capabilityIds: [
    CapabilityId.PlayerStatus,
    CapabilityId.WalletBalance,
    CapabilityId.Location,
    CapabilityId.GameSession,
  ],
  /**
   * A runtime sends a maximum of one block of frames in this interval, also
   * the blocks of the buffer after a lost connection. The relay refuses the
   * uploads above this rate (see `RELAY_LIMITS.uploadBurstBatches`). It does
   * not apply to the live lane.
   */
  minimumUploadIntervalMilliseconds: 1_000,
  /**
   * The length of a block of the history lane. A longer block needs fewer
   * bytes and fewer transactions. The end of the program without a warning
   * loses a maximum of this time of the history. Keep it below the stale time
   * of the states with space for the upload: the friend list reads the stored
   * states, and a runtime would look inactive between two blocks.
   */
  historyBlockMilliseconds: 20_000,
  /**
   * The frames of one message of the live lane: approximately 2 seconds of
   * the stream. When more frames wait, the connector sends the newest ones.
   */
  maximumFramesPerLiveMessage: 50,
  /**
   * The bytes of one frame, without the 5 bytes of the gRPC framing. The
   * longest frame of the recordings of the PTU 5.0 has 973 bytes. The limit
   * leaves space for more fields in later builds.
   */
  maximumFrameBytes: 6_144,
  /**
   * The frames of one block (`grpc_frame_block`): approximately 30 seconds of
   * the stream, thus more than `historyBlockMilliseconds`. The frames of
   * `bufferMilliseconds` need approximately 30 blocks, thus 30 seconds. The
   * relay needs approximately 150 ms for the mapping of 600 frames.
   */
  maximumFramesPerBlock: 600,
  /**
   * The bytes of one block after the compression. A block of 600 frames of
   * Star Citizen 5.0 has approximately 16 KB. A message with the largest
   * block stays below `RELAY_LIMITS.maximumMessageBytes`. The limit also
   * applies to a message of the live lane.
   */
  maximumBlockBytes: 307_200,
  /**
   * The age of the oldest frame that the connector keeps in its memory
   * without a connection to the relay, and that the relay accepts
   */
  bufferMilliseconds: 600_000,
} as const satisfies ConnectorDefinition & {
  readonly minimumUploadIntervalMilliseconds: number;
  readonly historyBlockMilliseconds: number;
  readonly maximumFramesPerLiveMessage: number;
  readonly maximumFrameBytes: number;
  readonly maximumFramesPerBlock: number;
  readonly maximumBlockBytes: number;
  readonly bufferMilliseconds: number;
};

/**
 * The intervals of the updates that a viewer gets from the live lane
 * (decision 74). Each control UI selects one of them in its watch
 * (`LiveUpdateInterval`).
 */
export const LIVE_UPDATE_INTERVALS = {
  /** For instruments, for example the Game MFD */
  fastMilliseconds: 250,
  /** For lists, for example the lineup status */
  slowMilliseconds: 1_000,
} as const;

/** The selection of a control UI from `LIVE_UPDATE_INTERVALS` */
export enum LiveUpdateInterval {
  Fast = "fast",
  Slow = "slow",
}

/**
 * The URL scheme of the desktop companion (decision 37). The program
 * registers it for the user of the operating system. A link to
 * `DESKTOP_COMPANION_OPEN_URL` starts the program, or opens the window of
 * the copy that runs. The program accepts only this URL and its path
 * `/settings` (for a click on a notification of the program): a different
 * path or a parameter does nothing, because each website can open such a
 * link.
 */
export const DESKTOP_COMPANION_URL_SCHEME = "sam-desktop-companion";

export const DESKTOP_COMPANION_OPEN_URL = `${DESKTOP_COMPANION_URL_SCHEME}://open`;

export const CONNECTOR_CATALOG: Readonly<
  Record<ConnectorId, ConnectorDefinition>
> = {
  [ConnectorId.LogFile]: {
    id: ConnectorId.LogFile,
    /** Version 2 reads the header of each log file (see `logFileHeader.ts`) */
    version: 2,
    capabilityIds: [CapabilityId.LogEntries],
  },
  [ConnectorId.Grpc]: GRPC_CONNECTOR,
};

/** Two limits of `RELAY_LIMITS` have this value */
const MAXIMUM_FEED_ENTRY_KEY_PAGES_PER_CHECK = 50;

/** The limits of the relay service, which the runtimes also obey */
export const RELAY_LIMITS = {
  /**
   * The largest message in one direction. A full batch of `log_entries` (100
   * lines of 1,000 characters with 3 bytes each in UTF-8, and the JSON) is
   * approximately 320 KB. The limit leaves space for it and bounds the memory
   * of the relay for each message. A larger message closes the connection
   * (close code 1009 of the WebSocket library).
   */
  maximumMessageBytes: 512 * 1024,
  /**
   * The runtimes of one owner that can be online at the same time. One owner
   * has some browsers and later one desktop companion. The limit stops one
   * account from opening many connections. Only the runtimes with a valid
   * lease of the presence count.
   */
  maximumRuntimesPerOwner: 5,
  /**
   * The lifetime of a connection token. The same lifetime as the collab
   * tokens of the wiki.
   */
  connectionTokenLifetimeMilliseconds: 120_000,
  /**
   * Half of the lifetime of a token, thus one renewal can fail or come late
   * without an effect
   */
  tokenRenewalIntervalMilliseconds: 60_000,
  /**
   * The relay closes a connection this time after the expiry of its last
   * token. The time covers the request for the next token, and the timers of
   * a hidden browser tab, which the browser can delay to one run in each
   * minute. The same time as the collab server.
   */
  tokenRenewalGraceMilliseconds: 30_000,
  /**
   * The relay closes a connection without a `welcome` this time after its
   * start, and the runtime stops to wait for the `welcome` after this time.
   * The runtime sends the `hello` at once after the connection opens, and
   * the handshake needs some queries of the database. A short time limits the
   * sockets that wait without a valid token.
   */
  handshakeTimeoutMilliseconds: 10_000,
  /** The interval of the `heartbeat` of a runtime (see "Presence" of the concept) */
  heartbeatIntervalMilliseconds: 15_000,
  /**
   * A runtime without a `heartbeat` in this time is offline. The lease is
   * longer than one minute, because a hidden browser tab can delay its timers
   * to one run in each minute.
   */
  presenceLeaseMilliseconds: 90_000,
  /**
   * The batches of one capability, or the frame blocks of the gRPC connector,
   * that a runtime can send faster than their minimum interval. The network
   * can make two of them arrive closer together than the runtime sent them.
   */
  uploadBurstBatches: 5,
  /**
   * The keys on one page of `feed_entry_keys`. A full page (2,000 keys of 64
   * characters, and the JSON) is approximately 134 KB, thus it stays below
   * `maximumMessageBytes`.
   */
  maximumFeedEntryKeysPerPage: 2_000,
  /**
   * The pages of `feed_entry_keys` of one check of a runtime, for example for
   * the count of a request for older entries: 100,000 keys. Above it, the
   * runtime sends the entries without a check, and the relay removes the
   * duplicates.
   */
  maximumFeedEntryKeyPagesPerCheck: MAXIMUM_FEED_ENTRY_KEY_PAGES_PER_CHECK,
  /**
   * The `feed_entry_keys_request`s of one connection: one in each interval,
   * and a burst of `feedEntryKeyRequestBurstSize` after a pause. A runtime
   * requests the pages of one check one after the other, thus the burst
   * covers the pages of one check. Each page is one query of the database,
   * thus the limit bounds this work. A request above the rate gets
   * `rate_limit_exceeded` and counts as an error.
   */
  feedEntryKeyRequestIntervalMilliseconds: 1_000,
  feedEntryKeyRequestBurstSize: MAXIMUM_FEED_ENTRY_KEY_PAGES_PER_CHECK,
  /**
   * The `announce` messages of one connection: one in each interval, and a
   * burst of `announceBurstSize` after a pause. A runtime sends one after
   * each change of the settings of the owner. An `announce` above the rate
   * gets `rate_limit_exceeded` and counts as an error.
   */
  announceIntervalMilliseconds: 1_000,
  announceBurstSize: 5,
  /**
   * A correct runtime almost never gets an error. More errors in one minute
   * show a defect or an attack, thus the relay closes the connection.
   */
  maximumErrorsPerMinute: 10,
} as const;

/** The limits that the browser runtime and the desktop companion share */
export const RUNTIME_LIMITS = {
  /**
   * The time for one request for a connection token. The same time as the
   * token request of the wiki editor.
   */
  tokenRequestTimeoutMilliseconds: 5_000,
  /**
   * The delay before the runtime tries again after a failed token renewal, a
   * refused `announce`, or an upload that the relay refused with a temporary
   * error. From the renewal (60 seconds after the token) to the end of the
   * grace time (150 seconds after the token), this gives 9 attempts. The
   * relay can count a refused upload as an error: with this delay, the
   * runtime stays below `RELAY_LIMITS.maximumErrorsPerMinute`.
   */
  retryDelayMilliseconds: 10_000,
  /**
   * The upper limit of the delay before the first new connection attempt.
   * The upper limit doubles with each failed attempt in sequence, up to
   * `maximumReconnectDelayMilliseconds`. The delay is a random value from the
   * half of the upper limit to the upper limit.
   */
  firstReconnectDelayMilliseconds: 1_000,
  /**
   * After 5 failed attempts (31 seconds), each runtime tries 2 to 4 times in
   * each minute: one token request and one connection for each attempt.
   */
  maximumReconnectDelayMilliseconds: 30_000,
  /**
   * The time from the request for one page of the own entry keys to the
   * answer. It covers the interval of the requests, one query of the
   * database, and a reconnect after a short loss of the connection: the
   * delay of the first attempt (1 second), the token request (5 seconds) and
   * the handshake (10 seconds).
   */
  ownEntryKeysTimeoutMilliseconds: 30_000,
  /**
   * The own entries in the memory of a runtime. The entries of 14 days of
   * play are usually far below it. One entry uses approximately 1 KB (the raw
   * line, the capture groups and the hash), thus the limit keeps the entries
   * below approximately 50 MB.
   */
  maximumOwnEntries: 50_000,
  /**
   * The interval of the reads of the log folder. A read takes only the new
   * lines of `Game.log`. The timers of a hidden browser tab can run only once
   * each minute.
   */
  logFolderReadIntervalMilliseconds: 10_000,
} as const;
