import {
  DATE_TIME_INPUT_DESCRIPTION,
  dateTimeInputSchema,
} from "@sam-monorepo/api-contract";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  ACTION_CAPABILITY_IDS,
  actionCapabilityIdSchema,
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
  MAXIMUM_EXCLUDED_CITIZENS,
  MAXIMUM_GRANTEE_ROLES,
  READABLE_CAPABILITY_IDS,
  readableCapabilityIdSchema,
  toKnownGameActionNames,
  type CapabilityId,
  type GameActionName,
  type GrantEventTimes,
  type GrantValidity,
  type ShareGrantSource,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ValidationError } from "../../errors.js";
import { idSchema } from "../../pagination.js";
import { requireVisibleRoles } from "../../roles/roleVisibility.js";
import { requireActiveCitizens } from "../../spynet/requireActiveCitizens.js";
import { createShareableEventWhere } from "./listShareableEvents.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";

export enum ShareGrantValidityKind {
  /** A preset of the sharing popover. It starts now. */
  Preset = "preset",
  /** A start and an optional end of the owner */
  Custom = "custom",
  /** Only for the change of a grant: the start and the end stay */
  Unchanged = "unchanged",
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

/** One citizen as the grantee has no exceptions */
const exceptionFields = {
  excluded_citizen_ids: z
    .array(idSchema)
    .max(MAXIMUM_EXCLUDED_CITIZENS)
    .describe(
      "The exceptions: these citizens get no access from this grant. A different grant can still give them access.",
    ),
};

const granteeSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal(GranteeKind.citizen), citizen_id: idSchema }),
    z.object({
      kind: z.literal(GranteeKind.role),
      role_ids: z.array(idSchema).min(1).max(MAXIMUM_GRANTEE_ROLES),
      ...exceptionFields,
    }),
    z.object({ kind: z.literal(GranteeKind.everyone), ...exceptionFields }),
    z.object({
      kind: z.literal(GranteeKind.event_participants),
      event_id: idSchema,
      ...exceptionFields,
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

const liveGrantSchema = z.object({
  grantee: granteeSchema,
  capability_ids: readableCapabilityIdsSchema,
  operation: z
    .literal(GrantOperation.Read)
    .describe(
      `A live grant: the data of its validity period inside the last ${LIVE_WINDOW_HOURS} hours`,
    ),
  validity: validitySchema,
});

const historyGrantSchema = z.object({
  grantee: granteeSchema,
  capability_ids: readableCapabilityIdsSchema,
  operation: z
    .literal(GrantOperation.ReadHistory)
    .describe(
      `A history grant: all data that is older than ${LIVE_WINDOW_HOURS} hours, until the owner revokes the grant`,
    ),
});

const actionGrantSchema = z.object({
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
});

/**
 * The operation tells the kind of the grant (decision 30). A live grant and
 * a history grant share states and feeds, and a grant for actions shares
 * actions.
 */
export const createShareGrantInputSchema = z.discriminatedUnion("operation", [
  liveGrantSchema,
  historyGrantSchema,
  actionGrantSchema,
]);

export type CreateShareGrantInput = z.output<
  typeof createShareGrantInputSchema
>;

const changedGrantFields = { grant_id: idSchema };

const changedValidityFields = {
  validity: z.discriminatedUnion("kind", [
    ...validitySchema.options,
    z.object({ kind: z.literal(ShareGrantValidityKind.Unchanged) }),
  ]),
};

/** All fields of the grant after the change. The operation cannot change. */
export const updateShareGrantInputSchema = z.discriminatedUnion("operation", [
  liveGrantSchema.extend({ ...changedGrantFields, ...changedValidityFields }),
  historyGrantSchema.extend(changedGrantFields),
  actionGrantSchema.extend({ ...changedGrantFields, ...changedValidityFields }),
]);

export type UpdateShareGrantInput = z.output<
  typeof updateShareGrantInputSchema
>;

type ShareGrantInput = CreateShareGrantInput | UpdateShareGrantInput;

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

const MINUTE_MILLISECONDS = 60_000;

const toMinute = (time: Date) =>
  Math.floor(time.getTime() / MINUTE_MILLISECONDS);

/**
 * The inputs of the form have no seconds. Thus a time in the minute of the
 * current time of the grant is the current time, with its seconds.
 */
const keepCurrentTime = (time: Date, currentTime: Date | null | undefined) =>
  currentTime && toMinute(time) === toMinute(currentTime) ? currentTime : time;

const toLiveGrantValidity = (
  validity: Extract<
    ShareGrantInput,
    { readonly validity: unknown }
  >["validity"],
  now: Date,
  granteeEvent: GrantEventTimes | null,
  currentGrant: ShareGrantSource | null,
): GrantValidity => {
  switch (validity.kind) {
    case ShareGrantValidityKind.Preset:
      if (validity.preset === GrantValidityPreset.EventEnd) {
        if (!granteeEvent)
          throw new ValidationError(
            ShareGrantErrorMessage.ValidityPresetNeedsEvent,
          );
        if (getEventEndTime(granteeEvent) <= now)
          throw new ValidationError(ShareGrantErrorMessage.GranteeEventEnded);
      }

      return getGrantValidityOfPreset(validity.preset, now, granteeEvent);

    case ShareGrantValidityKind.Custom: {
      const customValidity = {
        startsAt: keepCurrentTime(validity.starts_at, currentGrant?.startsAt),
        endsAt:
          validity.ends_at &&
          keepCurrentTime(validity.ends_at, currentGrant?.endsAt),
      };
      const problem = findGrantValidityProblem(
        customValidity,
        now,
        currentGrant?.startsAt,
      );
      if (problem)
        throw new ValidationError(VALIDITY_PROBLEM_MESSAGES[problem]);

      return customValidity;
    }

    case ShareGrantValidityKind.Unchanged:
      if (!currentGrant) throw new Error("A new grant has no validity to keep");

      return { startsAt: currentGrant.startsAt, endsAt: currentGrant.endsAt };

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

const GRANTEE_EVENT_SELECT = {
  id: true,
  startTime: true,
  endTime: true,
} as const satisfies Prisma.EventSelect;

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
      select: GRANTEE_EVENT_SELECT,
    }));
  if (!event)
    throw new ValidationError(ShareGrantErrorMessage.GranteeEventNotFound);
  if (getEventEndTime(event) <= now)
    throw new ValidationError(ShareGrantErrorMessage.GranteeEventEnded);

  return event;
};

