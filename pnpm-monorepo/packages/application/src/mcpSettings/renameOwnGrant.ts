import type { renameOwnGrantInputSchema } from "@sam-monorepo/api-contract";
import { AuditEventType } from "@sam-monorepo/domain";
import type * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError } from "../errors.js";
import { requireMcpAccess } from "../mcpAccess.js";
import { withSpan } from "../withSpan.js";
import { getOwnMcpGrantWhere } from "./ownMcpGrant.js";

export const renameOwnGrant = (
  context: ApplicationContext,
  actor: Actor,
  input: z.infer<typeof renameOwnGrantInputSchema>,
): Promise<void> =>
  withSpan(context, "renameOwnGrant", async () => {
    requireMcpAccess(actor);
    const customName = input.custom_name || null;

    const grant = await context.prisma.oAuthGrant.findFirst({
      where: { id: input.grant_id, ...getOwnMcpGrantWhere(context, actor) },
      select: { id: true, clientId: true, customName: true },
    });
    if (!grant) throw new NotFoundError("The grant does not exist");

    if (grant.customName === customName) return;

    // The last of two parallel renames wins
    const { count } = await context.prisma.oAuthGrant.updateMany({
      where: { id: grant.id, revokedAt: null },
      data: { customName },
    });
    // A parallel request revoked the grant first
    if (count === 0) throw new NotFoundError("The grant does not exist");

    await context.audit.create([
      {
        type: AuditEventType.OAUTH_GRANT_RENAMED,
        data: {
          grantId: grant.id,
          clientId: grant.clientId,
          customName,
        },
        createdById: actor.userId,
      },
    ]);
  });
