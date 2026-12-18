import type { Logger, RelayActionRequest } from "@sam-monorepo/application";
import {
  ActionResult,
  ActionResultReason,
  CapabilityId,
  GAME_ACTIONS_CAPABILITY,
  RateLimiter,
  type ActionRequestContent,
  type ActionResultContent,
} from "@sam-monorepo/domain";
import {
  RELAY_INTERNAL_REQUEST_TOKEN_LIFETIME_MILLISECONDS,
  type RelayActionAnswerBody,
} from "@sam-monorepo/infrastructure";
import type { RelayMetrics } from "./metrics.js";
import type { ProgramSwitch } from "./programSwitch.js";
import { createRateLimiter, type Rate } from "./rateLimits.js";

/**
 * The action requests of one requester to one owner: 2 in each second, and
 * 5 at once (see "Limits" of the concept). The relay service is one
 * instance, thus the limit in its memory applies to all instances of the
 * app. The limit counts each request that reaches the relay service, also a
 * request without a runtime.
 */
const ACTION_REQUEST_RATE: Rate = { intervalMilliseconds: 500, burstSize: 5 };

/**
 * The relay service keeps the id of each request for this time. A copy of a
 * token arrives before the end of its lifetime, also with a clock of the
 * relay service that is behind the clock of the app.
 */
const REQUEST_ID_MEMORY_MILLISECONDS =
  2 * RELAY_INTERNAL_REQUEST_TOKEN_LIFETIME_MILLISECONDS;

/** The open connection of a runtime that can get an action request */
export interface ActionRuntime {
  readonly runtimeId: string;
  /** The start of the presence of the connection */
  readonly connectedAt: Date;
  readonly sendActionRequest: (content: ActionRequestContent) => void;
}

interface PendingActionRequest {
  readonly ownerCitizenId: string;
  readonly runtimeId: string;
  readonly finish: (answer: RelayActionAnswerBody) => void;
}

export interface ActionRequestBrokerOptions {
  readonly log: Logger;
  /** The log of the results without a waiting request, which a runtime can cause */
  readonly throttledLog: Logger;
  readonly metrics: RelayMetrics;
  readonly programSwitch: ProgramSwitch;
  /** The maximum time between the `action_request` and its result */
  readonly resultWaitMilliseconds: number;
  /**
   * The open connections of the owner with protocol 6 or higher and the
   * action rule of the capability on
   */
  readonly findActionRuntimes: (
    ownerCitizenId: string,
    capabilityId: CapabilityId.GameActions,
  ) => ActionRuntime[];
}

/** A second request with the same id, for example a copy of a token */
export class DuplicateActionRequestError extends Error {
  constructor() {
    super("The relay service had an action request with this id");
    this.name = "DuplicateActionRequestError";
  }
}

const toAnswer = (
  result: ActionResult,
  reason: string | null,
  runtimeId: string | null,
): RelayActionAnswerBody => ({ result, reason, runtime_id: runtimeId });

/**
 * The action requests of the app (see "Action lifecycle" of
 * `docs/architecture/remote-control-program/README.md`): the endpoint
 * `request_action` waits for the result of the runtime. The relay service
 * keeps the waiting requests in its memory: a restart answers them with
 * `expired`.
 */
export class ActionRequestBroker {
  readonly #options: ActionRequestBrokerOptions;
  /** The waiting requests by their `request_id` */
  readonly #pending = new Map<string, PendingActionRequest>();
  /** The time until which the relay service keeps each request id */
  readonly #knownRequestIds = new Map<string, number>();
  /** The limit of each requester and owner */
  readonly #rates = new Map<string, RateLimiter>();

  constructor(options: ActionRequestBrokerOptions) {
    this.#options = options;
  }

  /**
   * The program switch, the rate limit of the requester and the owner, then
   * the newest suitable connection of the owner: it gets the
   * `action_request`. Answers with the result of the runtime, or `expired`
   * after `resultWaitMilliseconds`.
   *
   * @throws DuplicateActionRequestError for a second request with the same id
   */
  request(request: RelayActionRequest): Promise<RelayActionAnswerBody> {
    const now = Date.now();
    if (this.#knownRequestIds.has(request.requestId))
      throw new DuplicateActionRequestError();
    this.#knownRequestIds.set(
      request.requestId,
      now + REQUEST_ID_MEMORY_MILLISECONDS,
    );

    const answer = this.#check(request, now);
    if (answer !== null) {
      this.#record(request, answer);
      return Promise.resolve(answer);
    }

    const runtime = this.#findNewestRuntime(request.ownerCitizenId);
    if (runtime === undefined) {
      const unavailable = toAnswer(
        ActionResult.Unavailable,
        ActionResultReason.NoRuntime,
        null,
      );
      this.#record(request, unavailable);
      return Promise.resolve(unavailable);
    }

    return this.#send(request, runtime);
  }

