import { ACTIVE_CITIZEN_WHERE } from "@sam-monorepo/domain";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";

/**
 * The selected citizens of group widgets in the order of the ids, without
 * the deleted citizens and the ids of no citizen. One query.
 */
export const findGameMfdGroupCitizens = async (
  context: ApplicationContext,
  citizenIds: readonly string[],
): Promise<CitizenReference[]> => {
  if (citizenIds.length <= 0) return [];

  const citizens = await context.prisma.citizen.findMany({
    where: { id: { in: [...citizenIds] }, ...ACTIVE_CITIZEN_WHERE },
    select: { id: true, handle: true },
  });
  const citizensById = new Map(
    citizens.map((citizen) => [citizen.id, citizen]),
  );

  return citizenIds.flatMap((citizenId) => citizensById.get(citizenId) ?? []);
};
