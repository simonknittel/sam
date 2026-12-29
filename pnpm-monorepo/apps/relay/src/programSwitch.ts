import type { Logger } from "@sam-monorepo/application";
import { KillSwitchUnleashFlag } from "@sam-monorepo/domain";
import { createUnleashFlags } from "@sam-monorepo/infrastructure";

/**
 * The switch of the organization: the Unleash flag
 * `DisableRemoteControlProgram` (see "Switches" of
 * `docs/architecture/remote-control-program/README.md`). The relay service gives it to
 * the use cases (the port `isRemoteControlProgramTurnedOff`), and closes all
 * connections when the program turns off.
 */
export interface ProgramSwitch {
  /** False until Unleash answers */
  readonly isTurnedOff: () => boolean;
  /**
   * Calls the listener after each change of the switch. Returns the function
   * that ends the subscription.
   */
  readonly subscribe: (listener: (isTurnedOff: boolean) => void) => () => void;
  readonly close: () => void;
}

export interface SettableProgramSwitch extends ProgramSwitch {
  /**
   * Changes the switch, and calls the listeners when it changed
   *
   * @returns false when the switch did not change
   */
  readonly set: (isTurnedOff: boolean) => boolean;
}

/**
 * The switch in memory, with the program on at the start: for the Unleash
 * client and the tests
 */
export const createProgramSwitch = (): SettableProgramSwitch => {
  const listeners = new Set<(isTurnedOff: boolean) => void>();
  let isTurnedOff = false;

  return {
    isTurnedOff: () => isTurnedOff,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (nextIsTurnedOff) => {
      if (nextIsTurnedOff === isTurnedOff) return false;

      isTurnedOff = nextIsTurnedOff;
      for (const listener of listeners) listener(isTurnedOff);
      return true;
    },
    close: () => listeners.clear(),
  };
};

interface UnleashProgramSwitchOptions {
  /** Without the URL or the token, the program is always on */
  readonly url: string | undefined;
  readonly token: string | undefined;
  /** The Playwright stack gives each worker its own app name */
  readonly appName: string;
  /** A change of the flag reaches the runtimes within this time */
  readonly refreshIntervalMilliseconds: number;
  readonly log: Logger;
}

export interface UnleashProgramSwitch extends ProgramSwitch {
  /**
   * Resolves with true after the first answer of Unleash, or with false
   * after the time limit
   */
  readonly waitUntilReady: (timeoutMilliseconds: number) => Promise<boolean>;
}

/**
 * The switch from the Unleash flag. The flag is a kill switch: until the first
 * answer of Unleash the program is on, and when Unleash cannot be reached, the
 * last known value stays, like in the app.
 */
export const createUnleashProgramSwitch = (
  options: UnleashProgramSwitchOptions,
): UnleashProgramSwitch => {
  const programSwitch = createProgramSwitch();
  const flags = createUnleashFlags(options);

  flags.subscribe(() => {
    const isTurnedOff = flags.isEnabled(
      KillSwitchUnleashFlag.DisableRemoteControlProgram,
    );
    if (!programSwitch.set(isTurnedOff)) return;

    options.log.info("The switch of the Remote Control Program changed", {
      isProgramTurnedOff: isTurnedOff,
    });
  });

  return {
    isTurnedOff: programSwitch.isTurnedOff,
    subscribe: programSwitch.subscribe,
    close: () => {
      programSwitch.close();
      flags.close();
    },
    waitUntilReady: flags.waitUntilReady,
  };
};
