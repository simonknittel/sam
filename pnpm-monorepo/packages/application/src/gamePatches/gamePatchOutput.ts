import type { Prisma } from "@sam-monorepo/database/client";

export interface GamePatchOutput {
  readonly id: string;
  readonly version: string;
  readonly name: string | null;
  readonly released_at: string;
  readonly is_wipe: boolean;
}

export const GAME_PATCH_SELECT = {
  id: true,
  version: true,
  name: true,
  releasedAt: true,
  isWipe: true,
} as const satisfies Prisma.GamePatchSelect;

type GamePatchRow = Prisma.GamePatchGetPayload<{
  select: typeof GAME_PATCH_SELECT;
}>;

export const toGamePatchOutput = (patch: GamePatchRow): GamePatchOutput => ({
  id: patch.id,
  version: patch.version,
  name: patch.name,
  released_at: patch.releasedAt.toISOString(),
  is_wipe: patch.isWipe,
});
