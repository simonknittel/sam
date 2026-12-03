import type { Actor } from "@sam-monorepo/application";
import * as z from "zod";
import { dateTimeOutputSchema } from "../../schemas.js";

export const canManageGamePatches = (actor: Actor) =>
  actor.authorize("gamePatch", "manage");

export const gamePatchOutputSchema = z.strictObject({
  id: z.string(),
  version: z.string().describe("For example 4.10.3, without the prefix Alpha."),
  name: z.string().nullable(),
  released_at: dateTimeOutputSchema,
  is_wipe: z
    .boolean()
    .describe("Whether the patch reset the progress of the players."),
});
