/** One point of the graph of the wallet balance */
export interface WalletBalancePoint {
  readonly time: Date;
  /** In aUEC */
  readonly balance: number;
}

/**
 * A graph of approximately 1,000 pixels shows no more points. The limit also
 * bounds the size of a response.
 */
const MAXIMUM_WALLET_BALANCE_POINTS = 2_000;

/** The points that a bucket keeps: the first, the last, the minimum and the maximum */
const POINTS_PER_BUCKET = 4;

/** The kept points of one bucket, in the order of the bucket */
const getKeptPoints = (bucket: readonly WalletBalancePoint[]) => {
  let minimumPoint = bucket.at(0);
  let maximumPoint = bucket.at(0);
  for (const point of bucket) {
    if (minimumPoint && point.balance < minimumPoint.balance)
      minimumPoint = point;
    if (maximumPoint && point.balance > maximumPoint.balance)
      maximumPoint = point;
  }

  return bucket.filter(
    (point, index) =>
      index === 0 ||
      index === bucket.length - 1 ||
      point === minimumPoint ||
      point === maximumPoint,
  );
};

/**
 * Reduces a long series of points, sorted by the time, for the graph. Above
 * the limit, it divides the time from the first to the last point into
 * buckets of the same length, and keeps the first, the last, the minimum and
 * the maximum point of each bucket. Thus the graph keeps each peak and each
 * low. Up to the limit, the points stay the same.
 */
export const reduceWalletBalancePoints = (
  points: readonly WalletBalancePoint[],
  maximumPoints = MAXIMUM_WALLET_BALANCE_POINTS,
): WalletBalancePoint[] => {
  const firstPoint = points.at(0);
  const lastPoint = points.at(-1);
  if (points.length <= maximumPoints || !firstPoint || !lastPoint)
    return [...points];

  const bucketCount = Math.max(
    1,
    Math.floor(maximumPoints / POINTS_PER_BUCKET),
  );
  const firstTime = firstPoint.time.getTime();
  const bucketLength = (lastPoint.time.getTime() - firstTime) / bucketCount;

  const buckets: WalletBalancePoint[][] = [];
  let currentBucketIndex: number | null = null;
  for (const point of points) {
    const bucketIndex =
      bucketLength === 0
        ? 0
        : Math.min(
            bucketCount - 1,
            Math.floor((point.time.getTime() - firstTime) / bucketLength),
          );
    if (bucketIndex !== currentBucketIndex) {
      buckets.push([]);
      currentBucketIndex = bucketIndex;
    }
    buckets.at(-1)?.push(point);
  }

  return buckets.flatMap(getKeptPoints);
};
