import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { rethrowRecordNotFound } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { GamePatchErrorMessage } from "./gamePatchErrors.js";
import {
  GAME_PATCH_SELECT,
  toGamePatchOutput,
  type GamePatchOutput,
} from "./gamePatchOutput.js";

export const deleteGamePatchInputSchema = z.object({
  game_patch_id: idSchema.describe("The patch from list_game_patches."),
});

export type DeleteGamePatchInput = z.output<typeof deleteGamePatchInputSchema>;

/** @throws NotFoundError when the patch does not exist */
export const deleteGamePatch = (
  context: ApplicationContext,
  actor: Actor,
  input: DeleteGamePatchInput,
): Promise<GamePatchOutput> =>
  withSpan(context, "deleteGamePatch", async () => {
    requirePermission(actor, "gamePatch", "manage");

    const patch = await rethrowRecordNotFound(
      () =>
        context.prisma.gamePatch.delete({
          where: { id: input.game_patch_id },
          select: GAME_PATCH_SELECT,
        }),
      GamePatchErrorMessage.NotFound,
    );

    await context.audit.create([
      {
        type: AuditEventType.GAME_PATCH_DELETED,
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
