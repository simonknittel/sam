import { WikiPageNamespace, type Prisma } from "@sam-monorepo/database/client";
import {
  collectPositionScopeIdsForCitizen,
  comparePermissionSets,
  createBriefingPageAccessResolver,
  createWikiPageAccessResolver,
  EventMembershipSet,
  getEventEndTime,
  type PermissionSet,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import { loadEffectivePermissionsOfCitizens } from "../auth/effectivePermissionsOfCitizens.js";
import type { ApplicationContext } from "../context.js";
import {
  EVENT_MEMBERSHIP_SELECT,
  isInEventSet,
  toEventGroupMemberships,
  toEventMemberIdentityOfCitizen,
  WITHOUT_EVENT_MANAGE_PERMISSION,
  type EventMemberIdentity,
  type EventParticipationFacts,
} from "../events/eventMembership.js";
import { findWikiContextPages } from "./wikiContext.js";

export const PENDING_WIKI_MENTION_SELECT = {
  id: true,
  pageId: true,
  citizenId: true,
  createdById: true,
  page: {
    select: { namespace: true, eventId: true, deletedAt: true },
  },
} satisfies Prisma.WikiPageCitizenMentionSelect;

export type PendingWikiMention = Prisma.WikiPageCitizenMentionGetPayload<{
  select: typeof PENDING_WIKI_MENTION_SELECT;
}>;

const MENTION_EVENT_SELECT = {
  ...EVENT_MEMBERSHIP_SELECT,
  id: true,
  startTime: true,
  endTime: true,
  participationEnabled: true,
  participants: {
    where: { cancelledAt: null },
    select: { citizenId: true },
  },
  positions: {
    select: { id: true, parentPositionId: true, citizenId: true },
  },
  wikiPages: {
    select: {
      id: true,
      parentId: true,
      visibility: true,
      editability: true,
      imageUploadability: true,
      attachmentUploadability: true,
      accessGrants: { select: ACCESS_GRANT_SELECT },
    },
  },
} satisfies Prisma.EventSelect;

type MentionEvent = Prisma.EventGetPayload<{
  select: typeof MENTION_EVENT_SELECT;
}>;

interface CitizenGrants {
  readonly hasLoginManage: boolean;
  readonly hasWikiManage: boolean;
  readonly hasEventRead: boolean;
  readonly identity: EventMemberIdentity;
}

const hasPermission = (
  permissionSets: PermissionSet[],
  resource: PermissionSet["resource"],
  operation: PermissionSet["operation"],
) => comparePermissionSets({ resource, operation }, permissionSets);

const getNoGrants = (citizenId: string): CitizenGrants => ({
  hasLoginManage: false,
  hasWikiManage: false,
  hasEventRead: false,
  identity: {
    citizenId,
    discordUserId: null,
    roleIds: new Set(),
    hasEventManage: false,
  },
});

/**
 * The effective role ids and the app-level permissions of each citizen: the
 * wiki read gate must not be looser than the page itself. A deleted citizen
 * gets no grants.
 */
const loadCitizenGrants = async (
  context: ApplicationContext,
  citizenIds: readonly string[],
) => {
  const permissionsByCitizenId = await loadEffectivePermissionsOfCitizens(
    context,
    { id: { in: [...citizenIds] } },
  );

  return new Map(
    citizenIds.map((citizenId): [string, CitizenGrants] => {
      const permissions = permissionsByCitizenId.get(citizenId);
      if (!permissions) return [citizenId, getNoGrants(citizenId)];

      const { permissionSets } = permissions;
      return [
        citizenId,
        {
          hasLoginManage: hasPermission(permissionSets, "login", "manage"),
          hasWikiManage: hasPermission(permissionSets, "wiki", "manage"),
          hasEventRead: hasPermission(permissionSets, "event", "read"),
          identity: toEventMemberIdentityOfCitizen(citizenId, permissions),
        },
      ];
    }),
  );
};

/**
 * Builds the check that a pending mention passes when the mentioned citizen
 * can log in and read the page now. A page of the WIKI namespace uses the
 * resolver of the global wiki. A page of the EVENT namespace needs an event
 * that the citizen can see (the set "viewers", thus not deleted), like the
 * briefing of the app (`buildEventWikiContext()`), but without
 * `event;manage`, like the other notifications of an event. Then it uses the
 * resolver of the briefing pages, which keeps unpublished briefings silent.
 *
 * A second implementation of the gate of `buildEventWikiContext()`: it
 * matches the participants only by the citizen id, not by the Discord id.
 * Change the two together.
 */
export const createWikiMentionReadGate = async (
  context: ApplicationContext,
  pending: readonly PendingWikiMention[],
) => {
  const citizenIds = [...new Set(pending.map((mention) => mention.citizenId))];
  const hasWikiPageMention = pending.some(
    (mention) => mention.page.namespace === WikiPageNamespace.WIKI,
  );
  const eventIds = [
    ...new Set(
      pending
        .map((mention) => mention.page.eventId)
        .filter((eventId): eventId is string => eventId !== null),
    ),
  ];

  const [grantsByCitizenId, wikiPages, events] = await Promise.all([
    loadCitizenGrants(context, citizenIds),
    hasWikiPageMention ? findWikiContextPages(context) : [],
    eventIds.length > 0
      ? context.prisma.event.findMany({
          where: { id: { in: eventIds } },
          select: MENTION_EVENT_SELECT,
        })
      : [],
  ]);

  const eventsById = new Map(events.map((event) => [event.id, event]));
  const eventHasEnded = (event: MentionEvent) =>
    getEventEndTime(event) <= context.now();

  const wikiPagesById = new Map(wikiPages.map((page) => [page.id, page]));
  const wikiResolvers = new Map<
    string,
    ReturnType<typeof createWikiPageAccessResolver>
  >();
  const getWikiResolver = (citizenId: string, grants: CitizenGrants) => {
    const cachedResolver = wikiResolvers.get(citizenId);
    if (cachedResolver) return cachedResolver;

    const resolver = createWikiPageAccessResolver(
      wikiPages,
      {
        citizenId,
        roleIds: grants.identity.roleIds,
        hasOverridePermission: grants.hasWikiManage,
      },
      wikiPagesById,
    );
    wikiResolvers.set(citizenId, resolver);
    return resolver;
  };

  const toParticipation = (
    event: MentionEvent,
    citizenId: string,
  ): EventParticipationFacts => ({
    isActiveParticipant: event.participants.some(
      (participant) => participant.citizenId === citizenId,
    ),
    positionScopeIds: collectPositionScopeIdsForCitizen(
      event.positions,
      citizenId,
    ),
  });

  const eventResolvers = new Map<
    string,
    ReturnType<typeof createBriefingPageAccessResolver>
  >();
  const getEventResolver = (
    event: MentionEvent,
    grants: CitizenGrants,
    participation: EventParticipationFacts,
  ) => {
    const key = `${event.id}:${grants.identity.citizenId}`;
    const cachedResolver = eventResolvers.get(key);
    if (cachedResolver) return cachedResolver;

    const resolver = createBriefingPageAccessResolver(
      event.wikiPages.map(({ accessGrants, ...page }) => ({
        ...page,
        grants: toAccessGrants(accessGrants),
      })),
      {
        citizenId: grants.identity.citizenId,
        roleIds: grants.identity.roleIds,
        hasOverridePermission: grants.identity.hasEventManage,
      },
      toEventGroupMemberships(event, grants.identity, participation),
      {
        frozen: eventHasEnded(event),
        participationEnabled: event.participationEnabled,
      },
    );
    eventResolvers.set(key, resolver);
    return resolver;
  };

  return (mention: PendingWikiMention) => {
    const grants =
      grantsByCitizenId.get(mention.citizenId) ??
      getNoGrants(mention.citizenId);
    if (!grants.hasLoginManage) return false;

    if (mention.page.namespace === WikiPageNamespace.WIKI) {
      return (
        getWikiResolver(mention.citizenId, grants).get(mention.pageId)
          ?.canRead === true
      );
    }

    const event = mention.page.eventId
      ? eventsById.get(mention.page.eventId)
      : undefined;
    if (!event || !grants.hasEventRead) return false;

    const participation = toParticipation(event, mention.citizenId);
    const canSeeEvent = isInEventSet(
      EventMembershipSet.Viewers,
      event,
      grants.identity,
      { participation, options: WITHOUT_EVENT_MANAGE_PERMISSION },
    );
    if (!canSeeEvent) return false;

    return (
      getEventResolver(event, grants, participation).get(mention.pageId)
        ?.canRead === true
    );
  };
};
