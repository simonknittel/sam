import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
} from "@sam-monorepo/database/client";
import {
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
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { requireActiveCitizens } from "../spynet/requireActiveCitizens.js";
import { withSpan } from "../withSpan.js";
import { AccessErrorMessage } from "./accessErrors.js";
import { buildAccessGrantItemWhere } from "./accessGrantRows.js";
import { lockAccessItem } from "./accessItemLock.js";
import { loadAccessTarget } from "./accessTargets.js";

/** The permission dialog of a wiki page changes its owner */
export const transferAccessOwnerInputSchema = z.object({
  item_kind: z.enum([
    AccessItemKind.EventTemplate,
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
 * transfer the owner (`event;manage` for events and templates, `task;manage`
 * for tasks). The managers cannot. The new owner must be a citizen that is
 * not deleted. The grants stay, except the Manage grant of the new owner:
 * the owner manages already. A transfer that started from an owner who is
 * no longer the owner fails as a conflict.
 */
export const transferAccessOwner = (
  context: ApplicationContext,
  actor: Actor,
  input: TransferAccessOwnerInput,
): Promise<TransferAccessOwnerOutput> =>
  withSpan(context, "transferAccessOwner", async () => {
    const item = { kind: input.item_kind, id: input.item_id };
    const target = await loadAccessTarget(context, actor, item);
    if (!target.canTransferOwner)
      throw new ForbiddenError("The user cannot transfer the owner");

    const output: TransferAccessOwnerOutput = {
      item_kind: input.item_kind,
      item_id: input.item_id,
      owner_id: input.new_owner_id,
    };
    /** Possibly a different tab or user transferred the item before */
    if (target.ownerId === input.new_owner_id) return output;

    await requireActiveCitizens(
      context,
      [input.new_owner_id],
      AccessErrorMessage.OwnerNotFound,
    );
    await target.validateOwner(input.new_owner_id);

    const { previousGrants, grants } = await context.prisma.$transaction(
      async (transaction) => {
        const current = await lockAccessItem(transaction, item);
        if (!current) throw new NotFoundError(target.notFoundMessage);
        if (current.ownerId !== target.ownerId)
          throw new ConflictError(AccessErrorMessage.OwnerChanged);

        await transaction.accessGrant.deleteMany({
          where: {
            ...buildAccessGrantItemWhere(item),
            granteeKind: AccessGrantGranteeKind.citizen,
            granteeCitizenId: input.new_owner_id,
            level: AccessGrantLevel.manage,
          },
        });
        await target.writeOwner(
          transaction,
          current.ownerId,
          input.new_owner_id,
        );

        return {
          previousGrants: current.grants,
          grants: current.grants.filter(
            (grant) => !isManageGrantOfCitizen(grant, input.new_owner_id),
          ),
        };
      },
    );

    const auditEvents: AuditEventInput[] = [
      {
        type: AuditEventType.ACCESS_OWNER_TRANSFERRED,
        data: {
          itemKind: input.item_kind,
          itemId: input.item_id,
          previousOwnerId: target.ownerId,
          newOwnerId: input.new_owner_id,
          ...target.auditScope,
        },
        createdById: actor.userId,
      },
    ];
    if (grants.length !== previousGrants.length)
      auditEvents.push({
        type: AuditEventType.ACCESS_GRANTS_REPLACED,
        data: {
          itemKind: input.item_kind,
          itemId: input.item_id,
          previousGrants: toAuditAccessGrants(previousGrants),
          grants: toAuditAccessGrants(grants),
          ...target.auditScope,
        },
        createdById: actor.userId,
      });
    await context.audit.create(auditEvents);

    return output;
  });
