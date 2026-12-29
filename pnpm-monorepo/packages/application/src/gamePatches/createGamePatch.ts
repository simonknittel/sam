import {
  DATE_TIME_INPUT_DESCRIPTION,
  dateTimeInputSchema,
} from "@sam-monorepo/api-contract";
import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { rethrowUniqueConstraintFailed } from "../errors.js";
import { withSpan } from "../withSpan.js";
import { GamePatchErrorMessage } from "./gamePatchErrors.js";
import {
  gamePatchNameSchema,
  gamePatchVersionSchema,
} from "./gamePatchInputSchemas.js";
import {
  GAME_PATCH_SELECT,
  toGamePatchOutput,
  type GamePatchOutput,
} from "./gamePatchOutput.js";

export const createGamePatchInputSchema = z.object({
  version: gamePatchVersionSchema,
  name: gamePatchNameSchema
    .nullish()
    .describe(
      "The name of the patch, for example Vanduul Incursion. Null or an empty text gives no name.",
    ),
  released_at: dateTimeInputSchema.describe(
    `The release on the LIVE servers. ${DATE_TIME_INPUT_DESCRIPTION}`,
  ),
  is_wipe: z
    .boolean()
    .default(false)
    .describe("Whether the patch reset the progress of the players."),
});

export type CreateGamePatchInput = z.output<typeof createGamePatchInputSchema>;

/** @throws ValidationError when a patch with the version exists already */
export const createGamePatch = (
  context: ApplicationContext,
  actor: Actor,
  input: CreateGamePatchInput,
): Promise<GamePatchOutput> =>
  withSpan(context, "createGamePatch", async () => {
    requirePermission(actor, "gamePatch", "manage");

    const citizenId = actor.citizen?.id ?? null;

    const patch = await rethrowUniqueConstraintFailed(
      () =>
        context.prisma.gamePatch.create({
          data: {
            version: input.version,
            name: input.name || null,
            releasedAt: input.released_at,
            isWipe: input.is_wipe,
            createdById: citizenId,
            updatedById: citizenId,
          },
          select: GAME_PATCH_SELECT,
        }),
      GamePatchErrorMessage.VersionTaken,
    );

    await context.audit.create([
      {
        type: AuditEventType.GAME_PATCH_CREATED,
        data: {
          gamePatchId: patch.id,
          version: patch.version,
          name: patch.name,
          releasedAt: patch.releasedAt,
          isWipe: patch.isWipe,
        },
        createdById: actor.userId,
      },
    ]);

    return toGamePatchOutput(patch);
  });
