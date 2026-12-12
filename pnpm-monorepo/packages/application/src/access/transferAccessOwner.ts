import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
} from "@sam-monorepo/database/client";
import {
  ACTIVE_CITIZEN_WHERE,
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  toAuditAccessGrants,
  type AccessGrant,
  type AuditEventInput,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, ValidationError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { AccessErrorMessage } from "./accessErrors.js";
import { buildAccessGrantItemWhere } from "./accessGrantRows.js";
import { loadAccessTarget } from "./accessTargets.js";

/** The briefing pages have no owner: the managers of the event manage them */
export const transferAccessOwnerInputSchema = z.object({
  item_kind: z.enum([
    AccessItemKind.EventTemplate,
    AccessItemKind.WikiPage,
    AccessItemKind.Event,
    AccessItemKind.Task,
  ]),
  item_id: idSchema,
  new_owner_id: idSchema.describe(
    "The citizen who becomes the owner. The previous owner keeps only the access of the grants.",
  ),
});

export type TransferAccessOwnerInput = z.infer<
  typeof transferAccessOwnerInputSchema
>;

export interface TransferAccessOwnerOutput {
  readonly item_kind: TransferAccessOwnerInput["item_kind"];
  readonly item_id: string;
  readonly owner_id: string;
}

const isManageGrantOfCitizen = (
  { grantee, level }: AccessGrant,
  citizenId: string,
) =>
  grantee.kind === AccessGranteeKind.Citizen &&
  grantee.citizenId === citizenId &&
  level === AccessLevel.Manage;

/**
 * Only the owner and the holders of the override permission of the kind
 * transfer the owner (`event;manage` for events and templates, `wiki;manage`
 * for wiki pages, `task;manage` for tasks). The managers cannot. The new
 * owner must be a citizen that is not deleted. The grants stay, except the
 * Manage grant of the new owner: the owner manages already.
 */
export const transferAccessOwner = (
  context: ApplicationContext,
  actor: Actor,
  input: TransferAccessOwnerInput,
): Promise<TransferAccessOwnerOutput> =>
  withSpan(context, "transferAccessOwner", async () => {
    const target = await loadAccessTarget(context, actor, {
      kind: input.item_kind,
      id: input.item_id,
    });
    if (!target.canTransferOwner)
      throw new ForbiddenError("The user cannot transfer the owner");

    const output: TransferAccessOwnerOutput = {
      item_kind: input.item_kind,
      item_id: input.item_id,
      owner_id: input.new_owner_id,
    };
    /** Possibly a different tab or user transferred the item before */
    if (target.ownerId === input.new_owner_id) return output;

    const newOwner = await context.prisma.citizen.findFirst({
      where: { id: input.new_owner_id, ...ACTIVE_CITIZEN_WHERE },
      select: { id: true },
    });
    if (!newOwner) throw new ValidationError(AccessErrorMessage.OwnerNotFound);

    await target.validateOwner(newOwner.id);
    const removedGrantCount = await context.prisma.$transaction(
      async (transaction) => {
        const { count } = await transaction.accessGrant.deleteMany({
          where: {
            ...buildAccessGrantItemWhere({
              kind: input.item_kind,
              id: input.item_id,
            }),
            granteeKind: AccessGrantGranteeKind.citizen,
            granteeCitizenId: newOwner.id,
            level: AccessGrantLevel.manage,
          },
        });
        await target.writeOwner(transaction, newOwner.id);

        return count;
      },
    );

    const auditEvents: AuditEventInput[] = [
      {
        type: AuditEventType.ACCESS_OWNER_TRANSFERRED,
        data: {
          itemKind: input.item_kind,
          itemId: input.item_id,
          previousOwnerId: target.ownerId,
          newOwnerId: newOwner.id,
          ...target.auditScope,
        },
        createdById: actor.userId,
      },
    ];
    if (removedGrantCount > 0)
      auditEvents.push({
        type: AuditEventType.ACCESS_GRANTS_REPLACED,
        data: {
          itemKind: input.item_kind,
          itemId: input.item_id,
          previousGrants: toAuditAccessGrants(target.grants),
          grants: toAuditAccessGrants(
            target.grants.filter(
              (grant) => !isManageGrantOfCitizen(grant, newOwner.id),
            ),
          ),
          ...target.auditScope,
        },
        createdById: actor.userId,
      });
    await context.audit.create(auditEvents);

    return output;
  });
