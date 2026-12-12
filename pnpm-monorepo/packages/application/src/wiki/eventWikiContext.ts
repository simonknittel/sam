import {
  WikiPageNamespace,
  type Event,
  type Prisma,
  type WikiPage,
} from "@sam-monorepo/database/client";
import {
  createBriefingWikiHrefBase,
  resolveBriefingPageAccess,
  toEventContainer,
  WikiScopeKind,
  type AccessGrant,
  type BriefingPageAccessViewer,
  type EventContainer,
  type EventGroupMemberships,
  type ResolvedBriefingPageAccess,
} from "@sam-monorepo/domain";
import type { WikiPageHrefBase } from "@sam-monorepo/wiki-editor/helpers";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { isEventUpdatable } from "../events/eventManageRules.js";
import {
  EVENT_MEMBERSHIP_SELECT,
  isEventViewer,
  loadEventParticipation,
  toEventGroupMemberships,
  toEventMemberIdentity,
} from "../events/eventMembership.js";
import { withSpan } from "../withSpan.js";
import type { WikiSharedContextPage } from "./wikiContext.js";

/**
 * The shared page shape (so the tree, breadcrumb and sidebar utilities work
 * on both contexts) plus the access settings and the grants of the event
 * groups. The pages of a briefing have no owner.
 */
export type EventWikiContextPage = WikiSharedContextPage &
  Pick<WikiPage, "visibility" | "editability"> & {
    readonly grants: AccessGrant[];
  };

/**
 * The viewer of the briefing pages: who the viewer is for the override
 * permission `event;manage`, and the event groups of the viewer. The
 * managers include the holders of `event;manage`; in a template, the
 * editors of the template.
 */
export type EventWikiContextViewer = BriefingPageAccessViewer &
  EventGroupMemberships;

export interface EventWikiContextPosition {
  readonly id: string;
  readonly parentPositionId: string | null;
  readonly citizenId: string | null;
  readonly name: string;
  readonly order: number;
}

export interface EventWikiContext {
  readonly kind: WikiScopeKind.Briefing;
  readonly container: EventContainer;
  readonly hrefBase: WikiPageHrefBase;
  name: string;
  /**
   * The owning event, NULL inside a template blueprint. Everything that only
   * exists on a real event — the participation-driven scopes, the freeze, the
   * one-time "briefing published" notification — keys off this.
   */
  event: Pick<
    Event,
    | "id"
    | "name"
    | "startTime"
    | "endTime"
    | "briefingPublishedAt"
    | "participationEnabled"
  > | null;
  positions: EventWikiContextPosition[];
  viewer: EventWikiContextViewer;
  /** The event is over — every mutation is rejected, reading stays */
  frozen: boolean;
  /** All pages of the container, including soft-deleted ones */
  allPages: EventWikiContextPage[];
  /** Pages that are not soft-deleted */
  pages: EventWikiContextPage[];
  pagesById: Map<string, EventWikiContextPage>;
  /**
   * The single top-level "Briefing" page: the briefing's homepage and the
   * gate — events without one have no wiki.
   */
  rootPage: EventWikiContextPage | null;
  permissions: Map<string, ResolvedBriefingPageAccess>;
}

const EVENT_WIKI_PAGE_ROW_SELECT = {
  id: true,
  parentId: true,
  title: true,
  slug: true,
  iconId: true,
  sortOrder: true,
  sidebarMode: true,
  imageUploadability: true,
  attachmentUploadability: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  deletedById: true,
  eventId: true,
  templateId: true,
  visibility: true,
  editability: true,
  accessGrants: { select: ACCESS_GRANT_SELECT },
} as const;

/** The pages of one briefing container with their grants */
export const findEventWikiContextPages = async (
  context: Pick<ApplicationContext, "prisma">,
  where: Prisma.WikiPageWhereInput,
): Promise<EventWikiContextPage[]> => {
  const pages = await context.prisma.wikiPage.findMany({
    where: { ...where, namespace: WikiPageNamespace.EVENT },
    select: EVENT_WIKI_PAGE_ROW_SELECT,
  });

  return pages.map(({ accessGrants, ...page }) => ({
    ...page,
    grants: toAccessGrants(accessGrants),
  }));
};

