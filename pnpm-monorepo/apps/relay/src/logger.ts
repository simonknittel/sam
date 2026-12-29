import type { LogArguments, Logger } from "@sam-monorepo/application";
import { createRateLimiter, type Rate } from "./rateLimits.js";

/**
 * The errors that can repeat with each message or each check, for example
 * of the live lanes: 5 records at once, then 2 in each minute
 */
export const ERROR_LOG_RATE: Rate = {
  intervalMilliseconds: 30_000,
  burstSize: 5,
};

/**
 * Bounds the log records that clients without a valid token can cause, for
 * example with many refused connections. Above the rate, the records go
 * away, and the next record tells their count (`droppedRecordCount`).
 */
export const createThrottledLogger = (log: Logger, rate: Rate): Logger => {
  const rateLimiter = createRateLimiter(rate);
  let droppedRecordCount = 0;

  const createLogLevel =
    (write: Logger[keyof Logger]) =>
    (message: string, args: LogArguments = {}) => {
      if (!rateLimiter.tryTake(Date.now())) {
        droppedRecordCount += 1;
        return;
      }

      write(
        message,
        droppedRecordCount > 0 ? { ...args, droppedRecordCount } : args,
      );
      droppedRecordCount = 0;
    };

  return {
    info: createLogLevel(log.info),
    warn: createLogLevel(log.warn),
    error: createLogLevel(log.error),
  };
};
