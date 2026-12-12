import type {
  EventDiscordPublishTarget,
  EventVisibility,
  Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  ACTIVE_CITIZEN_WHERE,
  FavoriteSubject,
  type AccessCapabilities,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { getAccessOwner, toAccessGrants } from "../access/accessGrantRows.js";
import {
  ACCESS_OWNER_GRANT_WHERE,
  buildOwnedAccessItemWhere,
} from "../access/accessOwner.js";
import type { Actor } from "../actor.js";
import {
  CITIZEN_REFERENCE_SELECT,
  type CitizenReferenceRow,
} from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { findOwnFavoriteSubjectIds } from "../favorites/findOwnFavoriteSubjectIds.js";
import { TEMPLATE_POSITION_TREE_SELECT } from "../lineup/positionTreeSelect.js";
import {
  buildVisibleEventTemplatesWhere,
  EVENT_TEMPLATE_ACCESS_SELECT,
  requireReadableEventTemplate,
  resolveEventTemplateAccess,
  toEventTemplateViewer,
} from "./eventTemplateAccess.js";
import {
  buildEventTemplateSharingWhere,
  buildEventTemplateStatusWhere,
  type EventTemplateSharing,
  type EventTemplateStatus,
} from "./eventTemplateFilters.js";

/*
 * The pages serialize the rows into the browser, thus a citizen is only what a
 * `CitizenLink` needs
 */

const DETAIL_SELECT = {
  name: true,
  description: true,
  visibility: true,
  participationEnabled: true,
  applicationRequired: true,
  discordPublishTarget: true,
  discordPublishChannelId: true,
  discordPublishLocation: true,
  coverImageId: true,
  visibilityRoles: { select: { roleId: true } },
  createdAt: true,
  createdBy: { select: CITIZEN_REFERENCE_SELECT },
  updatedAt: true,
  updatedBy: { select: CITIZEN_REFERENCE_SELECT },
  deletedBy: { select: CITIZEN_REFERENCE_SELECT },
  ...EVENT_TEMPLATE_ACCESS_SELECT,
} as const satisfies Prisma.EventTemplateSelect;

export type EventTemplateDetails = Prisma.EventTemplateGetPayload<{
  select: typeof DETAIL_SELECT;
}>;

export interface EventTemplateDetailsEntry {
  readonly template: EventTemplateDetails;
  readonly permissions: AccessCapabilities;
  /** Without the owner grant */
  readonly grants: AccessGrant[];
  /** Null: no owner */
  readonly ownerId: string | null;
  readonly owner: CitizenReferenceRow | null;
}

/**
 * A role share of the sharing editor: a View grant reads and uses, an Edit
 * grant also edits
 */
export interface EventTemplateRoleShare {
  readonly roleId: string;
  readonly level: AccessLevel;
}

/**
 * The role grants that the sharing editor shows. The editor keeps the other
 * grants (citizens, everyone), which only the tools of the access change.
 */
export const getEventTemplateRoleShares = (
  grants: readonly AccessGrant[],
): EventTemplateRoleShare[] =>
  grants.flatMap(({ grantee, level }) =>
    grantee.kind === AccessGranteeKind.Role
      ? [{ roleId: grantee.roleId, level }]
      : [],
  );

export const findEventTemplateDetails = async (
  context: ApplicationContext,
  actor: Actor,
  { templateId }: { readonly templateId: string },
): Promise<EventTemplateDetailsEntry> => {
  const access = await requireReadableEventTemplate(
    context,
    actor,
    templateId,
    { allowDeleted: true, select: DETAIL_SELECT },
  );

  return { ...access, owner: getAccessOwner(access.template.accessGrants) };
};

/**
 * The favorites of the actor come first. The sort is stable, thus each group
 * keeps the order of the query.
 */
const sortFavoritesFirst = async <Row>(
  context: ApplicationContext,
  actor: Actor,
  rows: readonly Row[],
  getTemplateId: (row: Row) => string,
): Promise<{ readonly row: Row; readonly isFavorite: boolean }[]> => {
  const favoriteIds = new Set(
    await findOwnFavoriteSubjectIds(
      context,
      actor,
      FavoriteSubject.EventTemplate,
    ),
  );

  return rows
    .map((row) => ({ row, isFavorite: favoriteIds.has(getTemplateId(row)) }))
    .toSorted(
      (first, second) => Number(second.isFavorite) - Number(first.isFavorite),
    );
};

/**
 * The list searches the description but never shows it, so it stays out of the
 * rows that reach the browser. The grants also stay out: the list only shows
 * whether a template has grants.
 */
const LIST_SELECT = {
  name: true,
  visibility: true,
  coverImageId: true,
  createdAt: true,
  updatedAt: true,
  updatedBy: { select: CITIZEN_REFERENCE_SELECT },
  ...EVENT_TEMPLATE_ACCESS_SELECT,
} as const satisfies Prisma.EventTemplateSelect;

export type EventTemplateListRow = Omit<
  Prisma.EventTemplateGetPayload<{ select: typeof LIST_SELECT }>,
  "accessGrants"
> & {
  /** Null: no owner */
  readonly owner: CitizenReferenceRow | null;
  /** The template has grants besides the owner */
  readonly isShared: boolean;
};

export interface EventTemplateListEntry {
  readonly template: EventTemplateListRow;
  readonly permissions: AccessCapabilities;
  readonly isFavorite: boolean;
}

export interface EventTemplateListFilters {
  readonly status: EventTemplateStatus;
  readonly sharing: EventTemplateSharing;
  /** Only applied for `event;manage` holders, so it can never widen a view */
  readonly ownerId: string | null;
  /** The host bounds it with `EVENT_TEMPLATE_LIST_QUERY_MAXIMUM_LENGTH` */
  readonly query: string | null;
}

export const EVENT_TEMPLATE_LIST_QUERY_MAXIMUM_LENGTH = 255;

export const findEventTemplateListRows = async (
  context: ApplicationContext,
  actor: Actor,
  filters: EventTemplateListFilters,
): Promise<EventTemplateListEntry[]> => {
  const viewer = toEventTemplateViewer(actor);
  const { query } = filters;

  const templates = await context.prisma.eventTemplate.findMany({
    where: {
      AND: [
        buildVisibleEventTemplatesWhere(viewer),
        buildEventTemplateStatusWhere(filters.status),
        buildEventTemplateSharingWhere(filters.sharing),
        viewer.hasOverridePermission && filters.ownerId
          ? buildOwnedAccessItemWhere(filters.ownerId)
          : {},
        query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
              ],
            }
          : {},
      ],
    },
    select: LIST_SELECT,
    orderBy: [{ updatedAt: "desc" }, { name: "asc" }],
  });

  const entries = templates.flatMap((template) => {
    const permissions = resolveEventTemplateAccess(template, viewer);
    if (!permissions.canView) return [];

    const { accessGrants, ...fields } = template;

    return [
      {
        template: {
          ...fields,
          owner: getAccessOwner(accessGrants),
          isShared: toAccessGrants(accessGrants).length > 0,
        },
        permissions,
      },
    ];
  });

  const sortedEntries = await sortFavoritesFirst(
    context,
    actor,
    entries,
    (entry) => entry.template.id,
  );

  return sortedEntries.map(({ row, isFavorite }) => ({ ...row, isFavorite }));
};

