import type { Prisma } from "@sam-monorepo/database/client";
import { ACTIVE_CITIZEN_WHERE, IDENTITY_LOG_TYPES } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { getReadableCitizenLogWhere } from "../spynet/readableCitizenLogWhere.js";
import { loadCitizenLogDecisions } from "./citizenLogDecisions.js";
import type { OpenDecisionSource } from "./openDecision.js";

/**
 * `confirmCitizenLog()` needs the permission `<type>;confirm` (see
 * `authorizeCitizenLogOperation()`). The decision is on the profile of the
 * citizen, which needs `citizen;read`.
 */
const mayRead = (actor: Actor) =>
  actor.authorize("citizen", "read") &&
  IDENTITY_LOG_TYPES.some((type) => actor.authorize(type, "confirm"));

/**
 * An identity log without a decision is readable only with the permission to
 * confirm its type, and the profile shows a Discord ID or a TeamSpeak ID only
 * with its read permission (see `getReadableCitizenLogWhere()`). The logs of a
 * deleted citizen are read only (see `requireActiveCitizenLog()`).
 */
const buildOpenIdentityLogWhere = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<Prisma.CitizenLogWhereInput> => ({
  AND: [
    await getReadableCitizenLogWhere(context, actor, IDENTITY_LOG_TYPES),
    { confirmed: null, citizen: ACTIVE_CITIZEN_WHERE },
  ],
});

export const IDENTITY_REPORT_DECISIONS: OpenDecisionSource = {
  mayRead,
  load: async (context, actor) =>
    loadCitizenLogDecisions(
      context,
      await buildOpenIdentityLogWhere(context, actor),
    ),
};
