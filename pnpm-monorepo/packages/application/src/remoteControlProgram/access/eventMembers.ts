import type { Prisma } from "@sam-monorepo/database/client";
import { GranteeKind, type ShareGrantSource } from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import {
  buildActiveParticipationWhere,
  type ParticipationCitizen,
} from "../../events/participantCitizenWhere.js";

/**
 * The members of an event for the grantee kind "event_participants" (decision
 * 16 of `docs/architecture/remote-control-program/README.md`): the active participants,
 * the managers and the organizer (`Event.createdById`), at the time of each
 * access. A deleted event has no members. The permission `event;manage` does
 * not make a citizen a member.
 */

/** The Discord id finds the participations from Discord without a citizen */
export const toEventMember = (
  citizenId: string,
  actor: Pick<Actor, "discordUserId">,
): ParticipationCitizen => ({
  citizenId,
  discordUserId: actor.discordUserId,
});

/** The events where the citizen is a member */
export const createEventOfMemberWhere = (
  member: ParticipationCitizen,
): Prisma.EventWhereInput => ({
  deletedAt: null,
  OR: [
    { createdById: member.citizenId },
    { managers: { some: { id: member.citizenId } } },
    { participants: { some: buildActiveParticipationWhere([member]) } },
  ],
});

/** The events of the grants to the members of an event */
export const getGranteeEventIds = (
  grants: readonly Pick<ShareGrantSource, "granteeKind" | "granteeEventId">[],
): ReadonlySet<string> =>
  new Set(
    grants.flatMap(({ granteeKind, granteeEventId }) =>
      granteeKind === GranteeKind.event_participants && granteeEventId
        ? [granteeEventId]
        : [],
    ),
  );

/**
 * The events where each citizen is a member, only from the events of the
 * input. One query: the relation joins of Prisma load the managers and the
 * participants with the events. No query without events. A citizen without
 * such an event is not in the map.
 */
export const loadEventIdsOfMembers = async (
  context: ApplicationContext,
  eventIds: ReadonlySet<string>,
  members: readonly ParticipationCitizen[],
): Promise<ReadonlyMap<string, ReadonlySet<string>>> => {
  if (eventIds.size <= 0 || members.length <= 0) return new Map();

  const memberIds = new Set(members.map(({ citizenId }) => citizenId));
  const events = await context.prisma.event.findMany({
    where: { id: { in: [...eventIds] }, deletedAt: null },
    select: {
      id: true,
      createdById: true,
      managers: { where: { id: { in: [...memberIds] } }, select: { id: true } },
      participants: {
        where: buildActiveParticipationWhere(members),
        select: { citizenId: true, discordUserId: true },
      },
    },
  });

  const memberIdByDiscordUserId = new Map(
    members.flatMap(({ citizenId, discordUserId }) =>
      discordUserId ? [[discordUserId, citizenId] as const] : [],
    ),
  );
  const eventIdsByMemberId = new Map<string, Set<string>>();

  for (const event of events) {
    const eventMemberIds = [
      event.createdById,
      ...event.managers.map(({ id }) => id),
      ...event.participants.map(
        ({ citizenId, discordUserId }) =>
          citizenId ??
          (discordUserId ? memberIdByDiscordUserId.get(discordUserId) : null),
      ),
    ];

    for (const memberId of eventMemberIds) {
      if (!memberId || !memberIds.has(memberId)) continue;

      const memberEventIds = eventIdsByMemberId.get(memberId) ?? new Set();
      memberEventIds.add(event.id);
      eventIdsByMemberId.set(memberId, memberEventIds);
    }
  }

  return eventIdsByMemberId;
};
