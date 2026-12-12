import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { getOrganizedEventsWhere } from "../events/eventManageRules.js";
import { withSpan } from "../withSpan.js";
import { hasLineupPermissions } from "./lineupGuards.js";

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
    if (!hasLineupPermissions(actor) || actor.citizen === null) return false;

    if (actor.authorize("othersEventPosition", "manage")) return true;

    const event = await context.prisma.event.findFirst({
      where: {
        AND: [
          { deletedAt: null, participationEnabled: true },
          getOrganizedEventsWhere(actor),
        ],
      },
      select: { id: true },
    });

    return event !== null;
  });
