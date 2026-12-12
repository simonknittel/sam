import type { Prisma } from "@sam-monorepo/database/client";
import { ACTIVE_CITIZEN_WHERE } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { getNotePermissionAttributes } from "../spynet/notePermissions.js";
import { loadNoteClassifications } from "../spynet/readableCitizenLogWhere.js";
import { loadCitizenLogDecisions } from "./citizenLogDecisions.js";
import { NO_OPEN_DECISIONS, type OpenDecisionSource } from "./openDecision.js";

/**
 * `confirmCitizenLog()` needs `note;confirm` for the note type and the
 * classification level of the note (see `authorizeCitizenLogOperation()`),
 * thus only a permission set with attributes can allow it. Only the
 * permissions count, thus the check needs no query.
 */
const mayRead = (actor: Actor) =>
  actor.authorize("citizen", "read") &&
  (actor.adminMode ||
    actor.permissionSets.some(
      (permissionSet) =>
        permissionSet.resource === "note" &&
        (permissionSet.operation === "confirm" ||
          permissionSet.operation === "manage"),
    ));

/**
 * The control is on the notes page of the citizen, which needs `citizen;read`
 * and shows a note with its control only with `note;read` (see
 * `findCitizenNoteTabs()`). The database cannot compare a note with the
 * permissions, thus the condition lists each classification whose open notes
 * the actor can read and confirm (like `getNoteClassificationConditions()`).
 * Null when there is none. The logs of a deleted citizen are read only (see
 * `requireActiveCitizenLog()`).
 */
const buildOpenNoteWhere = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<Prisma.CitizenLogWhereInput | null> => {
  const classifications = (await loadNoteClassifications(context)).filter(
    (classification) => {
      const attributes = getNotePermissionAttributes({
        ...classification,
        confirmed: null,
      });

      return (
        actor.authorize("note", "read", attributes) &&
        actor.authorize("note", "confirm", attributes)
      );
    },
  );
  if (classifications.length <= 0) return null;

  return {
    type: "note",
    confirmed: null,
    citizen: ACTIVE_CITIZEN_WHERE,
    OR: classifications.map((classification) => ({ ...classification })),
  };
};

export const NOTE_DECISIONS: OpenDecisionSource = {
  mayRead,
  load: async (context, actor) => {
    const where = await buildOpenNoteWhere(context, actor);

    return where ? loadCitizenLogDecisions(context, where) : NO_OPEN_DECISIONS;
  },
};
