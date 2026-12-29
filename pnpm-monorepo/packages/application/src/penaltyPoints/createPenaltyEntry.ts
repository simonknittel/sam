import {
  PenaltyEntryErrorMessage,
  type createPenaltyEntryInputSchema,
  type PenaltyEntryOutput,
} from "@sam-monorepo/api-contract";
import { AuditEventType, NotificationKind } from "@sam-monorepo/domain";
import type * as z from "zod";
import { requireCitizen, requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, NotFoundError } from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { CitizenErrorMessage } from "../spynet/citizenErrors.js";
import { withSpan } from "../withSpan.js";
import {
  PENALTY_ENTRY_SELECT,
  toPenaltyEntryOutput,
} from "./penaltyEntryOutput.js";

/** Also needs `citizen;read`, like the citizen picker of the form */
export const createPenaltyEntry = (
  context: ApplicationContext,
  actor: Actor,
  input: z.infer<typeof createPenaltyEntryInputSchema>,
): Promise<PenaltyEntryOutput> =>
  withSpan(context, "createPenaltyEntry", async () => {
    requirePermission(actor, "penaltyEntry", "create");
    requirePermission(actor, "citizen", "read");
    const author = requireCitizen(actor);

    const citizen = await context.prisma.citizen.findUnique({
      where: { id: input.citizen_id },
      select: { deletedAt: true },
    });
    if (!citizen) throw new NotFoundError(CitizenErrorMessage.NotFound);
    if (citizen.deletedAt)
      throw new ConflictError(PenaltyEntryErrorMessage.CitizenDeleted);

    const expiresAt = input.expires_at ?? null;

    const entry = await context.prisma.penaltyEntry.create({
      data: {
        createdBy: { connect: { id: author.id } },
        citizen: { connect: { id: input.citizen_id } },
        points: input.points,
        reason: input.reason,
        expiresAt,
      },
      select: PENALTY_ENTRY_SELECT,
    });

    await context.audit.create([
      {
        type: AuditEventType.PENALTY_ENTRY_CREATED,
        data: {
          penaltyEntryId: entry.id,
          citizenId: entry.citizen.id,
          points: input.points,
          reason: input.reason || null,
          expiresAt,
        },
        createdById: actor.userId,
      },
    ]);

    if (entry.citizen.id !== author.id)
      await triggerNotificationsAfterSave(context, [
        {
          type: NotificationKind.PenaltyEntryCreated,
          payload: { penaltyEntryId: entry.id },
        },
      ]);

    return toPenaltyEntryOutput(entry);
  });
