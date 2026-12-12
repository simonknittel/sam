import type { FavoriteSubject } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { FAVORITE_SUBJECT_RULES } from "./favoriteSubjects.js";

/**
 * The ids of the subjects of one kind that the actor saved, oldest first. The
 * ids are not filtered: the callers resolve them against the subjects that
 * the actor can see (see `FAVORITE_SUBJECT_RULES`).
 */
export const findOwnFavoriteSubjectIds = async (
  context: ApplicationContext,
  actor: Actor,
  subject: FavoriteSubject,
): Promise<string[]> => {
  const citizenId = actor.citizen?.id;
  if (!citizenId) return [];

  const { column } = FAVORITE_SUBJECT_RULES[subject];
  const favorites = await context.prisma.favorite.findMany({
    where: { citizenId, [column]: { not: null } },
    select: { [column]: true },
    orderBy: { createdAt: "asc" },
  });

  return favorites.flatMap((favorite) => favorite[column] ?? []);
};
