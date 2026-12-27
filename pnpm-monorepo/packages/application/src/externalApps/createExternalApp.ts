import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
} from "@sam-monorepo/database/client";
import {
  AuditEventType,
  DEFAULT_EXTERNAL_APP_ICON,
  slugify,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { rethrowUniqueConstraintFailed } from "../errors.js";
import { withSpan } from "../withSpan.js";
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
import { EXTERNAL_APP_SELECT, toAuditExternalApp } from "./externalAppRows.js";

export const createExternalAppInputSchema = z.object({
  name: externalAppFields.name,
  slug: externalAppFields.slug
    .optional()
    .describe(
      "The path of the app is /app/external/<slug>. Lowercase letters, digits and single dashes. Without it, the name gives the slug.",
    ),
  description: externalAppFields.description.optional(),
  icon: externalAppFields.icon.default(DEFAULT_EXTERNAL_APP_ICON),
  tags: externalAppFields.tags.default([]),
  is_featured: externalAppFields.is_featured.default(false),
  is_published: externalAppFields.is_published.default(false),
  iframe: externalAppIframeInputSchema
    .nullish()
    .describe(
      "The feature iframe: SAM shows the pages of the app. Give pages. Without it, nobody can open the app.",
    ),
});

export type CreateExternalAppInput = z.output<
  typeof createExternalAppInputSchema
>;

/**
 * Everyone can open the new app after its publication: a restriction to
 * roles is a change of the access
 *
 * @throws ValidationError when a different app has the name or the slug, and
 * the errors of `writeExternalAppIframeInTransaction()`
 */
export const createExternalApp = (
  context: ApplicationContext,
  actor: Actor,
  input: CreateExternalAppInput,
): Promise<ExternalAppOutput> =>
  withSpan(context, "createExternalApp", async () => {
    requirePermission(actor, "externalApp", "manage");

    const citizenId = actor.citizen?.id ?? null;
    const now = context.now();

    const app = await rethrowUniqueConstraintFailed(
      () =>
        context.prisma.$transaction(async (transaction) => {
          const { id } = await transaction.externalApp.create({
            data: {
              name: input.name,
              slug: input.slug ?? slugify(input.name),
              description: input.description,
              icon: input.icon,
              tags: input.tags,
              featuredAt: input.is_featured ? now : null,
              publishedAt: input.is_published ? now : null,
              createdById: citizenId,
              updatedById: citizenId,
              accessGrants: {
                create: {
                  granteeKind: AccessGrantGranteeKind.everyone,
                  level: AccessGrantLevel.view,
                  createdById: citizenId,
                },
              },
            },
            select: { id: true },
          });
          if (input.iframe)
            await writeExternalAppIframeInTransaction(
              transaction,
              context,
              id,
              null,
              input.iframe,
            );

          return transaction.externalApp.findUniqueOrThrow({
            where: { id },
            select: EXTERNAL_APP_SELECT,
          });
        }),
      ExternalAppErrorMessage.NameOrSlugTaken,
    );

    await context.audit.create([
      {
        type: AuditEventType.EXTERNAL_APP_CREATED,
        data: { externalAppId: app.id, externalApp: toAuditExternalApp(app) },
        createdById: actor.userId,
      },
    ]);

    return toExternalAppOutput(context, actor, app);
  });
