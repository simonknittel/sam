import { WikiPageNamespace } from "@sam-monorepo/database/browser";
import {
  BriefingAudienceKind,
  BriefingTier,
  collectPositionScopeIdsForCitizen,
  getBriefingAudience,
  type BriefingAudience,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../../access/accessGrantRows.js";
import type { ApplicationContext } from "../../context.js";
import { EVENT_MEMBERSHIP_SELECT } from "../../events/eventMembership.js";
import { findEventCreatedRecipients } from "./eventCreated.js";
import { findEventOrganizers } from "./eventOrganizers.js";
import { findEventParticipantRecipients } from "./eventParticipants.js";
import {
  findRelatedEventRecipients,
  type EventNotificationRecipients,
} from "./eventRecipients.js";

export interface FindEventBriefingAudienceRecipientsInput {
  readonly eventId: string;
  readonly excludedCitizenId?: string | null;
}

const findPositionScopeRecipients = async (
  context: ApplicationContext,
  input: FindEventBriefingAudienceRecipientsInput,
  scopePositionId: string,
): Promise<EventNotificationRecipients | null> => {
  const event = await context.prisma.event.findUnique({
    where: { id: input.eventId },
    select: {
      id: true,
      name: true,
      ...EVENT_MEMBERSHIP_SELECT,
      positions: {
        select: {
          id: true,
          parentPositionId: true,
          citizenId: true,
        },
      },
    },
  });
  if (!event) return null;

  // The rule of the briefing gate: a citizen with a position in the subtree
  // of the scope position
  const citizenIds = [
    ...new Set(
      event.positions.flatMap((position) =>
        position.citizenId ? [position.citizenId] : [],
      ),
    ),
  ].filter((citizenId) =>
    collectPositionScopeIdsForCitizen(event.positions, citizenId).has(
      scopePositionId,
    ),
  );
  if (citizenIds.length <= 0) return null;

  return {
    event: { id: event.id, name: event.name },
    recipients: await findRelatedEventRecipients(
      context,
      event,
      { id: { in: citizenIds } },
      { excludedCitizenId: input.excludedCitizenId },
    ),
  };
};

/**
 * The same root page as `canReadEventBriefing()`, with the readers of its
 * settings and its grants
 */
const findBriefingRootPageAudience = async (
  context: ApplicationContext,
  eventId: string,
): Promise<BriefingAudience | null> => {
  const rootPage = await context.prisma.wikiPage.findFirst({
    where: {
      namespace: WikiPageNamespace.EVENT,
      eventId,
      parentId: null,
      deletedAt: null,
    },
    orderBy: { createdAt: "asc" },
    select: {
      visibility: true,
      editability: true,
      accessGrants: { select: ACCESS_GRANT_SELECT },
    },
  });
  if (!rootPage) return null;

  return getBriefingAudience(
    { ...rootPage, grants: toAccessGrants(rootPage.accessGrants) },
    BriefingTier.View,
  );
};

const findAudience = async (
  context: ApplicationContext,
  input: FindEventBriefingAudienceRecipientsInput,
  audience: BriefingAudience,
): Promise<EventNotificationRecipients | null> => {
  switch (audience.kind) {
    case BriefingAudienceKind.Participants:
      return findEventParticipantRecipients(context, input);

    case BriefingAudienceKind.Position:
      // A deleted position gives the access only to the managers
      if (!audience.positionId) return null;

      return findPositionScopeRecipients(context, input, audience.positionId);

    case BriefingAudienceKind.All:
      return findEventCreatedRecipients(context, input);

    // Only the managers can read the briefing. A root page has no parent to
    // inherit from: the resolver then gives the access only to the managers.
    case BriefingAudienceKind.Managers:
    case BriefingAudienceKind.Inherit:
      return null;

    default:
      throw new Error(`Unknown audience: ${audience.kind satisfies never}`);
  }
};

/**
 * Nobody hears about a briefing that they cannot open. The scope can change
 * after the request, thus the rule reads it again.
 */
export const findEventBriefingAudienceRecipients = async (
  context: ApplicationContext,
  input: FindEventBriefingAudienceRecipientsInput,
): Promise<EventNotificationRecipients | null> => {
  const audience = await findBriefingRootPageAudience(context, input.eventId);
  if (!audience) return null;

  return findAudience(context, input, audience);
};

/**
 * The organizers (see `findEventOrganizers()`) can read the briefing at each
 * scope (see `canReadEventBriefing()`)
 */
export const findEventBriefingUpdatedRecipients = async (
  context: ApplicationContext,
  input: FindEventBriefingAudienceRecipientsInput,
): Promise<EventNotificationRecipients | null> => {
  const [event, rootPageAudience] = await Promise.all([
    context.prisma.event.findUnique({
      where: { id: input.eventId },
      select: { id: true, name: true, ...EVENT_MEMBERSHIP_SELECT },
    }),
    findBriefingRootPageAudience(context, input.eventId),
  ]);
  if (!event || !rootPageAudience) return null;

  const [audience, organizers] = await Promise.all([
    findAudience(context, input, rootPageAudience),
    findEventOrganizers(context, event, {
      excludedCitizenId: input.excludedCitizenId,
    }),
  ]);
  const citizenIds = new Set(
    [...(audience?.recipients ?? []), ...organizers].map(
      (recipient) => recipient.citizenId,
    ),
  );

  return {
    event: { id: event.id, name: event.name },
    recipients: Array.from(citizenIds, (citizenId) => ({ citizenId })),
  };
};
