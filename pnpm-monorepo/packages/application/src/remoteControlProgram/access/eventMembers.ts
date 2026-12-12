import type { Prisma } from "@sam-monorepo/database/client";
import {
  EventMembershipSet,
  GranteeKind,
  type ShareGrantSource,
} from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import {
  buildEventMembershipWhere,
  EVENT_MEMBERSHIP_SELECT,
  isInEventSet,
  NO_EVENT_PARTICIPATION,
  WITHOUT_EVENT_MANAGE_PERMISSION,
  type EventMemberIdentity,
} from "../../events/eventMembership.js";
import { buildActiveParticipationWhere } from "../../events/participantCitizenWhere.js";

/**
 * The members of an event for the grantee kind "event_participants" (decision
 * 16 of `docs/architecture/remote-control-program/README.md`): the managers (the owner and
 * the holders of a Manage grant) and the active participants, at the time of
 * each access. A deleted event has no members. The permission `event;manage`
 * does not make a citizen a member: the sets of `eventMembership.ts` without
 * it.
 */

const EVENT_MEMBER_SETS = [
  EventMembershipSet.Managers,
  EventMembershipSet.Participants,
] as const;

/** A citizen with the effective roles of the actor of the citizen */
export interface EventMember extends EventMemberIdentity {
  readonly citizenId: string;
}

/**
 * The Discord id finds the participations from Discord without a citizen.
 * The roles find the Manage grants of roles.
 */
export const toEventMember = (
  citizenId: string,
  actor: Pick<Actor, "discordUserId" | "roleIds">,
): EventMember => ({
  citizenId,
  discordUserId: actor.discordUserId,
  roleIds: actor.roleIds,
  hasEventManage: false,
});

/** The events where the citizen is a member */
export const createEventOfMemberWhere = (
  member: EventMember,
): Prisma.EventWhereInput =>
  buildEventMembershipWhere(
    EVENT_MEMBER_SETS,
    member,
    WITHOUT_EVENT_MANAGE_PERMISSION,
  );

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
 * input. One query: the relation joins of Prisma load the grants and the
 * participations of the members with the events. No query without events. A
 * citizen without such an event is not in the map.
 */
export const loadEventIdsOfMembers = async (
  context: ApplicationContext,
  eventIds: ReadonlySet<string>,
  members: readonly EventMember[],
): Promise<ReadonlyMap<string, ReadonlySet<string>>> => {
  if (eventIds.size <= 0 || members.length <= 0) return new Map();

  const events = await context.prisma.event.findMany({
    where: { id: { in: [...eventIds] }, deletedAt: null },
    select: {
      id: true,
      ...EVENT_MEMBERSHIP_SELECT,
      participants: {
        where: buildActiveParticipationWhere(members),
        select: { citizenId: true, discordUserId: true },
      },
    },
  });

  const eventIdsByMemberId = new Map<string, Set<string>>();

  for (const event of events)
    for (const member of members) {
      const isActiveParticipant = event.participants.some(
        ({ citizenId, discordUserId }) =>
          citizenId === null
            ? member.discordUserId !== null &&
              discordUserId === member.discordUserId
            : citizenId === member.citizenId,
      );
      const participation = {
        ...NO_EVENT_PARTICIPATION,
        isActiveParticipant,
      };
      const isMember = EVENT_MEMBER_SETS.some((set) =>
        isInEventSet(set, event, member, {
          options: WITHOUT_EVENT_MANAGE_PERMISSION,
          participation,
        }),
      );
      if (!isMember) continue;

      const memberEventIds =
        eventIdsByMemberId.get(member.citizenId) ?? new Set();
      memberEventIds.add(event.id);
      eventIdsByMemberId.set(member.citizenId, memberEventIds);
    }

  return eventIdsByMemberId;
};