  /**
   * The `action_result` of a runtime. True when the result finished a
   * waiting request of the runtime. The runtime can send it on a new
   * connection, after a reconnect.
   */
  complete(
    ownerCitizenId: string,
    runtimeId: string,
    content: ActionResultContent,
  ) {
    const pending = this.#pending.get(content.request_id);
    if (
      pending === undefined ||
      pending.ownerCitizenId !== ownerCitizenId ||
      pending.runtimeId !== runtimeId
    ) {
      // A result after the end of the wait, or a defect of the runtime
      this.#options.metrics.ignoredActionResults.add(1);
      this.#options.throttledLog.info(
        "Ignored an action result without a waiting request",
        { citizenId: ownerCitizenId, runtimeId, requestId: content.request_id },
      );
      return false;
    }

    pending.finish(
      toAnswer(
        content.result,
        // A runtime sends no reason for `applied`
        content.result === ActionResult.Applied ? null : content.reason,
        runtimeId,
      ),
    );
    return true;
  }

  /** Forgets the old request ids and the idle limits, thus the maps stay small */
  removeIdle(now: number) {
    for (const [requestId, forgetAt] of this.#knownRequestIds)
      if (forgetAt <= now) this.#knownRequestIds.delete(requestId);
    for (const [key, limiter] of this.#rates)
      if (limiter.isIdle(now)) this.#rates.delete(key);
  }

  /**
   * At the close of the relay service: answers each waiting request with
   * `expired`. The runtime can still apply the action.
   */
  close() {
    for (const pending of [...this.#pending.values()])
      pending.finish(
        toAnswer(
          ActionResult.Expired,
          ActionResultReason.NoResult,
          pending.runtimeId,
        ),
      );
  }

  /** The answer of the checks of the relay service, or null */
  #check(request: RelayActionRequest, now: number) {
    if (this.#options.programSwitch.isTurnedOff())
      return toAnswer(
        ActionResult.Refused,
        ActionResultReason.ProgramTurnedOff,
        null,
      );

    const key = JSON.stringify([
      request.requesterCitizenId,
      request.ownerCitizenId,
    ]);
    let limiter = this.#rates.get(key);
    if (limiter === undefined) {
      limiter = createRateLimiter(ACTION_REQUEST_RATE);
      this.#rates.set(key, limiter);
    }
    if (!limiter.tryTake(now))
      return toAnswer(
        ActionResult.Refused,
        ActionResultReason.TooManyRequests,
        null,
      );

    return null;
  }

  /** The newest presence, when the owner has several suitable runtimes */
  #findNewestRuntime(ownerCitizenId: string) {
    return this.#options
      .findActionRuntimes(ownerCitizenId, CapabilityId.GameActions)
      .reduce<ActionRuntime | undefined>(
        (newest, runtime) =>
          newest === undefined ||
          runtime.connectedAt.getTime() > newest.connectedAt.getTime()
            ? runtime
            : newest,
        undefined,
      );
  }

  #send(request: RelayActionRequest, runtime: ActionRuntime) {
    const { promise, resolve } = Promise.withResolvers<RelayActionAnswerBody>();
    const timer = setTimeout(() => {
      finish(
        toAnswer(
          ActionResult.Expired,
          ActionResultReason.NoResult,
          runtime.runtimeId,
        ),
      );
    }, this.#options.resultWaitMilliseconds);
    const finish = (answer: RelayActionAnswerBody) => {
      clearTimeout(timer);
      this.#pending.delete(request.requestId);
      this.#record(request, answer);
      resolve(answer);
    };

    this.#pending.set(request.requestId, {
      ownerCitizenId: request.ownerCitizenId,
      runtimeId: runtime.runtimeId,
      finish,
    });
    runtime.sendActionRequest({
      request_id: request.requestId,
      capability_id: CapabilityId.GameActions,
      capability_version: GAME_ACTIONS_CAPABILITY.version,
      action_name: request.actionName,
      hold_milliseconds: request.holdMilliseconds,
      time_to_live_milliseconds: GAME_ACTIONS_CAPABILITY.timeToLiveMilliseconds,
    });

    return promise;
  }

  #record(request: RelayActionRequest, answer: RelayActionAnswerBody) {
    this.#options.metrics.actionRequests.add(1, { result: answer.result });
    this.#options.log.info("Completed an action request", {
      requestId: request.requestId,
      citizenId: request.ownerCitizenId,
      requesterCitizenId: request.requesterCitizenId,
      runtimeId: answer.runtime_id,
      actionName: request.actionName,
      result: answer.result,
      reason: answer.reason,
    });
  }
}
