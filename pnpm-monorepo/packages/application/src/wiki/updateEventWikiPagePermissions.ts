import { WikiPageUploadability } from "@sam-monorepo/database/client";
import {
  AuditEventType,
  BriefingAudienceKind,
  WikiScopeKind,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { writeBriefingPageAccess } from "./briefingPageAccessWrite.js";
import { WikiPageAccessTier } from "./getAccessibleWikiPage.js";
import { WikiErrorMessage } from "./wikiErrors.js";
import { requireWikiPageOfScope } from "./wikiScope.js";

export const updateEventWikiPagePermissionsInputSchema = z.object({
  page_id: idSchema,
  view_audience: z.enum(BriefingAudienceKind),
  /** Only for the viewing audience "position": a position of the lineup */
  view_position_id: idSchema.nullable(),
  /**
   * An editing audience "position" has no own position: it is always the
   * position of the viewing audience
   */
  edit_audience: z.enum(BriefingAudienceKind),
  image_uploadability: z.enum(WikiPageUploadability),
  attachment_uploadability: z.enum(WikiPageUploadability),
});

export type UpdateEventWikiPagePermissionsInput = z.infer<
  typeof updateEventWikiPagePermissionsInputSchema
>;

export interface UpdateEventWikiPagePermissionsOutput {
  readonly page_id: string;
  readonly published_briefing: boolean;
}

/**
 * The audiences of the dialog as the settings and the grants of the event
 * groups of the page (see `writeBriefingPageAccess()`). The generic
 * `replaceAccessGrants()` does not fit: the dialog also changes the settings
 * of the page (inherit and the uploads) and publishes the briefing. The
 * system log keeps the audiences.
 */
export const updateEventWikiPagePermissions = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateEventWikiPagePermissionsInput,
): Promise<UpdateEventWikiPagePermissionsOutput> =>
  withSpan(context, "updateEventWikiPagePermissions", async () => {
    const { scope, page } = await requireWikiPageOfScope(
      context,
      actor,
      input.page_id,
      WikiPageAccessTier.Admin,
    );
    /**
     * A page that a different user deleted permanently gives the global
     * wiki, thus a page of the global wiki gets the answer of a missing page
     */
    if (scope.kind !== WikiScopeKind.Briefing)
      throw new NotFoundError(WikiErrorMessage.PageNotFound);
    const contextPage = scope.pagesById.get(page.id);
    if (!contextPage) throw new NotFoundError(WikiErrorMessage.PageNotFound);

    const { change, publishedBriefing } = await writeBriefingPageAccess(
      context,
      actor,
      scope,
      contextPage,
      {
        view: {
          kind: input.view_audience,
          positionId:
            input.view_audience === BriefingAudienceKind.Position
              ? input.view_position_id
              : null,
        },
        edit: { kind: input.edit_audience, positionId: null },
        imageUploadability: input.image_uploadability,
        attachmentUploadability: input.attachment_uploadability,
      },
    );

    const audiencePayload = {
      pageId: page.id,
      viewAudience: change.view.kind,
      viewPositionId: change.view.positionId,
      editAudience: change.edit.kind,
      editPositionId: change.edit.positionId,
      imageUploadability: input.image_uploadability,
      attachmentUploadability: input.attachment_uploadability,
    };
    await context.audit.create([
      scope.event
        ? {
            type: AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED_V2,
            data: { ...audiencePayload, eventId: scope.event.id },
            createdById: actor.userId,
          }
        : {
            type: AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2,
            data: { ...audiencePayload, templateId: scope.container.id },
            createdById: actor.userId,
          },
    ]);

    return { page_id: page.id, published_briefing: publishedBriefing };
  });
