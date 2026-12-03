import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  cursorSchema,
  pageLimitSchema,
  paginateByDatabaseCursor,
} from "../pagination.js";
import {
  GAME_PATCH_SELECT,
  toGamePatchOutput,
  type GamePatchOutput,
} from "./gamePatchOutput.js";

export const listGamePatchesInputSchema = z.object({
  limit: pageLimitSchema,
  cursor: cursorSchema.optional(),
});

export type ListGamePatchesInput = z.output<typeof listGamePatchesInputSchema>;

export interface ListGamePatchesOutput {
  readonly patches: GamePatchOutput[];
  readonly next_cursor: string | null;
}

/** Needs no permission: the patches are public facts of the game */
export const listGamePatches = async (
  context: ApplicationContext,
  _actor: Actor,
  input: ListGamePatchesInput,
): Promise<ListGamePatchesOutput> => {
  const page = await paginateByDatabaseCursor(
    { cursor: input.cursor, pageSize: input.limit },
    (cursorArguments) =>
      context.prisma.gamePatch.findMany({
        select: GAME_PATCH_SELECT,
        orderBy: [{ releasedAt: "asc" }, { id: "asc" }],
        ...cursorArguments,
      }),
    async (id) => (await context.prisma.gamePatch.count({ where: { id } })) > 0,
  );

  return {
    patches: page.items.map(toGamePatchOutput),
    next_cursor: page.nextCursor,
  };
};
