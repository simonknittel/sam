import {
  STATE_CAPABILITY_IDS,
  stateFieldPathSchema,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { loadReadAccessOfViewerToCapability } from "../access/loadReadAccess.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";
import { createVisibleTimeFilters } from "../access/visibleTimeFilters.js";
import { findFieldGameEnvironments } from "./fieldHistoryQueries.js";

/**
 * The launcher has approximately 5 game environments (for example LIVE,
 * PTU, EPTU and TECH-PREVIEW). The limit bounds the result when a runtime
 * uploads many different values.
 */
const MAXIMUM_GAME_ENVIRONMENTS = 50;

export const listStateFieldGameEnvironmentsInputSchema = z.object({
  capability_id: z.enum(STATE_CAPABILITY_IDS),
  field_path: stateFieldPathSchema,
  owner_citizen_id: idSchema,
});

export type ListStateFieldGameEnvironmentsInput = z.output<
  typeof listStateFieldGameEnvironmentsInputSchema
>;

export interface StateFieldGameEnvironments {
  /**
   * Sorted by the name. Null is the history without a game environment, and
   * comes last.
   */
  readonly gameEnvironments: (string | null)[];
  /** True when the history has more game environments than the list contains */
  readonly hasMoreGameEnvironments: boolean;
}

/**
 * The game environments of the history of one field of a state of one owner, in
 * the times that the viewer can read now (see `readStateFieldHistory()`). A consumer uses it to show the game
 * environments that a read can select. Like `listOwnersOfViewer()`, it
 * describes the data and gives no values (decision 46). Empty when the
 * viewer cannot read the history of the owner.
 *
 * @throws ForbiddenError without a citizen, without
 * `remoteControlProgram;use`, for an admin who assumes the user, or when the
 * switch turned off the Remote Control Program (the message of
 * `RemoteControlProgramErrorMessage`)
 */
export const listStateFieldGameEnvironments = (
  context: ApplicationContext,
  actor: Actor,
  input: ListStateFieldGameEnvironmentsInput,
): Promise<StateFieldGameEnvironments> =>
  withSpan(context, "listStateFieldGameEnvironments", async () => {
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

    const gameEnvironments = await findFieldGameEnvironments(
      context.prisma,
      {
        ownerCitizenId: input.owner_citizen_id,
        capabilityId: input.capability_id,
        fieldPath: input.field_path,
        times: filters.map(({ time }) => time),
      },
      MAXIMUM_GAME_ENVIRONMENTS + 1,
    );

    return {
      gameEnvironments: gameEnvironments.slice(0, MAXIMUM_GAME_ENVIRONMENTS),
      hasMoreGameEnvironments:
        gameEnvironments.length > MAXIMUM_GAME_ENVIRONMENTS,
    };
  });