/**
 * The roles and the event of the current grant stay possible, also when the
 * owner cannot see them any more: the owner can then still change the other
 * fields, for example to share less.
 */
const toGrantee = async (
  context: ApplicationContext,
  actor: Actor,
  ownerCitizenId: string,
  grantee: ShareGrantInput["grantee"],
  now: Date,
  currentGrant: ShareGrantSource | null,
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

    case GranteeKind.role: {
      const currentRoleIds = new Set(
        currentGrant?.granteeRoles.map(({ roleId }) => roleId),
      );
      // The same choices as the role pickers of the other forms
      await requireVisibleRoles(
        context,
        actor,
        grantee.role_ids.filter((roleId) => !currentRoleIds.has(roleId)),
        ShareGrantErrorMessage.GranteeRoleNotFound,
      );
      return { ...NO_GRANTEE, granteeRoleIds: [...new Set(grantee.role_ids)] };
    }

    case GranteeKind.everyone:
      return NO_GRANTEE;

    case GranteeKind.event_participants:
      return {
        ...NO_GRANTEE,
        granteeEvent:
          grantee.event_id === currentGrant?.granteeEventId
            ? await context.prisma.event.findUniqueOrThrow({
                where: { id: grantee.event_id },
                select: GRANTEE_EVENT_SELECT,
              })
            : await requireShareableEvent(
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
 * The exceptions of the current grant stay possible, also when their citizen
 * was deleted since then: the owner can then still change the other fields.
 */
const toExcludedCitizenIds = async (
  context: ApplicationContext,
  grantee: ShareGrantInput["grantee"],
  currentGrant: ShareGrantSource | null,
): Promise<string[]> => {
  if (grantee.kind === GranteeKind.citizen) return [];

  const currentCitizenIds = new Set(
    currentGrant?.excludedCitizens.map(({ citizenId }) => citizenId),
  );
  await requireActiveCitizens(
    context,
    grantee.excluded_citizen_ids.filter(
      (citizenId) => !currentCitizenIds.has(citizenId),
    ),
    ShareGrantErrorMessage.ExcludedCitizenNotFound,
  );

  return [...new Set(grantee.excluded_citizen_ids)];
};

/**
 * A history grant is valid from its creation until the owner revokes it. A
 * grant for actions has the validity of a live grant.
 */
const toGrantValidity = (
  input: ShareGrantInput,
  now: Date,
  granteeEvent: GrantEventTimes | null,
  currentGrant: ShareGrantSource | null,
): GrantValidity => {
  switch (input.operation) {
    case GrantOperation.Read:
    case GrantOperation.Request:
      return toLiveGrantValidity(
        input.validity,
        now,
        granteeEvent,
        currentGrant,
      );

    case GrantOperation.ReadHistory:
      return { startsAt: currentGrant?.startsAt ?? now, endsAt: null };

    default:
      throw new Error(`Unknown grant operation: ${input satisfies never}`);
  }
};

/**
 * A grant for actions names its actions, each once, in the order of the game
 * (decision 67). The other grants name none (see the CHECK constraint of
 * `ShareGrant`).
 */
const toActionNames = (input: ShareGrantInput): GameActionName[] =>
  input.operation === GrantOperation.Request
    ? toKnownGameActionNames(input.action_names)
    : [];

/** The columns of a grant that the owner decides, also for the audit events */
export interface ShareGrantFields extends GrantValidity {
  readonly granteeKind: GranteeKind;
  readonly granteeCitizenId: string | null;
  readonly granteeRoleIds: string[];
  readonly granteeEventId: string | null;
  /** The exceptions. Empty for the grantee kind "citizen". */
  readonly excludedCitizenIds: string[];
  readonly capabilityIds: CapabilityId[];
  readonly operations: GrantOperation[];
  readonly actionNames: GameActionName[];
}

/**
 * Checks the input of a new or changed grant of the owner (the actor), and
 * gives its columns
 *
 * @param currentGrant The grant before the change. Null for a new grant.
 * @throws ValidationError with a `ShareGrantErrorMessage`: the grantee is
 * the owner, the citizen does not exist or is deleted, a role does not
 * exist or the owner cannot see it, a new exception does not exist or is
 * deleted, the event is not an event of the owner or ended, a history grant
 * to the members of an event, the preset until the end of the event without
 * an event, or the custom validity is not valid
 */
export const toShareGrantFields = async (
  context: ApplicationContext,
  actor: Actor,
  ownerCitizenId: string,
  input: ShareGrantInput,
  now: Date,
  currentGrant: ShareGrantSource | null,
): Promise<ShareGrantFields> => {
  if (
    input.operation === GrantOperation.ReadHistory &&
    !isHistoryGranteeKind(input.grantee.kind)
  )
    throw new ValidationError(ShareGrantErrorMessage.GranteeKindNeedsLiveGrant);

  const [{ granteeEvent, ...grantee }, excludedCitizenIds] = await Promise.all([
    toGrantee(context, actor, ownerCitizenId, input.grantee, now, currentGrant),
    toExcludedCitizenIds(context, input.grantee, currentGrant),
  ]);

  return {
    granteeKind: input.grantee.kind,
    ...grantee,
    granteeEventId: granteeEvent?.id ?? null,
    excludedCitizenIds,
    capabilityIds: [...new Set(input.capability_ids)],
    operations: [input.operation],
    actionNames: toActionNames(input),
    ...toGrantValidity(input, now, granteeEvent, currentGrant),
  };
};
