import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  createUpMessage,
  LOG_ENTRIES_CAPABILITY,
  RELAY_LIMITS,
  RUNTIME_LIMITS,
  UpMessageType,
  type FeedEntriesSource,
} from "@sam-monorepo/domain";
import type { FeedEntry, UploadBatch } from "../channel/channelTypes.js";
import type { LocalAccessLayer } from "../localAccess/localAccessLayer.js";
import type { RawMatch } from "../logFile/types.js";

const LOG_ENTRIES_SOURCE: FeedEntriesSource = {
  capability_id: CapabilityId.LogEntries,
  capability_version: LOG_ENTRIES_CAPABILITY.version,
  connector_id: ConnectorId.LogFile,
  connector_version: CONNECTOR_CATALOG[ConnectorId.LogFile].version,
};

/**
 * The entries that wait in the outbox, for example while the relay is not
 * available. The outbox holds the entries of the store, thus its limit is the
 * limit of the store. Above it, the oldest entries stay on the machine, for
 * example after a long time without a connection.
 */
const MAXIMUM_OUTBOX_ENTRIES = RUNTIME_LIMITS.maximumOwnEntries;

const textEncoder = new TextEncoder();

const getByteLength = (text: string) => textEncoder.encode(text).byteLength;

/**
 * The bytes of a `feed_entries` message without entries. The message id has
 * a fixed length. Each entry adds its own bytes, and each entry after the
 * first adds one comma.
 */
const EMPTY_BATCH_BYTE_LENGTH = getByteLength(
  JSON.stringify(
    createUpMessage(UpMessageType.FeedEntries, {
      ...LOG_ENTRIES_SOURCE,
      entries: [],
    }),
  ),
);

interface OutboxEntry {
  readonly entry: RawMatch;
  /** The owner confirmed it in a request for older entries */
  readonly isConfirmed: boolean;
}

export interface OutboxBatch extends UploadBatch {
  /** The entries of the batch in the outbox, for their return */
  readonly outboxEntries: readonly OutboxEntry[];
}

/** Null for an entry without a valid time. The relay would refuse it. */
const toFeedEntry = (entry: RawMatch): FeedEntry | null => {
  const time = Date.parse(entry.isoDate);
  if (Number.isNaN(time)) return null;

  return {
    type: entry.type,
    raw_line: entry.rawLine,
    event_at: new Date(time).toISOString(),
    line_number: entry.lineNumber,
    game_environment: entry.gameEnvironment,
    game_build: entry.gameBuild,
  };
};

/**
 * The entries that the local access layer permits now, in their order: an
 * automatic entry must still go up automatically, and a confirmed entry
 * needs a type that is on and a capability that no switch turned off
 */
const selectPermittedEntries = (
  outboxEntries: readonly OutboxEntry[],
  layer: LocalAccessLayer,
) => {
  const automaticEntries = new Set(
    layer.selectAutomaticUploads(
      outboxEntries
        .filter((outboxEntry) => !outboxEntry.isConfirmed)
        .map((outboxEntry) => outboxEntry.entry),
    ),
  );
  const confirmedEntries = new Set(
    layer.selectPermittedUploads(
      outboxEntries
        .filter((outboxEntry) => outboxEntry.isConfirmed)
        .map((outboxEntry) => outboxEntry.entry),
    ),
  );

  return outboxEntries.filter(({ entry, isConfirmed }) =>
    (isConfirmed ? confirmedEntries : automaticEntries).has(entry),
  );
};

/**
 * The entries of the runtime that wait for their upload, only in memory:
 * also while there is no connection, until the `welcome` of the next
 * connection. A closed tab or a crash loses them. The channel client takes
 * the next batch only when it can send it, and returns the batches without an
 * `ack` after a lost connection (see `UploadSource`).
 */
export class Outbox {
  #entries: OutboxEntry[] = [];
  /**
   * The outbox dropped entries since it was last empty. Thus the console gets
   * one warning, not one for each read.
   */
  #hasDroppedEntries = false;

  /** Above the limit of the outbox, the oldest entries leave it */
  add(entries: readonly RawMatch[], isConfirmed: boolean) {
    for (const entry of entries) this.#entries.push({ entry, isConfirmed });

    const excessCount = this.#entries.length - MAXIMUM_OUTBOX_ENTRIES;
    if (excessCount <= 0) return;

    this.#entries.splice(0, excessCount);
    if (this.#hasDroppedEntries) return;

    this.#hasDroppedEntries = true;
    console.warn(
      `[Remote Control Program] The outbox is full (${MAXIMUM_OUTBOX_ENTRIES} entries): the oldest entries stay on this computer.`,
    );
  }

  clear() {
    this.#entries = [];
    this.#hasDroppedEntries = false;
  }

  /**
   * Removes the oldest entries for one batch, and gives those that the local
   * access layer permits right before the send. It removes the other
   * entries, and an entry that does not fit into one message. A batch has a
   * maximum of `maximumEntriesPerBatch` entries, and its message stays below
   * `RELAY_LIMITS.maximumMessageBytes`. Null when no entry waits.
   */
  takeBatch(layer: LocalAccessLayer): OutboxBatch | null {
    const { maximumEntriesPerBatch } = LOG_ENTRIES_CAPABILITY;
    const outboxEntries: OutboxEntry[] = [];
    const entries: FeedEntry[] = [];
    let byteLength = EMPTY_BATCH_BYTE_LENGTH;
    let isFull = false;

    while (
      !isFull &&
      entries.length < maximumEntriesPerBatch &&
      this.#entries.length > 0
    ) {
      const candidates = selectPermittedEntries(
        this.#entries.splice(0, maximumEntriesPerBatch - entries.length),
        layer,
      );

      for (const [index, outboxEntry] of candidates.entries()) {
        const entry = toFeedEntry(outboxEntry.entry);
        if (entry === null) continue;

        const entryByteLength = getByteLength(JSON.stringify(entry));
        if (
          EMPTY_BATCH_BYTE_LENGTH + entryByteLength >
          RELAY_LIMITS.maximumMessageBytes
        )
          continue;

        const separatorByteLength = entries.length > 0 ? 1 : 0;
        if (
          byteLength + separatorByteLength + entryByteLength >
          RELAY_LIMITS.maximumMessageBytes
        ) {
          this.#entries.unshift(...candidates.slice(index));
          isFull = true;
          break;
        }

        byteLength += separatorByteLength + entryByteLength;
        outboxEntries.push(outboxEntry);
        entries.push(entry);
      }
    }
    if (this.#entries.length === 0) this.#hasDroppedEntries = false;

    if (entries.length === 0) return null;
    return { content: { ...LOG_ENTRIES_SOURCE, entries }, outboxEntries };
  }

  /** Puts the batches back in front of the waiting entries, in their order */
  returnBatches(batches: readonly OutboxBatch[]) {
    this.#entries.unshift(...batches.flatMap((batch) => batch.outboxEntries));
  }
}
