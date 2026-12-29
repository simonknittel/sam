import type { Logger } from "@sam-monorepo/application";

export interface BackgroundWork {
  /** Starts the work. The response does not wait for it. */
  readonly start: (work: () => Promise<void>) => void;
  /** Settles after the end of all work that started */
  readonly waitForAll: () => Promise<void>;
}

/**
 * The audit events and the notifications of a request. The process waits for
 * them before it stops.
 */
export const createBackgroundWork = (log: Logger): BackgroundWork => {
  const running = new Set<Promise<void>>();

  return {
    start: (work) => {
      const promise = work()
        .catch((error: unknown) => {
          log.error("Work after a response failed", { error });
        })
        .finally(() => running.delete(promise));
      running.add(promise);
    },
    waitForAll: async () => {
      // Work can start other work
      while (running.size > 0) await Promise.all(running);
    },
  };
};
