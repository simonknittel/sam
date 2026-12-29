import type { Logger } from "@sam-monorepo/application";
import * as z from "zod";

/**
 * Below the 10 seconds of `docker stop` before it kills the process. Thus the
 * process exits itself, also when a step of the controlled stop does not end.
 */
const SHUTDOWN_TIMEOUT_MILLISECONDS = 9_000;

export interface HostProcess {
  /** For the log messages, for example "relay service" */
  readonly name: string;
  readonly log: Logger;
}

/**
 * The logs get each error as a JSON line without personal data
 * (`describeError()`)
 */
export const exitOnUnhandledErrors = ({ name, log }: HostProcess) => {
  process.on("uncaughtException", (error) => {
    log.error(`An uncaught error stopped the ${name}`, { error });
    process.exit(1);
  });
  process.on("unhandledRejection", (reason) => {
    log.error(`An unhandled rejection stopped the ${name}`, { error: reason });
    process.exit(1);
  });
};

/** Ends the process when the environment is not valid */
export const readEnvironmentOrExit = <Environment>(
  { name, log }: HostProcess,
  parseEnvironment: (environment: NodeJS.ProcessEnv) => Environment,
): Environment => {
  try {
    return parseEnvironment(process.env);
  } catch (error) {
    // The issues name the variables, not their values
    log.error(`The environment of the ${name} is not valid`, {
      issues:
        error instanceof z.ZodError
          ? error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            }))
          : [],
    });
    process.exit(1);
  }
};

/** Runs the controlled stop at `SIGTERM` and `SIGINT`, and ends the process */
export const stopOnSignal = (
  { name, log }: HostProcess,
  stop: () => Promise<void>,
) => {
  let isStopping = false;

  const handleSignal = async (signal: NodeJS.Signals) => {
    if (isStopping) return;
    isStopping = true;
    log.info(`The ${name} stops`, { signal });
    setTimeout(() => {
      log.error(`The controlled close of the ${name} took too long`);
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MILLISECONDS).unref();

    try {
      await stop();
      log.info(`The ${name} stopped`);
      process.exit(0);
    } catch (error) {
      log.error(`The controlled close of the ${name} failed`, { error });
      process.exit(1);
    }
  };

  process.once("SIGTERM", (signal) => void handleSignal(signal));
  process.once("SIGINT", (signal) => void handleSignal(signal));
};
