import {
  actionRequestContentSchema,
  ActionRequesterKind,
  ActionResult,
  ActionResultReason,
  ACTIVE_CITIZEN_WHERE,
  AuditEventType,
  canRequestGameAction,
  CapabilityId,
  GAME_ACTIONS_CAPABILITY,
  gameActionNameSchema,
  isActionRuleOn,
  isHoldTimeAllowed,
  ReadAccessRefusal,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext, RelayActionAnswer } from "../../context.js";
import { ConflictError, NotFoundError, ValidationError } from "../../errors.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { loadRequestAccessOfViewer } from "../access/loadReadAccess.js";
import { requireRemoteControlProgramCitizen } from "../access/remoteControlProgramPermissions.js";
import { OWN_RUNTIME_SELECT, toOwnRuntime } from "../runtimes/ownRuntime.js";
import {
  ACTION_REQUEST_ENTRY_SELECT,
  toActionRequestEntry,
  type ActionRequestEntry,
} from "./actionRequestEntry.js";
import { ActionRequestErrorMessage } from "./actionRequestErrors.js";

export const requestGameActionInputSchema = z.object({
  owner_citizen_id: idSchema.describe(
    "The citizen whose game applies the action: the own citizen, or a citizen whose grant for actions names the requester",
  ),
  action_name: gameActionNameSchema.describe(
    "One action of the Game Telemetry of the game, for example v_lights_on. A citizen with a grant for actions can request only the actions that the grant names.",
  ),
  hold_milliseconds: actionRequestContentSchema.shape.hold_milliseconds
    .default(null)
    .describe(
      "The hold time of a holdable action in milliseconds. Null: no hold time.",
    ),
});

export type RequestGameActionInput = z.output<
  typeof requestGameActionInputSchema
>;

export interface RequestGameActionOptions {
  /**
   * The action log and the audit event record it (decision 9). The app sends
   * `person`, an MCP tool `ai_agent`.
   */
  readonly requesterKind?: ActionRequesterKind;
}

const REFUSAL_REASONS: Readonly<Record<ReadAccessRefusal, ActionResultReason>> =
  {
    [ReadAccessRefusal.ProgramTurnedOff]: ActionResultReason.ProgramTurnedOff,
    [ReadAccessRefusal.RemoteControlProgramPermissionMissing]:
      ActionResultReason.PermissionMissing,
    [ReadAccessRefusal.NoValidGrant]: ActionResultReason.NoValidGrant,
  };

/**
 * The limit of the rows of the action log for each requester and owner. The
 * relay service has its own rate limit (2 each second, a burst of 5), but
 * the app refuses some requests before the relay service, for example
 * without a grant, and writes a row and an audit event for each. This limit
 * keeps a requester from filling the action log and the audit log of an
 * owner: a request over it gets an error, and no row.
 */
export const ACTION_LOG_RATE_LIMIT = {
  windowMilliseconds: 10_000,
  maximumRequests: 20,
} as const;

const isOverActionLogRateLimit = async (
  context: ApplicationContext,
  requesterCitizenId: string,
  ownerCitizenId: string,
) => {
  const count = await context.prisma.remoteControlProgramActionRequest.count({
    where: {
      requesterId: requesterCitizenId,
      ownerId: ownerCitizenId,
      requestedAt: {
        gt: new Date(
          context.now().getTime() - ACTION_LOG_RATE_LIMIT.windowMilliseconds,
        ),
      },
    },
  });
  return count >= ACTION_LOG_RATE_LIMIT.maximumRequests;
};

const toRelayAnswer = (
  result: ActionResult,
  reason: ActionResultReason,
): RelayActionAnswer => ({ result, reason, runtimeId: null });

/**
 * The fast answer `unavailable` of the app: no runtime of the owner is online
 * with its action rule on. The relay service checks the open connections
 * again.
 */
const hasRuntimeWithActionRuleOn = async (
  context: ApplicationContext,
  ownerCitizenId: string,
) => {
  const now = context.now();
  const runtimes = await context.prisma.remoteControlProgramRuntime.findMany({
    where: { ownerId: ownerCitizenId, leaseExpiresAt: { gt: now } },
    select: OWN_RUNTIME_SELECT,
  });

  return runtimes.some((row) => {
    const { announcement } = toOwnRuntime(row, now);
    return (
      announcement !== null &&
      isActionRuleOn(announcement, CapabilityId.GameActions)
    );
  });
};

/**
 * The checks of the remote access layer, then the request through the relay
 * service. A failure of the relay service is the result `unavailable`.
 */