export const EVENT_WIKI_POSITION_SELECT = {
  id: true,
  parentPositionId: true,
  citizenId: true,
  name: true,
  order: true,
} as const;

/**
 * The briefing gate: the container has a root page and the viewer can read
 * it. Holding a context (= `event;read`) is not enough — surfaces behind the
 * gate (layout, search, tag names, metadata) must behave as if the briefing
 * did not exist while this is false, or an unpublished briefing's existence
 * and tag names would leak to every `event;read` holder.
 */
export const hasReadableEventWikiRoot = <
  Context extends Pick<EventWikiContext, "rootPage" | "permissions">,
>(
  context: Context,
): context is Context & { rootPage: EventWikiContextPage } =>
  context.rootPage !== null &&
  context.permissions.get(context.rootPage.id)?.canRead === true;

/**
 * The seed guarantees a single top-level page; should corrupt data ever
 * produce several, the oldest one wins deterministically.
 */
export const pickEventWikiRootPage = <
  Page extends Pick<WikiPage, "parentId" | "createdAt">,
>(
  pages: readonly Page[],
) =>
  pages
    .filter((page) => page.parentId === null)
    .toSorted(
      (first, second) => first.createdAt.getTime() - second.createdAt.getTime(),
    )[0] ?? null;

export interface BuildEventWikiContextInput {
  readonly event_id: string;
}

/** `createWikiMentionReadGate()` has its own implementation of this gate */
export const buildEventWikiContext = (
  context: ApplicationContext,
  actor: Actor,
  { event_id: eventId }: BuildEventWikiContextInput,
): Promise<EventWikiContext | null> =>
  withSpan(context, "buildEventWikiContext", async () => {
    if (!actor.authorize("event", "read")) return null;

    const identity = toEventMemberIdentity(actor);
    const [event, allPages, participation] = await Promise.all([
      context.prisma.event.findUnique({
        where: { id: eventId },
        select: {
          ...EVENT_MEMBERSHIP_SELECT,
          id: true,
          name: true,
          startTime: true,
          endTime: true,
          briefingPublishedAt: true,
          participationEnabled: true,
          positions: { select: EVENT_WIKI_POSITION_SELECT },
        },
      }),
      findEventWikiContextPages(context, { eventId, templateId: null }),
      loadEventParticipation(context, eventId, identity),
    ]);
    if (!event) return null;

    /**
     * Restricted or soft-deleted events must not leak through their wiki: no
     * context means every caller behaves as if the event did not exist.
     */
    if (!isEventViewer(actor, event)) return null;

    const memberships = toEventGroupMemberships(event, identity, participation);
    const viewer: EventWikiContextViewer = {
      citizenId: identity.citizenId,
      roleIds: identity.roleIds,
      hasOverridePermission: identity.hasEventManage,
      ...memberships,
    };

    const frozen = !isEventUpdatable(event, context.now());
    const permissions = resolveBriefingPageAccess(
      allPages,
      viewer,
      memberships,
      { frozen, participationEnabled: event.participationEnabled },
    );
    const pages = allPages.filter((page) => page.deletedAt === null);
    const rootPage = pickEventWikiRootPage(pages);
    const container = toEventContainer(event.id);

    return {
      kind: WikiScopeKind.Briefing,
      container,
      hrefBase: createBriefingWikiHrefBase(container, rootPage?.id ?? null),
      name: event.name,
      event: {
        id: event.id,
        name: event.name,
        startTime: event.startTime,
        endTime: event.endTime,
        briefingPublishedAt: event.briefingPublishedAt,
        participationEnabled: event.participationEnabled,
      },
      positions: event.positions,
      viewer,
      frozen,
      allPages,
      pages,
      pagesById: new Map(allPages.map((page) => [page.id, page])),
      rootPage,
      permissions,
    };
  });
