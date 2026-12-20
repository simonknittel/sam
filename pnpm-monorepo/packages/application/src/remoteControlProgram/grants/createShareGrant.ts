import {
  ACTION_CAPABILITY_IDS,
  actionCapabilityIdSchema,
  AuditEventType,
  findGrantValidityProblem,
  GAME_ACTIONS,
  gameActionNameSchema,
  getEventEndTime,
  getGrantValidityOfPreset,
  GranteeKind,
  GrantOperation,
  GrantValidityPreset,
  GrantValidityProblem,
  isHistoryGranteeKind,
  LIVE_WINDOW_HOURS,
  lockCitizen,
  MAXIMUM_GRANTEE_ROLES,
  READABLE_CAPABILITY_IDS,
  readableCapabilityIdSchema,
  toKnownGameActionNames,
  type GameActionName,
  type GrantEventTimes,
  type GrantValidity,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import {
  DATE_TIME_INPUT_DESCRIPTION,
  dateTimeInputSchema,
} from "../../dateTime.js";
import { ConflictError, ValidationError } from "../../errors.js";
import { idSchema } from "../../pagination.js";
import { requireVisibleRoles } from "../../roles/roleVisibility.js";
import { requireActiveCitizens } from "../../spynet/requireActiveCitizens.js";
import { withSpan } from "../../withSpan.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import { createShareableEventWhere } from "./listShareableEvents.js";
import {
  createActiveOwnShareGrantWhere,
  MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER,
  OWN_SHARE_GRANT_SELECT,
  toOwnShareGrant,
  type OwnShareGrant,
} from "./ownShareGrant.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";
import { signalAccessChange } from "./signalAccessChange.js";

export enum ShareGrantValidityKind {
  /** A preset of the sharing popover. It starts now. */
  Preset = "preset",
  /** A start and an optional end of the owner */
  Custom = "custom",
}

const validitySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal(ShareGrantValidityKind.Preset),
    preset: z
      .enum(GrantValidityPreset)
      .describe(
        `${GrantValidityPreset.EventEnd}: until the end of the event of the grantee kind event_participants, at the time of the creation`,
      ),
  }),
  z.object({
    kind: z.literal(ShareGrantValidityKind.Custom),
    starts_at: dateTimeInputSchema.describe(
      `The start. It can be in the past, but at most ${LIVE_WINDOW_HOURS} hours: then the grant also shares the older live data. ${DATE_TIME_INPUT_DESCRIPTION}`,
    ),
    ends_at: dateTimeInputSchema
      .nullable()
      .describe(
        `The grant is valid until before this time. Null: no end. ${DATE_TIME_INPUT_DESCRIPTION}`,
      ),
  }),
]);

const granteeSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal(GranteeKind.citizen), citizen_id: idSchema }),
    z.object({
      kind: z.literal(GranteeKind.role),
      role_ids: z.array(idSchema).min(1).max(MAXIMUM_GRANTEE_ROLES),
    }),
    z.object({ kind: z.literal(GranteeKind.everyone) }),
    z.object({
      kind: z.literal(GranteeKind.event_participants),
      event_id: idSchema,
    }),
  ])
  .describe(
    "citizen: one citizen. role: all citizens with at least one of the roles at the time of each access. everyone: all citizens who can use the Remote Control Program. event_participants: the active participants and the managers (the owner of the event and the holders of a Manage grant) of one event of the owner that did not end, at the time of each access. Only for a live grant and a grant for actions.",
  );

/**
 * The states and the feeds of the catalog. The deprecated capabilities are
 * not in the catalog any more.
 */
const readableCapabilityIdsSchema = z
  .array(readableCapabilityIdSchema)
  .min(1)
  .max(READABLE_CAPABILITY_IDS.length)
  .describe("The states and the feeds that the grant shares");

/**
 * The operation tells the kind of the grant (decision 30). A live grant and
 * a history grant share states and feeds, and a grant for actions shares
 * actions.
 */
export const createShareGrantInputSchema = z.discriminatedUnion("operation", [
  z.object({
    grantee: granteeSchema,
    capability_ids: readableCapabilityIdsSchema,
    operation: z
      .literal(GrantOperation.Read)
      .describe(
        `A live grant: the data of its validity period inside the last ${LIVE_WINDOW_HOURS} hours`,
      ),
    validity: validitySchema,
  }),
  z.object({
    grantee: granteeSchema,
    capability_ids: readableCapabilityIdsSchema,
    operation: z
      .literal(GrantOperation.ReadHistory)
      .describe(
        `A history grant: all data that is older than ${LIVE_WINDOW_HOURS} hours, until the owner revokes the grant`,
      ),
  }),
  z.object({
    grantee: granteeSchema,
    capability_ids: z
      .array(actionCapabilityIdSchema)
      .min(1)
      .max(ACTION_CAPABILITY_IDS.length)
      .describe("The actions that the grantee can request"),
    action_names: z
      .array(gameActionNameSchema)
      .min(1)
      .max(GAME_ACTIONS.length)
      .describe(
        "The game actions that the grantee can request, by their names of the game, for example v_lights_on. The grantee cannot request the other actions.",
      ),
    operation: z
      .literal(GrantOperation.Request)
      .describe(
        "A grant for actions: the grantee can request the selected actions in the game of the owner in its validity period",
      ),
    validity: validitySchema,
  }),
]);

