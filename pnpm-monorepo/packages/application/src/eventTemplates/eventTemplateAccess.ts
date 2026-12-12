import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessLevel,
  EVENT_TEMPLATE_ACCESS,
  resolveAccess,
  type AccessCapabilities,
  type AccessGrant,
  type AccessViewer,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
  type AccessGrantRow,
} from "../access/accessGrantRows.js";
import { buildViewerAccessGrantWhere } from "../access/accessGrantWhere.js";
import { toAccessViewer } from "../access/accessViewer.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.js";
import { EventTemplateErrorMessage } from "./eventTemplateErrors.js";

/**
 * The override permission is `event;manage`, the share permission
 * `eventTemplateShare;manage`. The admin mode is part of `authorize()`, thus it
 * gives the override permission.
 */
export const toEventTemplateViewer = (actor: Actor): AccessViewer =>
  toAccessViewer(actor, EVENT_TEMPLATE_ACCESS);

/**
 * The database filter of the check `resolveAccess()` with
 * `EVENT_TEMPLATE_ACCESS`: the templates where the viewer has View. The owner
 * also sees the own deleted templates, which the owner can restore. Combine
 * it with an `AND` rather than spreading it, so a caller's own `OR` cannot
 * overwrite it.
 */
export const buildVisibleEventTemplatesWhere = (
  viewer: AccessViewer,
): Prisma.EventTemplateWhereInput => {
  if (viewer.hasOverridePermission) return {};

  return {
    OR: [
      ...(viewer.citizenId ? [{ ownerId: viewer.citizenId }] : []),
      {
        deletedAt: null,
        accessGrants: {
          some: buildViewerAccessGrantWhere(
            EVENT_TEMPLATE_ACCESS,
            viewer,
            AccessLevel.View,
          ),
        },
      },
    ],
  };
};

export const EVENT_TEMPLATE_ACCESS_SELECT = {
  id: true,
  ownerId: true,
  deletedAt: true,
  accessGrants: { select: ACCESS_GRANT_SELECT },
} as const satisfies Prisma.EventTemplateSelect;

type EventTemplateAccessFields = Prisma.EventTemplateGetPayload<{
  select: typeof EVENT_TEMPLATE_ACCESS_SELECT;
}>;

/** The capabilities of the viewer on one template */
export const resolveEventTemplateAccess = (
  template: Pick<EventTemplateAccessFields, "ownerId" | "deletedAt"> & {
    readonly accessGrants: readonly AccessGrantRow[];
  },
  viewer: AccessViewer,
): AccessCapabilities =>
  resolveAccess({
    configuration: EVENT_TEMPLATE_ACCESS,
    item: {
      ownerId: template.ownerId,
      deletedAt: template.deletedAt,
      grants: toAccessGrants(template.accessGrants),
    },
    viewer,
  });

/**
 * The select of the caller cannot change the fields of the access check
 */
export type EventTemplateWithAccess<Select extends Prisma.EventTemplateSelect> =
  Omit<
    Prisma.EventTemplateGetPayload<{ select: Select }>,
    keyof EventTemplateAccessFields
  > &
    EventTemplateAccessFields;

export interface EventTemplateAccess<
  Select extends Prisma.EventTemplateSelect,
> {
  readonly template: EventTemplateWithAccess<Select>;
  readonly permissions: AccessCapabilities;
  /** The grants of the template */
  readonly grants: AccessGrant[];
}

/**
 * Null also when the actor may not see the template: deliberately
 * indistinguishable. A soft-deleted template is in the result for the actors
 * who can restore it.
 */
export const findEventTemplateAccess = async <
  const Select extends Prisma.EventTemplateSelect = Record<never, never>,
