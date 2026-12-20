/** One waiting item with the form that goes into the event */
export interface PreparedItem<Waiting, Delivered> {
  readonly waiting: Waiting;
  readonly delivered: Delivered;
}

export interface EventBatches<Waiting, Delivered> {
  /** Each batch is the items of one event, in the order of the input */
  readonly batches: readonly (readonly PreparedItem<Waiting, Delivered>[])[];
  /** The items that are larger than the limit alone */
  readonly tooLargeItems: readonly Waiting[];
}

export interface EventBatchOptions<Waiting, Delivered> {
  readonly toDelivered: (waiting: Waiting) => Delivered;
  /**
   * The bytes of the JSON of a payload with an empty array of items, and
   * with the largest values of its other fields
   */
  readonly emptyPayloadBytes: number;
  readonly maximumItemsPerEvent: number;
  readonly maximumPayloadBytes: number;
}

/** The bytes of the JSON in UTF-8 */
export const getJsonByteLength = (value: unknown) =>
  Buffer.byteLength(JSON.stringify(value), "utf8");

/**
 * Splits the waiting items of one viewer into the items of events. The JSON
 * of each payload has a maximum of `maximumPayloadBytes` bytes in UTF-8, and
 * a maximum of `maximumItemsPerEvent` items in all its arrays.
 */
export const splitIntoEventBatches = <Waiting, Delivered>(
  waitingItems: readonly Waiting[],
  {
    toDelivered,
    emptyPayloadBytes,
    maximumItemsPerEvent,
    maximumPayloadBytes,
  }: EventBatchOptions<Waiting, Delivered>,
): EventBatches<Waiting, Delivered> => {
  const batches: PreparedItem<Waiting, Delivered>[][] = [];
  const tooLargeItems: Waiting[] = [];
  let batch: PreparedItem<Waiting, Delivered>[] = [];
  let batchBytes = emptyPayloadBytes;

  for (const waiting of waitingItems) {
    const delivered = toDelivered(waiting);
    const itemBytes = getJsonByteLength(delivered);
    if (emptyPayloadBytes + itemBytes > maximumPayloadBytes) {
      tooLargeItems.push(waiting);
      continue;
    }

    // The comma between two items of the array
    const separatorBytes = batch.length > 0 ? 1 : 0;
    if (
      batch.length >= maximumItemsPerEvent ||
      batchBytes + separatorBytes + itemBytes > maximumPayloadBytes
    ) {
      batches.push(batch);
      batch = [];
      batchBytes = emptyPayloadBytes;
    }

    batchBytes += (batch.length > 0 ? 1 : 0) + itemBytes;
    batch.push({ waiting, delivered });
  }
  if (batch.length > 0) batches.push(batch);

  return { batches, tooLargeItems };
};
