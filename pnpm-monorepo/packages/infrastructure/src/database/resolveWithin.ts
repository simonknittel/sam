/**
 * Gives the value of the promise, or the fallback when the promise does not
 * settle within the time. A rejection of the promise goes to the caller.
 */
export const resolveWithin = async <Value>(
  promise: Promise<Value>,
  timeoutMilliseconds: number,
  fallback: Value,
): Promise<Value> => {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<Value>((resolve) => {
        timeout = setTimeout(() => resolve(fallback), timeoutMilliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
};
