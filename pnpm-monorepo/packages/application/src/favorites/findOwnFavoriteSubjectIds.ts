import type { FavoriteSubject } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { FAVORITE_SUBJECT_RULES } from "./favoriteSubjects.js";

/**
 * The ids of the subjects of one kind that the actor saved. Not filtered, see
 * `FAVORITE_SUBJECT_RULES`.
 */
export const findOwnFavoriteSubjectIds = async (
  context: ApplicationContext,
  actor: Actor,
  subject: FavoriteSubject,
): Promise<ReadonlySet<string>> => {
  const citizenId = actor.citizen?.id;
  if (!citizenId) return new Set();

  const { column } = FAVORITE_SUBJECT_RULES[subject];
  const favorites = await context.prisma.favorite.findMany({
    where: { citizenId, [column]: { not: null } },
    select: { [column]: true },
  });

  return new Set(favorites.flatMap((favorite) => favorite[column] ?? []));
};
