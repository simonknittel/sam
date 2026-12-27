import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError } from "../errors.js";
import { idSchema } from "../pagination.js";
import {
  findAssignableUpload,
  requireOwnImageUpload,
} from "../uploads/assignableUpload.js";
import { UploadErrorMessage } from "../uploads/uploadErrors.js";
import { withSpan } from "../withSpan.js";
import {
  lockExternalApp,
  requireEditableExternalApp,
} from "./externalAppAccess.js";
import { EXTERNAL_APP_SELECT, toAuditExternalApp } from "./externalAppRows.js";

export const assignExternalAppImageInputSchema = z.object({
  external_app_id: idSchema,
  /** Null removes the image */
  upload_id: idSchema.nullable(),
});

export type AssignExternalAppImageInput = z.output<
  typeof assignExternalAppImageInputSchema
>;

export interface AssignExternalAppImageOutput {
  readonly probe_upload_id: string | null;
}

/**
 * The managers and the team. The author of an upload is a citizen, thus the
 * actor needs one.
 *
 * @throws ForbiddenError and NotFoundError the errors of
 * `requireEditableExternalApp()`, and for an upload of a different citizen
 */
export const assignExternalAppImage = (
  context: ApplicationContext,
  actor: Actor,
  input: AssignExternalAppImageInput,
): Promise<AssignExternalAppImageOutput> =>
  withSpan(context, "assignExternalAppImage", async () => {
    const citizen = requireCitizen(actor);
    await requireEditableExternalApp(context, actor, input.external_app_id);

    const upload = await findAssignableUpload(context, input.upload_id);
    if (input.upload_id !== null && !upload)
      throw new NotFoundError(UploadErrorMessage.UploadNotFound);
    if (upload) requireOwnImageUpload(upload, citizen);

    const { previousApp, app } = await context.prisma.$transaction(
      async (transaction) => {
        const previousApp = await lockExternalApp(
          transaction,
          input.external_app_id,
        );
        const app = await transaction.externalApp.update({
          where: { id: previousApp.id },
          data: { imageId: input.upload_id, updatedById: citizen.id },
          select: EXTERNAL_APP_SELECT,
        });

        return { previousApp, app };
      },
    );

    const previousExternalApp = toAuditExternalApp(previousApp);
    const newExternalApp = toAuditExternalApp(app);
    if (newExternalApp.imageId !== previousExternalApp.imageId)
      await context.audit.create([
        {
          type: AuditEventType.EXTERNAL_APP_UPDATED,
          data: {
            externalAppId: app.id,
            previousExternalApp,
            newExternalApp,
          },
          createdById: actor.userId,
        },
      ]);

    return { probe_upload_id: input.upload_id };
  });
