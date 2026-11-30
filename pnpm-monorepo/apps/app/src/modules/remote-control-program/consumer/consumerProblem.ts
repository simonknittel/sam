import { TRPCClientError } from "@trpc/client";

/** Why a consumer client cannot read the data of the relay now */
export enum ConsumerProblem {
  /**
   * A request failed, for example without a network. The consumer tries
   * again at its next request.
   */
  RequestFailed = "request_failed",
  /**
   * The viewer has the maximum number of open consumers of a capability
   * (see `MAXIMUM_WATCH_LEASES_PER_VIEWER`), for example many open tabs. The
   * relay sends no new data to this consumer: it reads the data at its
   * intervals.
   */
  TooManyConsumers = "too_many_consumers",
  /**
   * The viewer cannot read the data: no citizen, no
   * `remoteControlProgram;use` or no permission of the consumer (for example
   * `logAnalyzer;read`), the program is off, or an admin assumes the user
   */
  Forbidden = "forbidden",
  /** The session of the browser ended: the user must log in again */
  SessionExpired = "session_expired",
}

const PROBLEM_SEVERITY: Record<ConsumerProblem, number> = {
  [ConsumerProblem.RequestFailed]: 0,
  [ConsumerProblem.TooManyConsumers]: 1,
  [ConsumerProblem.Forbidden]: 2,
  [ConsumerProblem.SessionExpired]: 3,
};

/** The state of a consumer shows the most severe problem */
export const getMostSevereProblem = (problems: Iterable<ConsumerProblem>) => {
  let mostSevereProblem: ConsumerProblem | null = null;
  for (const problem of problems)
    if (
      mostSevereProblem === null ||
      PROBLEM_SEVERITY[problem] > PROBLEM_SEVERITY[mostSevereProblem]
    )
      mostSevereProblem = problem;

  return mostSevereProblem;
};

/** The viewer cannot read the data of the other owners */
export const isAccessProblem = (problem: ConsumerProblem | null | undefined) =>
  problem === ConsumerProblem.Forbidden ||
  problem === ConsumerProblem.SessionExpired;

/** The problem of a request to the app that failed */
export const toConsumerProblem = (error: unknown) => {
  if (error instanceof TRPCClientError) {
    const code: unknown = (error.data as { code?: unknown } | undefined)?.code;
    if (code === "UNAUTHORIZED") return ConsumerProblem.SessionExpired;
    if (code === "FORBIDDEN") return ConsumerProblem.Forbidden;
    if (code === "CONFLICT") return ConsumerProblem.TooManyConsumers;
  }

  return ConsumerProblem.RequestFailed;
};
