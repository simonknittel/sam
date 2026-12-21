import { RELAY_LIMITS } from "@sam-monorepo/domain";

/**
 * The numbers of the channel client of the browser runtime. The limits of the
 * relay service are in `RELAY_LIMITS`, and the limits that all runtimes share
 * are in `RUNTIME_LIMITS` of the catalog.
 */
export const CHANNEL_CLIENT_LIMITS = {
  /**
   * The entries that wait for the upload or for their `ack`: 100 full
   * batches, which the client sends in approximately 100 seconds. This is
   * sufficient for a request for older entries (for example 5,000 entries)
   * together with the live entries. 10,000 entries of `log_entries` use some
   * megabytes, and approximately 20 MB when each line has the maximum length
   * of 1,000 characters.
   */
  maximumQueuedEntries: 10_000,
  /**
   * The batches of one capability that the client sends without the minimum
   * interval, for example after a hidden browser tab delayed its timers. One
   * batch less than the relay accepts: the network can make two batches
   * arrive closer together than the client sent them.
   */
  uploadBurstBatches: RELAY_LIMITS.uploadBurstBatches - 1,
  /**
   * The `feed_entry_keys_request`s that the client sends without the
   * interval of the relay. One request less than the relay accepts, for the
   * same reason as `uploadBurstBatches`.
   */
  feedEntryKeyRequestBurstSize: RELAY_LIMITS.feedEntryKeyRequestBurstSize - 1,
  /**
   * The `announce` messages that the client sends without the interval of the
   * relay. One message less than the relay accepts, for the same reason as
   * `uploadBurstBatches`.
   */
  announceBurstSize: RELAY_LIMITS.announceBurstSize - 1,
} as const;
