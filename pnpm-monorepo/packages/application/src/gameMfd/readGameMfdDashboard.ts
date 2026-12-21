import { AccessGrantLevel } from "@sam-monorepo/database/client";
import {
  listDashboardGroupCitizenIds,
  type AccessCapabilities,
  type AccessGrant,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { getAccessOwner, toAccessGrants } from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import {
  toCitizenReference,
  toCitizenReferences,
  type CitizenReference,
} from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { requireReadableGameMfdDashboard } from "./gameMfdDashboardAccess.js";
import {
  parseStoredGameMfdDashboard,
  type GameMfdDashboardConfiguration,
} from "./gameMfdDashboardConfiguration.js";
import { findGameMfdGroupCitizens } from "./gameMfdGroupCitizens.js";

export const readGameMfdDashboardInputSchema = z.object({
  dashboard_id: idSchema,
});

export type ReadGameMfdDashboardInput = z.output<
  typeof readGameMfdDashboardInputSchema
>;

export interface GameMfdDashboardDetails extends GameMfdDashboardConfiguration {
  readonly id: string;
  readonly name: string;
  /** Null: no owner */
  readonly owner: CitizenReference | null;
  /** Without the owner grant */
  readonly grants: AccessGrant[];
  /** The citizens of the grants, without the deleted citizens */
  readonly grantedCitizens: CitizenReference[];
  /**
   * The selected citizens of all group widgets, in the order of
   * `listDashboardGroupCitizenIds()`, without the deleted citizens. The view
   * and the editor show their names, also without a grant of the citizen.
   */
  readonly groupCitizens: CitizenReference[];
  readonly permissions: AccessCapabilities;
  /** The editor sends it back with the save (`expected_updated_at`) */
  readonly updatedAt: Date;
}

/**
 * The configuration of one dashboard. It contains no data of the game: each
 * viewer reads the own data with `watchGameMfdStates()`, and the data of the
 * citizens of the group widgets with `watchGameMfdGroupStates()`.
 *
 * @throws ForbiddenError and NotFoundError the errors of
 * `requireReadableGameMfdDashboard()`
 */
export const readGameMfdDashboard = (
  context: ApplicationContext,
  actor: Actor,
  input: ReadGameMfdDashboardInput,
): Promise<GameMfdDashboardDetails> =>
  withSpan(context, "readGameMfdDashboard", async () => {
    const { dashboard, permissions } = await requireReadableGameMfdDashboard(
      context,
      actor,
      input.dashboard_id,
    );
    const configuration = parseStoredGameMfdDashboard(dashboard);

    return {
      ...configuration,
      id: dashboard.id,
      name: dashboard.name,
      owner: toCitizenReference(getAccessOwner(dashboard.accessGrants)),
      grants: toAccessGrants(dashboard.accessGrants),
      grantedCitizens: toCitizenReferences(
        dashboard.accessGrants.flatMap(({ level, granteeCitizen }) =>
          granteeCitizen && level !== AccessGrantLevel.owner
            ? [granteeCitizen]
            : [],
        ),
      ),
      groupCitizens: await findGameMfdGroupCitizens(
        context,
        listDashboardGroupCitizenIds(configuration.document),
      ),
      permissions,
      updatedAt: dashboard.updatedAt,
    };
  });