export type EventTemplateOwner = CitizenReferenceRow;

export const findEventTemplateOwners = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<EventTemplateOwner[]> => {
  if (!toEventTemplateViewer(actor).hasOverridePermission) return [];

  return context.prisma.citizen.findMany({
    where: {
      ...ACTIVE_CITIZEN_WHERE,
      receivedAccessGrants: {
        some: { ...ACCESS_OWNER_GRANT_WHERE, eventTemplateId: { not: null } },
      },
    },
    select: CITIZEN_REFERENCE_SELECT,
    orderBy: { handle: "asc" },
  });
};

const PICKER_SELECT = {
  name: true,
  description: true,
  visibility: true,
  participationEnabled: true,
  applicationRequired: true,
  discordPublishTarget: true,
  discordPublishChannelId: true,
  discordPublishLocation: true,
  coverImageId: true,
  visibilityRoles: { select: { roleId: true } },
  ...EVENT_TEMPLATE_ACCESS_SELECT,
} as const satisfies Prisma.EventTemplateSelect;

export interface UsableEventTemplateRow {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly visibility: EventVisibility;
  readonly visibilityRoleIds: string[];
  readonly participationEnabled: boolean;
  readonly applicationRequired: boolean;
  readonly coverImageId: string | null;
  readonly discordPublishTarget: EventDiscordPublishTarget | null;
  readonly discordPublishChannelId: string | null;
  readonly discordPublishLocation: string | null;
  readonly isFavorite: boolean;
}

/**
 * Deliberately not filtered by `canEdit`: using a template is what a read share
 * is for. The favorites of the actor come first.
 */
export const findUsableEventTemplates = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<UsableEventTemplateRow[]> => {
  const viewer = toEventTemplateViewer(actor);

  const templates = await context.prisma.eventTemplate.findMany({
    where: {
      AND: [buildVisibleEventTemplatesWhere(viewer), { deletedAt: null }],
    },
    select: PICKER_SELECT,
    orderBy: [{ name: "asc" }],
  });

  const readableTemplates = await sortFavoritesFirst(
    context,
    actor,
    templates.filter(
      (template) => resolveEventTemplateAccess(template, viewer).canView,
    ),
    (template) => template.id,
  );

  return readableTemplates.map(({ row: template, isFavorite }) => ({
    id: template.id,
    name: template.name,
    description: template.description,
    visibility: template.visibility,
    visibilityRoleIds: template.visibilityRoles.map(
      (visibilityRole) => visibilityRole.roleId,
    ),
    participationEnabled: template.participationEnabled,
    applicationRequired: template.applicationRequired,
    coverImageId: template.coverImageId,
    discordPublishTarget: template.discordPublishTarget,
    discordPublishChannelId: template.discordPublishChannelId,
    discordPublishLocation: template.discordPublishLocation,
    isFavorite,
  }));
};

/** A visible template covers a shared editor without `event;create` */
export const canAccessEventTemplates = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<boolean> => {
  const viewer = toEventTemplateViewer(actor);
  if (viewer.hasOverridePermission) return true;
  if (actor.authorize("event", "create")) return true;

  const visibleTemplate = await context.prisma.eventTemplate.findFirst({
    where: {
      AND: [buildVisibleEventTemplatesWhere(viewer), { deletedAt: null }],
    },
    select: { id: true },
  });

  return visibleTemplate !== null;
};

export type EventTemplatePosition = Prisma.EventPositionGetPayload<{
  select: typeof TEMPLATE_POSITION_TREE_SELECT;
}>;

/**
 * Also for a deleted template, which the actors who can restore it still see
 */
export const findEventTemplatePositionTree = async (
  context: ApplicationContext,
  actor: Actor,
  { templateId }: { readonly templateId: string },
): Promise<EventTemplatePosition[]> => {
  await requireReadableEventTemplate(context, actor, templateId, {
    allowDeleted: true,
  });

  return context.prisma.eventPosition.findMany({
    where: {
      templateId,
      parentPositionId: null,
    },
    orderBy: {
      order: "asc",
    },
    select: TEMPLATE_POSITION_TREE_SELECT,
  });
};
