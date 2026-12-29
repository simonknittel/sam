import {
  DATE_TIME_INPUT_DESCRIPTION,
  dateTimeInputSchema,
} from "@sam-monorepo/api-contract";
import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  NotFoundError,
  rethrowRecordNotFound,
  rethrowUniqueConstraintFailed,
} from "../errors.js";
import { idSchema } from "../pagination.js";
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

/** A field that is not given stays */
export const updateGamePatchInputSchema = z.object({
  game_patch_id: idSchema.describe("The patch from list_game_patches."),
  version: gamePatchVersionSchema.optional(),
  name: gamePatchNameSchema
    .nullish()
    .describe("Null or an empty text removes the name."),
  released_at: dateTimeInputSchema
    .optional()
    .describe(
      `The release on the LIVE servers. ${DATE_TIME_INPUT_DESCRIPTION}`,
    ),
  is_wipe: z
    .boolean()
    .optional()
    .describe("Whether the patch reset the progress of the players."),
});

export type UpdateGamePatchInput = z.output<typeof updateGamePatchInputSchema>;

/**
 * Only a real change writes the patch and an audit event.
 *
 * @throws NotFoundError when the patch does not exist
 * @throws ValidationError when a different patch has the version
 */
export const updateGamePatch = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateGamePatchInput,
): Promise<GamePatchOutput> =>
  withSpan(context, "updateGamePatch", async () => {
    requirePermission(actor, "gamePatch", "manage");

    const previousPatch = await context.prisma.gamePatch.findUnique({
      where: { id: input.game_patch_id },
      select: GAME_PATCH_SELECT,
    });
    if (!previousPatch) throw new NotFoundError(GamePatchErrorMessage.NotFound);

    const version = input.version ?? previousPatch.version;
    const name =
      input.name === undefined ? previousPatch.name : input.name || null;
    const releasedAt = input.released_at ?? previousPatch.releasedAt;
    const isWipe = input.is_wipe ?? previousPatch.isWipe;

    if (
      version === previousPatch.version &&
      name === previousPatch.name &&
      releasedAt.getTime() === previousPatch.releasedAt.getTime() &&
      isWipe === previousPatch.isWipe
    )
      return toGamePatchOutput(previousPatch);

    const patch = await rethrowRecordNotFound(
      () =>
        rethrowUniqueConstraintFailed(
          () =>
            context.prisma.gamePatch.update({
              where: { id: previousPatch.id },
              data: {
                version,
                name,
                releasedAt,
                isWipe,
                updatedById: actor.citizen?.id ?? null,
              },
              select: GAME_PATCH_SELECT,
            }),
          GamePatchErrorMessage.VersionTaken,
        ),
      GamePatchErrorMessage.NotFound,
    );

    await context.audit.create([
      {
        type: AuditEventType.GAME_PATCH_UPDATED,
        data: {
          gamePatchId: patch.id,
          previousVersion: previousPatch.version,
          newVersion: patch.version,
          previousName: previousPatch.name,
          newName: patch.name,
          previousReleasedAt: previousPatch.releasedAt,
          newReleasedAt: patch.releasedAt,
          previousIsWipe: previousPatch.isWipe,
          newIsWipe: patch.isWipe,
        },
        createdById: actor.userId,
      },
    ]);

    return toGamePatchOutput(patch);
  });