export type CreateShareGrantInput = z.output<
  typeof createShareGrantInputSchema
>;

const VALIDITY_PROBLEM_MESSAGES: Readonly<
  Record<GrantValidityProblem, ShareGrantErrorMessage>
> = {
  [GrantValidityProblem.TimeNotValid]:
    ShareGrantErrorMessage.ValidityTimeNotValid,
  [GrantValidityProblem.EndNotAfterStart]:
    ShareGrantErrorMessage.ValidityEndNotAfterStart,
  [GrantValidityProblem.EndNotInFuture]:
    ShareGrantErrorMessage.ValidityEndNotInFuture,
  [GrantValidityProblem.StartBeforeLiveWindow]:
    ShareGrantErrorMessage.ValidityStartBeforeLiveWindow,
};

const toLiveGrantValidity = (
  validity: z.output<typeof validitySchema>,
  now: Date,
  granteeEvent: GrantEventTimes | null,
): GrantValidity => {
  switch (validity.kind) {
    case ShareGrantValidityKind.Preset:
      if (validity.preset === GrantValidityPreset.EventEnd && !granteeEvent)
        throw new ValidationError(
          ShareGrantErrorMessage.ValidityPresetNeedsEvent,
        );

      return getGrantValidityOfPreset(validity.preset, now, granteeEvent);

    case ShareGrantValidityKind.Custom: {
      const customValidity = {
        startsAt: validity.starts_at,
        endsAt: validity.ends_at,
      };
      const problem = findGrantValidityProblem(customValidity, now);
      if (problem)
        throw new ValidationError(VALIDITY_PROBLEM_MESSAGES[problem]);

      return customValidity;
    }

    default:
      throw new Error(`Unknown validity kind: ${validity satisfies never}`);
  }
};

interface GranteeEvent extends GrantEventTimes {
  readonly id: string;
}

interface Grantee {
  /** Null for the other grantee kinds (see the CHECK constraint) */
  readonly granteeCitizenId: string | null;
  /** Empty for the other grantee kinds */
  readonly granteeRoleIds: string[];
  /** Null for the other grantee kinds (see the CHECK constraint) */
  readonly granteeEvent: GranteeEvent | null;
}

const NO_GRANTEE: Grantee = {
  granteeCitizenId: null,
  granteeRoleIds: [],
  granteeEvent: null,
};

/** The same events as `listShareableEvents()` */
const requireShareableEvent = async (
  context: ApplicationContext,
  actor: Actor,
  ownerCitizenId: string,
  eventId: string,
  now: Date,
): Promise<GranteeEvent> => {
  const shareableEventWhere = createShareableEventWhere(actor, ownerCitizenId);
  const event =
    shareableEventWhere &&
    (await context.prisma.event.findFirst({
      where: { AND: [{ id: eventId }, shareableEventWhere] },
      select: { id: true, startTime: true, endTime: true },
    }));
  if (!event)
    throw new ValidationError(ShareGrantErrorMessage.GranteeEventNotFound);
  if (getEventEndTime(event) <= now)
    throw new ValidationError(ShareGrantErrorMessage.GranteeEventEnded);

  return event;
};

const toGrantee = async (
  context: ApplicationContext,
  actor: Actor,
  ownerCitizenId: string,
  grantee: CreateShareGrantInput["grantee"],
  now: Date,
): Promise<Grantee> => {
  switch (grantee.kind) {
    case GranteeKind.citizen:
      if (grantee.citizen_id === ownerCitizenId)
        throw new ValidationError(ShareGrantErrorMessage.GranteeIsOwner);

      await requireActiveCitizens(
        context,
        [grantee.citizen_id],
        ShareGrantErrorMessage.GranteeCitizenNotFound,
      );
      return { ...NO_GRANTEE, granteeCitizenId: grantee.citizen_id };

    case GranteeKind.role:
      // The same choices as the role pickers of the other forms
      await requireVisibleRoles(
        context,
        actor,
        grantee.role_ids,
        ShareGrantErrorMessage.GranteeRoleNotFound,
      );
      return { ...NO_GRANTEE, granteeRoleIds: [...new Set(grantee.role_ids)] };

    case GranteeKind.everyone:
      return NO_GRANTEE;

    case GranteeKind.event_participants:
      return {
        ...NO_GRANTEE,
        granteeEvent: await requireShareableEvent(
          context,
          actor,
          ownerCitizenId,
          grantee.event_id,
          now,
        ),
      };

    default:
      throw new Error(`Unknown grantee kind: ${grantee satisfies never}`);
  }
};

