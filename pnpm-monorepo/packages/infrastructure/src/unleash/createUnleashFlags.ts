import type { Logger } from "@sam-monorepo/application";
import { InMemStorageProvider, Unleash, UnleashEvents } from "unleash-client";
import { resolveWithin } from "../hosting/resolveWithin.js";
import { describeError } from "../logging/createJsonLogger.js";

/** The maximum time of one request to Unleash */
const UNLEASH_REQUEST_TIMEOUT_MILLISECONDS = 5_000;

export interface UnleashFlagsOptions {
  /** Without the URL or the token, all flags are off */
  readonly url: string | undefined;
  readonly token: string | undefined;
  readonly appName: string;
  /** A change of a flag reaches the host within this time */
  readonly refreshIntervalMilliseconds: number;
  readonly log: Logger;
}

export interface UnleashFlags {
  /** False until Unleash answers */
  readonly isEnabled: (flag: string) => boolean;
  /**
   * Calls the listener after the first answer and after each change of the
   * flags. Returns the function that ends the subscription.
   */
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Resolves with true after the first answer of Unleash, or with false
   * after the time limit. Without Unleash, it resolves with true.
   */
  readonly waitUntilReady: (timeoutMilliseconds: number) => Promise<boolean>;
  readonly close: () => void;
}

const flagsWithoutUnleash: UnleashFlags = {
  isEnabled: () => false,
  subscribe: () => () => {},
  waitUntilReady: async () => true,
  close: () => {},
};

/**
 * The flags from the Unleash client of Node.js. The client polls them and
 * keeps them in memory, thus each read is synchronous. When Unleash cannot be
 * reached, the client keeps the last known values.
 */
export const createUnleashFlags = ({
  url,
  token,
  appName,
  refreshIntervalMilliseconds,
  log,
}: UnleashFlagsOptions): UnleashFlags => {
  if (!url || !token) return flagsWithoutUnleash;

  const listeners = new Set<() => void>();
  const ready = Promise.withResolvers<void>();
  let isReady = false;

  const unleash = new Unleash({
    url,
    appName,
    customHeaders: { Authorization: token },
    refreshInterval: refreshIntervalMilliseconds,
    timeout: UNLEASH_REQUEST_TIMEOUT_MILLISECONDS,
    // The default writes a backup file. The images have no writable folder for it.
    storageProvider: new InMemStorageProvider(),
  });

  const notify = () => {
    // The client emits the first "changed" before "ready", and gives only the fallback before "ready"
    if (!isReady) return;

    for (const listener of listeners) listener();
  };

  unleash.on(UnleashEvents.Ready, () => {
    isReady = true;
    notify();
    ready.resolve();
  });
  unleash.on(UnleashEvents.Changed, notify);
  unleash.on(UnleashEvents.Error, (error: unknown) => {
    log.warn("The Unleash client failed", { error: describeError(error) });
  });
  unleash.on(UnleashEvents.Warn, (message: unknown) => {
    log.warn("The Unleash client sent a warning", {
      warning: String(message),
    });
  });

  return {
    // The client adds the app name to the context of each flag
    isEnabled: (flag) => isReady && unleash.isEnabled(flag),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    waitUntilReady: (timeoutMilliseconds) =>
      resolveWithin(
        ready.promise.then(() => true),
        timeoutMilliseconds,
        false,
      ),
    close: () => {
      listeners.clear();
      unleash.destroy();
    },
  };
};
