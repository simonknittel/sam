import {
  WikiPageEventScope,
  WikiPageUploadability,
} from "@sam-monorepo/database/client";
import {
  AuditEventType,
  mapEventWikiScopeToBriefingAudience,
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
  read_scope: z.enum(WikiPageEventScope),
  /** Only for the read scope POSITION: a position of the lineup */
  read_scope_position_id: idSchema.nullable(),
  /**
   * An edit scope POSITION has no own position: it is always the group of
   * the read scope
   */
  edit_scope: z.enum(WikiPageEventScope),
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
 * The scopes of the dialog as the audiences of the page (see
 * `writeBriefingPageAccess()`): the settings and the grants of the event
 * groups. The system log keeps the scopes.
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
        view: mapEventWikiScopeToBriefingAudience(
          input.read_scope,
          input.read_scope === WikiPageEventScope.POSITION
            ? input.read_scope_position_id
            : null,
        ),
        edit: mapEventWikiScopeToBriefingAudience(input.edit_scope, null),
        imageUploadability: input.image_uploadability,
        attachmentUploadability: input.attachment_uploadability,
      },
    );

    const scopePayload = {
      pageId: page.id,
      readScope: input.read_scope,
      readScopePositionId: change.view.positionId,
      editScope: input.edit_scope,
      editScopePositionId: change.edit.positionId,
      imageUploadability: input.image_uploadability,
      attachmentUploadability: input.attachment_uploadability,
    };
    await context.audit.create([
      scope.event
        ? {
            type: AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED,
            data: { ...scopePayload, eventId: scope.event.id },
            createdById: actor.userId,
          }
        : {
            type: AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED,
            data: { ...scopePayload, templateId: scope.container.id },
            createdById: actor.userId,
          },
    ]);

    return { page_id: page.id, published_briefing: publishedBriefing };
  });
