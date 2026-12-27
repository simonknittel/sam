import {
  AuditEventType,
  toAuditAccessGrants,
  toExternalAppKey,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { toAccessGrants } from "../access/accessGrantRows.js";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { lockExternalApp } from "./externalAppAccess.js";
import { toAuditExternalApp } from "./externalAppRows.js";

export const deleteExternalAppInputSchema = z.object({
  external_app_id: idSchema.describe("The app from list_external_apps."),
});

export type DeleteExternalAppInput = z.output<
  typeof deleteExternalAppInputSchema
>;

export interface DeleteExternalAppOutput {
  readonly id: string;
  readonly name: string;
}

/**
 * The settings of the features and the grants go with the app (cascade)
 *
 * @throws NotFoundError when the app does not exist
 */
export const deleteExternalApp = (
  context: ApplicationContext,
  actor: Actor,
  input: DeleteExternalAppInput,
): Promise<DeleteExternalAppOutput> =>
  withSpan(context, "deleteExternalApp", async () => {
    requirePermission(actor, "externalApp", "manage");

    const app = await context.prisma.$transaction(async (transaction) => {
      const app = await lockExternalApp(transaction, input.external_app_id);
      await transaction.externalApp.delete({
        where: { id: app.id },
        select: { id: true },
      });
      await transaction.favorite.deleteMany({
        where: { appKey: toExternalAppKey(app.slug) },
      });

      return app;
    });

    await context.audit.create([
      {
        type: AuditEventType.EXTERNAL_APP_DELETED,
        data: {
          externalAppId: app.id,
          externalApp: toAuditExternalApp(app),
          grants: toAuditAccessGrants(toAccessGrants(app.accessGrants)),
        },
        createdById: actor.userId,
      },
    ]);

    return { id: app.id, name: app.name };
  });
