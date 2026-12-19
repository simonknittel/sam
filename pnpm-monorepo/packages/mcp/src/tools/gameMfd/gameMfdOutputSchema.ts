import type {
  Actor,
  GameMfdDashboardDetails,
  SavedGameMfdDashboard,
} from "@sam-monorepo/application";
import { AccessGranteeKind, isEveryoneGrant } from "@sam-monorepo/domain";
import * as z from "zod";
import { citizenReferenceSchema, dateTimeOutputSchema } from "../../schemas.js";

/** The rule of the app, see `requireGameMfdUse()` */
export const isGameMfdToolVisible = (actor: Actor) =>
  actor.authorize("remoteControlProgram", "use") && actor.citizen !== null;

/** The output of each tool that writes a configuration */
export const savedDashboardOutputSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  updated_at: dateTimeOutputSchema.describe(
    "The expected_updated_at of the next update_game_mfd_dashboard.",
  ),
});

export const toSavedDashboardOutput = ({
  id,
  name,
  updatedAt,
}: SavedGameMfdDashboard): z.input<typeof savedDashboardOutputSchema> => ({
  id,
  name,
  updated_at: updatedAt.toISOString(),
});

/** Who sees the dashboard besides the owner and the admins of the app */
export const dashboardSharesOutputSchema = z.strictObject({
  everyone: z.boolean().describe("True: everyone who can use the Game MFD."),
  citizens: z.array(citizenReferenceSchema),
  role_ids: z.array(z.string()).describe("The roles whose members see it."),
});

export const toDashboardSharesOutput = ({
  grants,
  grantedCitizens,
}: Pick<GameMfdDashboardDetails, "grants" | "grantedCitizens">): z.input<
  typeof dashboardSharesOutputSchema
> => ({
  everyone: grants.some(isEveryoneGrant),
  citizens: grantedCitizens,
  role_ids: grants.flatMap(({ grantee }) =>
    grantee.kind === AccessGranteeKind.Role ? [grantee.roleId] : [],
  ),
});