const getRelayAnswer = async (
  context: ApplicationContext,
  actor: Actor,
  requesterCitizenId: string,
  requestId: string,
  input: RequestGameActionInput,
): Promise<RelayActionAnswer> => {
  const { accessByOwnerCitizenId } = await loadRequestAccessOfViewer(
    context,
    actor,
    {
      capabilityId: CapabilityId.GameActions,
      ownerCitizenIds: [input.owner_citizen_id],
    },
  );
  const access = accessByOwnerCitizenId.get(input.owner_citizen_id);
  if (!access) throw new Error("The access to the owner is missing");
  if (!access.isGranted)
    return toRelayAnswer(ActionResult.Refused, REFUSAL_REASONS[access.refusal]);
  // The grants for actions of the owner name the actions (decision 67)
  if (!canRequestGameAction(access, input.action_name))
    return toRelayAnswer(ActionResult.Refused, ActionResultReason.NoValidGrant);

  // For example a preview deployment
  const { relay } = context;
  if (relay === null)
    return toRelayAnswer(
      ActionResult.Unavailable,
      ActionResultReason.RelayUnavailable,
    );

  if (!(await hasRuntimeWithActionRuleOn(context, input.owner_citizen_id)))
    return toRelayAnswer(
      ActionResult.Unavailable,
      ActionResultReason.NoRuntime,
    );

  try {
    return await relay.requestAction({
      requestId,
      ownerCitizenId: input.owner_citizen_id,
      requesterCitizenId,
      actionName: input.action_name,
      holdMilliseconds: input.hold_milliseconds,
    });
  } catch (error) {
    context.log.error("The relay service did not answer an action request", {
      requestId,
      error,
    });
    return toRelayAnswer(
      ActionResult.Unavailable,
      ActionResultReason.RelayUnavailable,
    );
  }
};

/**
 * Requests one game action of the Game Telemetry of the owner (see "Action
 * lifecycle" of `docs/architecture/remote-control-program/README.md`). The
 * actor is the requester: the owner, or a citizen with a valid grant of the
 * owner with the operation `request` on `game_actions` that names the action
 * (decision 67). Admin mode replaces `remoteControlProgram;use`, but never a
 * grant (decision 4).
 *
 * The checks give a result instead of an error: the Unleash flag, the
 * permission and the grant (also a grant without the action) give
 * `refused`, no relay service or no runtime of the owner with the action rule
 * on gives `unavailable`. Else the relay service applies its rate limit for each requester and owner,
 * sends the request to one runtime of the owner and waits for the result (a
 * maximum of `ACTION_RESULT_WAIT_MILLISECONDS`). Each request, also a refused
 * one, gets one row in the action log and the audit event
 * `REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED`.
 *
 * @throws ForbiddenError without a citizen, or for an admin who assumes the
 * user (`RemoteControlProgramErrorMessage`)
 * @throws ValidationError with a hold time for an action that is not
 * holdable (`ActionRequestErrorMessage.HoldTimeNotAllowed`)
 * @throws NotFoundError when the owner does not exist or is deleted
 * (`ActionRequestErrorMessage.OwnerNotFound`)
 * @throws ConflictError when the requester is over `ACTION_LOG_RATE_LIMIT`
 * (`ActionRequestErrorMessage.TooManyRequests`)
 */
export const requestGameAction = (
  context: ApplicationContext,
  actor: Actor,
  input: RequestGameActionInput,
  { requesterKind = ActionRequesterKind.Person }: RequestGameActionOptions = {},
): Promise<ActionRequestEntry> =>
  withSpan(context, "requestGameAction", async () => {
    const requester = requireRemoteControlProgramCitizen(actor);
    if (!isHoldTimeAllowed(input.action_name, input.hold_milliseconds))
      throw new ValidationError(ActionRequestErrorMessage.HoldTimeNotAllowed);

    const owner = await context.prisma.citizen.findFirst({
      where: { AND: [{ id: input.owner_citizen_id }, ACTIVE_CITIZEN_WHERE] },
      select: { id: true },
    });
    if (!owner)
      throw new NotFoundError(ActionRequestErrorMessage.OwnerNotFound);
    if (await isOverActionLogRateLimit(context, requester.id, owner.id))
      throw new ConflictError(ActionRequestErrorMessage.TooManyRequests);

    const requestId = crypto.randomUUID();
    const requestedAt = context.now();
    const answer = await getRelayAnswer(
      context,
      actor,
      requester.id,
      requestId,
      input,
    );
    const completedAt = context.now();
    // A runtime sends no reason for `applied`
    const reason =
      answer.result === ActionResult.Applied ? null : answer.reason;

    const row = await context.prisma.remoteControlProgramActionRequest.create({
      data: {
        requestId,
        ownerId: owner.id,
        requesterId: requester.id,
        requesterKind,
        runtimeId: answer.runtimeId,
        capabilityId: CapabilityId.GameActions,
        capabilityVersion: GAME_ACTIONS_CAPABILITY.version,
        actionName: input.action_name,
        holdMilliseconds: input.hold_milliseconds,
        requestedAt,
        completedAt,
        result: answer.result,
        reason,
      },
      select: ACTION_REQUEST_ENTRY_SELECT,
    });

    await context.audit.create([
      {
        type: AuditEventType.REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED,
        data: {
          actionRequestId: row.id,
          requestId,
          ownerCitizenId: owner.id,
          requesterCitizenId: requester.id,
          requesterKind,
          runtimeId: answer.runtimeId,
          capabilityId: CapabilityId.GameActions,
          capabilityVersion: GAME_ACTIONS_CAPABILITY.version,
          actionName: input.action_name,
          holdMilliseconds: input.hold_milliseconds,
          result: answer.result,
          reason,
          requestedAt,
          completedAt,
        },
        createdById: actor.userId,
      },
    ]);

    return toActionRequestEntry(row);
  });