>(
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
  select: Select = {} as Select,
): Promise<EventTemplateAccess<Select> | null> => {
  const viewer = toEventTemplateViewer(actor);

  /**
   * Prisma cannot resolve the payload of a generic select, thus the type of
   * the row comes from `EventTemplateWithAccess`. The access fields come
   * last, thus they always have the shape of the check.
   */
  const template = (await context.prisma.eventTemplate.findFirst({
    where: {
      AND: [{ id: templateId }, buildVisibleEventTemplatesWhere(viewer)],
    },
    select: { ...select, ...EVENT_TEMPLATE_ACCESS_SELECT },
  })) as EventTemplateWithAccess<Select> | null;
  if (!template) return null;

  const grants = toAccessGrants(template.accessGrants);
  const permissions = resolveAccess({
    configuration: EVENT_TEMPLATE_ACCESS,
    item: { ownerId: template.ownerId, deletedAt: template.deletedAt, grants },
    viewer,
  });
  if (!permissions.canView) return null;

  return { template, permissions, grants };
};

interface EventTemplateGuardOptions<Select extends Prisma.EventTemplateSelect> {
  readonly select?: Select;
}

type EventTemplateCapability = keyof Pick<
  AccessCapabilities,
  "canView" | "canEdit" | "canManage" | "canChangeAccess"
>;

interface EventTemplateRequirement {
  /** Without it, a deleted template gives a ConflictError */
  readonly allowDeleted: boolean;
  readonly capability: EventTemplateCapability;
  readonly forbiddenMessage: string;
}

const requireEventTemplateAccess = async <
  const Select extends Prisma.EventTemplateSelect,
>(
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
  select: Select | undefined,
  { allowDeleted, capability, forbiddenMessage }: EventTemplateRequirement,
): Promise<EventTemplateAccess<Select>> => {
  const access = await findEventTemplateAccess(
    context,
    actor,
    templateId,
    select,
  );

  if (!access) throw new NotFoundError(EventTemplateErrorMessage.NotFound);

  if (!allowDeleted && access.template.deletedAt !== null)
    throw new ConflictError(EventTemplateErrorMessage.Deleted);

  if (!access.permissions[capability])
    throw new ForbiddenError(forbiddenMessage);

  return access;
};

export const requireReadableEventTemplate = async <
  const Select extends Prisma.EventTemplateSelect = Record<never, never>,
>(
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
  {
    allowDeleted = false,
    select,
  }: EventTemplateGuardOptions<Select> & {
    /** For example for the lineup page */
    readonly allowDeleted?: boolean;
  } = {},
): Promise<EventTemplateAccess<Select>> => {
  const access = await requireEventTemplateAccess(
    context,
    actor,
    templateId,
    select,
    {
      allowDeleted: true,
      capability: "canView",
      forbiddenMessage: "The user cannot read the event template",
    },
  );

  /** For a reader, a deleted template does not exist */
  if (!allowDeleted && access.template.deletedAt !== null)
    throw new NotFoundError(EventTemplateErrorMessage.NotFound);

  return access;
};

/** Templates never freeze, because they have no schedule to be over */
export const requireEditableEventTemplate = <
  const Select extends Prisma.EventTemplateSelect = Record<never, never>,
>(
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
  { select }: EventTemplateGuardOptions<Select> = {},
): Promise<EventTemplateAccess<Select>> =>
  requireEventTemplateAccess(context, actor, templateId, select, {
    allowDeleted: false,
    capability: "canEdit",
    forbiddenMessage: "The user cannot edit the event template",
  });

/** A deleted template is in the result: the restore needs it */
export const requireManageableEventTemplate = <
  const Select extends Prisma.EventTemplateSelect = Record<never, never>,
>(
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
  { select }: EventTemplateGuardOptions<Select> = {},
): Promise<EventTemplateAccess<Select>> =>
  requireEventTemplateAccess(context, actor, templateId, select, {
    allowDeleted: true,
    capability: "canManage",
    forbiddenMessage: "The user cannot manage the event template",
  });

/**
 * The change of the access: Manage plus `eventTemplateShare;manage`, or
 * `event;manage`
 */
export const requireShareableEventTemplate = <
  const Select extends Prisma.EventTemplateSelect = Record<never, never>,
>(
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
  { select }: EventTemplateGuardOptions<Select> = {},
): Promise<EventTemplateAccess<Select>> =>
  requireEventTemplateAccess(context, actor, templateId, select, {
    allowDeleted: false,
    capability: "canChangeAccess",
    forbiddenMessage: "The user cannot change the shares of the event template",
  });
