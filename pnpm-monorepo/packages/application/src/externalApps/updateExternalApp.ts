import type { Prisma } from "@sam-monorepo/database/client";
import { AuditEventType, toExternalAppKey } from "@sam-monorepo/domain";
import { isDeepStrictEqual } from "node:util";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, rethrowUniqueConstraintFailed } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import {
  lockExternalApp,
  requireEditableExternalApp,
} from "./externalAppAccess.js";
import { ExternalAppErrorMessage } from "./externalAppErrors.js";
import { writeExternalAppIframeInTransaction } from "./externalAppIframeWrites.js";
import {
  externalAppFields,
  externalAppIframeInputSchema,
} from "./externalAppInputSchemas.js";
import {
  toExternalAppOutput,
  type ExternalAppOutput,
} from "./externalAppOutput.js";
import {
  EXTERNAL_APP_SELECT,
  toAuditExternalApp,
  type ExternalAppRow,
} from "./externalAppRows.js";

/** A field that is not given stays */
export const updateExternalAppInputSchema = z.object({
  external_app_id: idSchema.describe("The app from list_external_apps."),
  name: externalAppFields.name.optional(),
  slug: externalAppFields.slug
    .optional()
    .describe(
      "A change breaks all links to the previous path /app/external/<slug>. The favorites of the users move.",
    ),
  description: externalAppFields.description.optional(),
  icon: externalAppFields.icon.optional(),
  tags: externalAppFields.tags.optional(),
  is_featured: externalAppFields.is_featured.optional(),
  is_published: externalAppFields.is_published.optional(),
  iframe: externalAppIframeInputSchema
    .nullish()
    .describe(
      "The feature iframe. A field of it that is not given stays. pages and token replace their complete value. Null turns the feature off and deletes its settings, and then nobody can open the app.",
    ),
});

export type UpdateExternalAppInput = z.output<
  typeof updateExternalAppInputSchema
>;

const requireOnlyDescription = ({
  external_app_id: _externalAppId,
  description: _description,
  ...otherFields
}: UpdateExternalAppInput) => {
  if (Object.values(otherFields).some((value) => value !== undefined))
    throw new ForbiddenError(ExternalAppErrorMessage.OnlyDescriptionEditable);
};

/** The time of the first change to true stays */
const toTimestamp = (
  isSet: boolean | undefined,
  previousTimestamp: Date | null,
  now: Date,
) => {
  if (isSet === undefined) return previousTimestamp;

  return isSet ? (previousTimestamp ?? now) : null;
};

/**
 * The new key can have favorites from an app that had the slug before. They
 * go, because they are favorites of a different app.
 */
const moveFavoritesInTransaction = async (
  transaction: Prisma.TransactionClient,
  previousSlug: string,
  slug: string,
) => {
  await transaction.favorite.deleteMany({
    where: { appKey: toExternalAppKey(slug) },
  });
  await transaction.favorite.updateMany({
    where: { appKey: toExternalAppKey(previousSlug) },
    data: { appKey: toExternalAppKey(slug) },
  });
};

const updateInTransaction = async (
  transaction: Prisma.TransactionClient,
  context: ApplicationContext,
  actor: Actor,
  input: UpdateExternalAppInput,
): Promise<{
  readonly previousApp: ExternalAppRow;
  readonly app: ExternalAppRow;
}> => {
  const previousApp = await lockExternalApp(transaction, input.external_app_id);
  const now = context.now();

  if (input.iframe !== undefined)
    await writeExternalAppIframeInTransaction(
      transaction,
      context,
      previousApp.id,
      previousApp.iframe,
      input.iframe,
    );

  /** After the write of the iframe, thus the result has the new iframe */
  const app = await transaction.externalApp.update({
    where: { id: previousApp.id },
    data: {
      name: input.name,
      slug: input.slug,
      description: input.description,
      icon: input.icon,
      tags: input.tags,
      featuredAt: toTimestamp(input.is_featured, previousApp.featuredAt, now),
      publishedAt: toTimestamp(
        input.is_published,
        previousApp.publishedAt,
        now,
      ),
      updatedById: actor.citizen?.id ?? null,
    },
    select: EXTERNAL_APP_SELECT,
  });

  if (input.slug !== undefined && input.slug !== previousApp.slug)
    await moveFavoritesInTransaction(transaction, previousApp.slug, input.slug);

  return { previousApp, app };
};

/**
 * The team changes only the description. Only a real change writes an audit
 * event.
 *
 * @throws ForbiddenError when the actor cannot change the app or a given
 * field
 * @throws NotFoundError when the app does not exist, or the actor cannot see
 * it
 * @throws ValidationError when a different app has the name or the slug, and
 * the errors of `writeExternalAppIframeInTransaction()`
 */
export const updateExternalApp = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateExternalAppInput,
): Promise<ExternalAppOutput> =>
  withSpan(context, "updateExternalApp", async () => {
    const { permissions } = await requireEditableExternalApp(
      context,
      actor,
      input.external_app_id,
    );
    if (!permissions.canManage) requireOnlyDescription(input);

    const { previousApp, app } = await rethrowUniqueConstraintFailed(
      () =>
        context.prisma.$transaction((transaction) =>
          updateInTransaction(transaction, context, actor, input),
        ),
      ExternalAppErrorMessage.NameOrSlugTaken,
    );

    const previousExternalApp = toAuditExternalApp(previousApp);
    const newExternalApp = toAuditExternalApp(app);
    if (!isDeepStrictEqual(previousExternalApp, newExternalApp))
      await context.audit.create([
        {
          type: AuditEventType.EXTERNAL_APP_UPDATED,
          data: { externalAppId: app.id, previousExternalApp, newExternalApp },
          createdById: actor.userId,
        },
      ]);

    return toExternalAppOutput(context, actor, app);
  });
