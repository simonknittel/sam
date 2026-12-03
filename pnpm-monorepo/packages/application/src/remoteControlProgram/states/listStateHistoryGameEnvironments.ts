import { STATE_CAPABILITY_IDS } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { loadReadAccessOfViewerToCapability } from "../access/loadReadAccess.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";
import { createVisibleTimeFilters } from "../access/visibleTimeFilters.js";
import { findHistoryGameEnvironments } from "./stateHistoryQueries.js";

/**
 * The launcher has approximately 5 game environments (for example LIVE,
 * PTU, EPTU and TECH-PREVIEW). The limit bounds the result when a runtime
 * uploads many different values.
 */
const MAXIMUM_GAME_ENVIRONMENTS = 50;

export const listStateHistoryGameEnvironmentsInputSchema = z.object({
  capability_id: z.enum(STATE_CAPABILITY_IDS),
  owner_citizen_id: idSchema,
});

export type ListStateHistoryGameEnvironmentsInput = z.output<
  typeof listStateHistoryGameEnvironmentsInputSchema
>;

export interface StateHistoryGameEnvironments {
  /**
   * Sorted by the name. Null is the rows without a game environment, and
   * comes last.
   */
  readonly gameEnvironments: (string | null)[];
  /** True when the rows have more game environments than the list contains */
  readonly hasMoreGameEnvironments: boolean;
}

/**
 * The game environments of the history of one state capability of one
 * owner, in the rows that the viewer can read now (the same rows as
 * `readStateHistory()` without a time window). A consumer uses it to show the
 * game environments that a read can select. Like `listSharingOwners()`, it
 * describes the data and gives no values (decision 46). Empty when the
 * viewer cannot read the history of the owner.
 *
 * @throws ForbiddenError without a citizen, without
 * `remoteControlProgram;use`, for an admin who assumes the user, or when the
 * switch turned off the Remote Control Program (the message of
 * `RemoteControlProgramErrorMessage`)
 */
export const listStateHistoryGameEnvironments = (
  context: ApplicationContext,
  actor: Actor,
  input: ListStateHistoryGameEnvironmentsInput,
): Promise<StateHistoryGameEnvironments> =>
  withSpan(context, "listStateHistoryGameEnvironments", async () => {
    const { accessByOwnerCitizenId } = await loadReadAccessOfViewerToCapability(
      context,
      actor,
      {
        capabilityId: input.capability_id,
        ownerCitizenIds: [input.owner_citizen_id],
      },
    );
    requireViewerReadAccess(accessByOwnerCitizenId);

    const filters = createVisibleTimeFilters(
      accessByOwnerCitizenId,
      {},
      context.now(),
    );
    if (filters.length === 0)
      return { gameEnvironments: [], hasMoreGameEnvironments: false };

    const gameEnvironments = await findHistoryGameEnvironments(context.prisma, {
      capabilityId: input.capability_id,
      filters,
      limit: MAXIMUM_GAME_ENVIRONMENTS + 1,
    });

    return {
      gameEnvironments: gameEnvironments.slice(0, MAXIMUM_GAME_ENVIRONMENTS),
      hasMoreGameEnvironments:
        gameEnvironments.length > MAXIMUM_GAME_ENVIRONMENTS,
    };
  });
