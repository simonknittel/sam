import type { Logger } from "@sam-monorepo/application";

export interface PendingWork {
  /** Gives the same promise back */
  readonly track: <Result>(work: Promise<Result>) => Promise<Result>;
  /** Starts work that the response does not wait for */
  readonly start: (work: () => Promise<void>) => void;
  /** Settles after the end of all work */
  readonly waitForAll: () => Promise<void>;
}

/**
 * The running use cases, and the audit events and the notifications that they
 * start. The process waits for them before it stops. The end of the
 * connections is not sufficient: a use case continues after its caller closed
 * the connection.
 */
export const createPendingWork = (log: Logger): PendingWork => {
  const pending = new Set<Promise<unknown>>();

  const track: PendingWork["track"] = (work) => {
    const settled = work.then(
      () => undefined,
      () => undefined,
    );
    pending.add(settled);
    void settled.then(() => pending.delete(settled));

    return work;
  };

  return {
    track,
    start: (work) => {
      void track(
        work().catch((error: unknown) => {
          log.error("Work after a response failed", { error });
        }),
      );
    },
    waitForAll: async () => {
      // Work can start other work
      while (pending.size > 0) await Promise.all(pending);
    },
  };
};
