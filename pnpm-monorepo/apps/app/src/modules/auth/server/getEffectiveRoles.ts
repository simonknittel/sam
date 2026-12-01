import { withTrace } from "@/modules/tracing/utils/withTrace";
import { getEffectiveRolesOfCitizen } from "@sam-monorepo/application";
import { prisma } from "@sam-monorepo/database";
import type { Citizen } from "@sam-monorepo/database/client";
import { cache } from "react";

export type { EffectiveRoles } from "@sam-monorepo/application";

/**
 * Loads the role assignments of a citizen for the session callback. The
 * session carries the result, thus the actor of the use cases (`toActor()`)
 * needs no query of its own.
 *
 * React `cache` keeps the result only while React renders. A server action
 * or a route handler makes a new query for each read of the session.
 */
export const getEffectiveRoles = cache(
  withTrace("getEffectiveRoles", (citizenId: Citizen["id"]) =>
    getEffectiveRolesOfCitizen(prisma, citizenId),
  ),
);
