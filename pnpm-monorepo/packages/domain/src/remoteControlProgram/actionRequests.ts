import { GAME_ACTIONS_CAPABILITY } from "./catalog.js";
import { getGameAction } from "./gameActions.js";

/**
 * The rules of the action requests of the relay (see "Action lifecycle" and
 * "Action log" of `docs/architecture/remote-control-program/README.md`). The
 * messages of the protocol are in `protocol.ts`.
 */

/** Who sent an action request (decision 9) */
export enum ActionRequesterKind {
  /** A person in the app */
  Person = "person",
  /** An AI agent (an MCP client) of the citizen */
  AiAgent = "ai_agent",
}

/**
 * The known reasons of a result other than `applied` (`reason` of the action
 * log and of `action_result`). A runtime can send other reasons that match
 * `actionResultReasonSchema`, for example `status_<n>` for a status of the
 * game without a name, or `grpc_status_<n>` for a gRPC status of the call of
 * the desktop companion. The values are immutable data: the action log stores
 * them.
 */
export enum ActionResultReason {
  // The relay (the app and the relay service)
  /** `refused`: the Unleash flag `DisableRemoteControlProgram` is on */
  ProgramTurnedOff = "program_turned_off",
  /** `refused`: the requester has no `remoteControlProgram;use` */
  PermissionMissing = "permission_missing",
  /**
   * `refused`: the requester is not the owner, and no valid grant of the
   * owner with the operation `request` names the requester
   */
  NoValidGrant = "no_valid_grant",
  /**
   * `refused`: the requester sent too many requests to the owner. The
   * desktop companion also sends it when too many requests wait for the game.
   */
  TooManyRequests = "too_many_requests",
  /**
   * `unavailable`: no runtime of the owner is online with the action rule of
   * the capability on
   */
  NoRuntime = "no_runtime",
  /** `unavailable`: the app has no relay service, or cannot reach it */
  RelayUnavailable = "relay_unavailable",
  /** `expired`: the runtime sent no result within `ACTION_RESULT_WAIT_MILLISECONDS` */
  NoResult = "no_result",

  // The runtime
  /** `refused`: the local access layer: the switch of the actions is off */
  ActionsOff = "actions_off",
  /** @deprecated No supported runtime sends it. Stored rows of the action log can have it. */
  NotInCatalog = "not_in_catalog",
  /** `failed`: the runtime has no connection to the Game Telemetry */
  GameNotConnected = "game_not_connected",
  /** `failed`: the game refused the passphrase of the runtime */
  PassphraseWrong = "passphrase_wrong",
  /** `failed`: the Game Telemetry or its actions are off in the game */
  GameTelemetryOff = "game_telemetry_off",
  /** `failed`: the desktop companion has no passphrase of the game */
  PassphraseMissing = "passphrase_missing",
  /** `expired`: the time to live ended before the runtime could apply it */
  TimeToLiveEnded = "time_to_live_ended",
  /** `failed`: the game did not answer the call in time */
  GameNotAnswered = "game_not_answered",
  /** `failed`: the answer of the game was not valid */
  ResponseNotValid = "response_not_valid",

  // The status of `TriggerGameAction` (see `grpc-interface.md`)
  /** `failed`: status 2 */
  UnknownAction = "unknown_action",
  /** `failed`: status 3, for example an emote in a pilot seat */
  ActionMapInactive = "action_map_inactive",
  /** `failed`: status 4, the same action again within approximately 200 ms */
  RateLimited = "rate_limited",
  /** `failed`: status 5 */
  Failed = "failed",
  /** `failed`: status 6, a hold time for an action that is not holdable */
  HoldNotAllowed = "hold_not_allowed",
  /** `failed`: status 7 */
  Filtered = "filtered",
}

/**
 * The relay waits this time after the end of the time to live for the
 * result of the runtime: the network to the runtime and back, and the call
 * of the game. Then the result is `expired` (`no_result`).
 */
export const ACTION_RESULT_GRACE_MILLISECONDS = 2_000;

/**
 * The maximum time between the `action_request` and its result. The relay
 * service ignores a later result.
 */
export const ACTION_RESULT_WAIT_MILLISECONDS =
  GAME_ACTIONS_CAPABILITY.timeToLiveMilliseconds +
  ACTION_RESULT_GRACE_MILLISECONDS;

/**
 * A hold time only for a holdable action. The schema of the request checks
 * the range of the hold time.
 */
export const isHoldTimeAllowed = (
  actionName: string,
  holdMilliseconds: number | null,
) => holdMilliseconds === null || getGameAction(actionName)?.holdable === true;
