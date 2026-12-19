import { setImmediate } from "node:timers/promises";

/** The work without a pause. The relay then handles its other connections. */
const MAXIMUM_WORK_MILLISECONDS = 10;

/**
 * For a long loop without input and output: call and await the result before
 * each step. It gives the event loop a turn after each 10 ms of work.
 */
export const createEventLoopPause = () => {
  let resumedAt = performance.now();

  return async () => {
    if (performance.now() - resumedAt < MAXIMUM_WORK_MILLISECONDS) return;

    await setImmediate();
    resumedAt = performance.now();
  };
};