/**
 * A history grant is valid from its creation until the owner revokes it. A
 * grant for actions has the validity of a live grant.
 */
const toGrantValidity = (
  input: CreateShareGrantInput,
  now: Date,
  granteeEvent: GrantEventTimes | null,
): GrantValidity => {
  switch (input.operation) {
    case GrantOperation.Read:
    case GrantOperation.Request:
      return toLiveGrantValidity(input.validity, now, granteeEvent);

    case GrantOperation.ReadHistory:
      return { startsAt: now, endsAt: null };

    default:
      throw new Error(`Unknown grant operation: ${input satisfies never}`);
  }
};

/**
 * A grant for actions names its actions, each once, in the order of the game
 * (decision 67). The other grants name none (see the CHECK constraint of
 * `ShareGrant`).
 */
const toActionNames = (input: CreateShareGrantInput): GameActionName[] =>
  input.operation === GrantOperation.Request
    ? toKnownGameActionNames(input.action_names)
    : [];

/**
 * The owner (the actor) shares capabilities with a grantee (see "Remote
 * access layer" of `docs/architecture/remote-control-program/README.md`): a live grant or
 * a history grant of states and feeds (decision 30), or a grant for actions
 * of the selected game actions (decision 67) with the fields of a live
 * grant. A preset starts now. A custom validity of a
 * live grant can start in the past, inside the live window (decision 8). The
 * event of the grantee kind "event_participants" is an event of
 * `createShareableEventWhere()` that did not end, and the end of the preset
 * until the end of the event is a copy of the end of the event. Writes
 * `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4`. The grantees of a live
 * grant who already watch the owner get `ACCESS_CHANGED_EVENT_NAME`, thus their
 * consumers of the states show the values at once.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, or
 * for an admin who assumes the user (`RemoteControlProgramErrorMessage`)
 * @throws ValidationError with a `ShareGrantErrorMessage`: the grantee is
 * the owner, the citizen does not exist or is deleted, a role does not
 * exist or the owner cannot see it, the event is not an event of the owner
 * or ended, a history grant to the members of an event, the preset until the
 * end of the event without an event, or the custom validity is not valid
 * @throws ConflictError when the owner has
 * `MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER` active grants
 * (`ShareGrantErrorMessage.TooManyActiveGrants`)
 */
export const createShareGrant = (
  context: ApplicationContext,
  actor: Actor,
  input: CreateShareGrantInput,
): Promise<OwnShareGrant> =>
  withSpan(context, "createShareGrant", async () => {
    const citizen = requireRemoteControlProgramUse(actor);
    const now = context.now();
    if (
      input.operation === GrantOperation.ReadHistory &&
      !isHistoryGranteeKind(input.grantee.kind)
    )
      throw new ValidationError(
        ShareGrantErrorMessage.GranteeKindNeedsLiveGrant,
      );

    const { granteeCitizenId, granteeRoleIds, granteeEvent } = await toGrantee(
      context,
      actor,
      citizen.id,
      input.grantee,
      now,
    );
    const granteeEventId = granteeEvent?.id ?? null;
    const validity = toGrantValidity(input, now, granteeEvent);
    const capabilityIds = [...new Set(input.capability_ids)];
    const operations = [input.operation];
    const actionNames = toActionNames(input);

    const grant = await context.prisma.$transaction(async (transaction) => {
      // Two parallel creations of one owner wait for each other, thus they cannot both pass the limit
      await lockCitizen(transaction, citizen.id);

      const activeGrantCount = await transaction.shareGrant.count({
        where: createActiveOwnShareGrantWhere(citizen.id, now),
      });
      if (activeGrantCount >= MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER)
        throw new ConflictError(ShareGrantErrorMessage.TooManyActiveGrants);

      return transaction.shareGrant.create({
        data: {
          ownerId: citizen.id,
          granteeKind: input.grantee.kind,
          granteeCitizenId,
          granteeRoles: {
            create: granteeRoleIds.map((roleId) => ({ roleId })),
          },
          granteeEventId,
          capabilityIds,
          operations,
          actionNames,
          startsAt: validity.startsAt,
          endsAt: validity.endsAt,
        },
        select: OWN_SHARE_GRANT_SELECT,
      });
    });

    await context.audit.create([
      {
        type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4,
        data: {
          grantId: grant.id,
          ownerCitizenId: citizen.id,
          granteeKind: input.grantee.kind,
          granteeCitizenId,
          granteeRoleIds,
          granteeEventId,
          capabilityIds,
          operations,
          actionNames,
          startsAt: validity.startsAt,
          endsAt: validity.endsAt,
        },
        createdById: actor.userId,
      },
    ]);

    if (input.operation === GrantOperation.Read)
      await signalAccessChange(context, grant.id, citizen.id, capabilityIds);

    return toOwnShareGrant(grant);
  });
