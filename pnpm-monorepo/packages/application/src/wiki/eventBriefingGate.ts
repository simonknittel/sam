import {
  WikiPageNamespace,
  type Event,
  type EventParticipant,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  collectPositionScopeIdsForCitizen,
  createBriefingPageAccessResolver,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  isEventManager,
  isEventViewer,
  type EventMembershipRow,
} from "../events/eventMembership.js";

/**
 * An event as a list of events gives it (see `EventListRow`). The
 * participants are the rows of the actor only. That is sufficient for the
 * check if the actor takes part.
 */
export type EventBriefingGateEvent = EventMembershipRow &
  Pick<Event, "id" | "participationEnabled"> & {
    readonly participants: readonly Pick<
      EventParticipant,
      "citizenId" | "discordUserId"
    >[];
  };

/**
 * Whether the actor can read the briefing of an event: the rule of the gate
 * of the briefing tab, from the root page alone (the root page has no parent
 * to inherit from or to be gated by). It is for the event tiles, which show
 * many events on one page: one indexed query of the root page for each
 * event, and the lineup only for a position grant. The callers must check
 * `event;read` first, like each list of events.
 *
 * The check runs the resolver of the briefing pages on the root page, thus
 * the tab and the tile agree with the pages also for the grants of the
 * editing audience.
 */
export const canReadEventBriefing = async (
  context: ApplicationContext,
  actor: Actor,
  event: EventBriefingGateEvent,
): Promise<boolean> => {
  const rootPage = await context.prisma.wikiPage.findFirst({
    where: {
      namespace: WikiPageNamespace.EVENT,
      eventId: event.id,
      parentId: null,
      deletedAt: null,
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      visibility: true,
      editability: true,
      imageUploadability: true,
      attachmentUploadability: true,
      accessGrants: { select: ACCESS_GRANT_SELECT },
    },
  });
  if (!rootPage) return false;

  const isManager = isEventManager(actor, event);
  if (isManager) return true;

  const grants = toAccessGrants(rootPage.accessGrants);
  const citizenId = actor.citizen?.id ?? null;
  const hasPositionGrant = grants.some(
    ({ grantee }) =>
      grantee.kind === AccessGranteeKind.Position &&
      grantee.positionId !== null,
  );
  const positions =
    hasPositionGrant && citizenId !== null && event.participationEnabled
      ? await context.prisma.eventPosition.findMany({
          where: { eventId: event.id },
          select: { id: true, parentPositionId: true, citizenId: true },
        })
      : [];

  const access = createBriefingPageAccessResolver(
    [{ ...rootPage, parentId: null, grants }],
    {
      citizenId,
      roleIds: actor.roleIds,
      hasOverridePermission: actor.authorize("event", "manage"),
    },
    {
      isEventViewer: isEventViewer(actor, event),
      isEventParticipant: event.participants.some(
        (participant) =>
          (participant.discordUserId !== null &&
            participant.discordUserId === actor.discordUserId) ||
          (participant.citizenId !== null &&
            participant.citizenId === citizenId),
      ),
      isEventManager: isManager,
      positionScopeIds: collectPositionScopeIdsForCitizen(positions, citizenId),
    },
    { frozen: false, participationEnabled: event.participationEnabled },
  ).get(rootPage.id);

  return access?.canRead === true;
};
