import type { Prisma } from "@sam-monorepo/database/client";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { LINEUP_PERMISSION_SETS } from "./lineupGuards.js";

/**
 * Can the actor paste a copied position into the lineup of at least one event?
 * The same rule as `isAllowedToManagePositions()`, for any event with a
 * participation. The end of the event is not checked.
 */
export const canManageAnyEventLineup = (
  context: ApplicationContext,
  actor: Actor,
): Promise<boolean> =>
  withSpan(context, "canManageAnyEventLineup", async () => {
    const hasLineupPermissions = LINEUP_PERMISSION_SETS.every(
      ({ resource, operation }) => actor.authorize(resource, operation),
    );
    if (!hasLineupPermissions || actor.citizen === null) return false;

    if (actor.authorize("othersEventPosition", "manage")) return true;

    const organizerConditions: Prisma.EventWhereInput[] = [
      { createdById: actor.citizen.id },
      { managers: { some: { id: actor.citizen.id } } },
    ];
    if (actor.discordUserId !== null)
      organizerConditions.push({ discordCreatorId: actor.discordUserId });

    const event = await context.prisma.event.findFirst({
      where: {
        deletedAt: null,
        participationEnabled: true,
        OR: organizerConditions,
      },
      select: { id: true },
    });

    return event !== null;
  });
