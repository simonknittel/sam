import {
  createBriefingWikiHrefBase,
  eventContainerColumns,
  resolveBriefingPageAccess,
  toTemplateContainer,
  WikiScopeKind,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { findEventTemplateAccess } from "../eventTemplates/eventTemplateAccess.js";
import { withSpan } from "../withSpan.js";
import {
  EVENT_WIKI_POSITION_SELECT,
  findEventWikiContextPages,
  pickEventWikiRootPage,
  type EventWikiContext,
  type EventWikiContextViewer,
} from "./eventWikiContext.js";

/**
 * The template is a blueprint: the audiences of its pages are stored values
 * that have an effect only after a copy into an event. The access of the
 * template gives the access: a reader of the template reads all pages of its
 * briefing, an editor of the template edits and manages them. The source ids
 * of the audiences come from the real hierarchy, thus the dialog shows where
 * a value comes from.
 */
export const buildTemplateWikiContext = (
  context: ApplicationContext,
  actor: Actor,
  templateId: string,
): Promise<EventWikiContext | null> =>
  withSpan(context, "buildTemplateWikiContext", async () => {
    const access = await findEventTemplateAccess(context, actor, templateId, {
      name: true,
    });
    if (!access) return null;

    const canEdit =
      access.permissions.canEdit && access.template.deletedAt === null;
    const container = toTemplateContainer(templateId);

    const [positions, allPages] = await Promise.all([
      context.prisma.eventPosition.findMany({
        where: eventContainerColumns(container),
        select: EVENT_WIKI_POSITION_SELECT,
      }),
      findEventWikiContextPages(context, eventContainerColumns(container)),
    ]);

    /** A template has no participants. The editors manage the briefing. */
    const viewer: EventWikiContextViewer = {
      citizenId: actor.citizen?.id ?? null,
      roleIds: actor.roleIds,
      hasOverridePermission: false,
      isEventViewer: true,
      isEventParticipant: false,
      isEventManager: canEdit,
      positionScopeIds: new Set(),
    };

    /** The permissions below replace the grants anyway */
    const resolved = resolveBriefingPageAccess(allPages, viewer, viewer, {
      frozen: false,
      participationEnabled: true,
    });
    const permissions = new Map(
      [...resolved].map(([pageId, pagePermissions]) => [
        pageId,
        {
          ...pagePermissions,
          canRead: true,
          canEdit,
          canAdmin: canEdit,
          canUploadImages: canEdit,
          canUploadAttachments: canEdit,
          canChangeAccess: canEdit,
        },
      ]),
    );
    const pages = allPages.filter((page) => page.deletedAt === null);
    const rootPage = pickEventWikiRootPage(pages);

    return {
      kind: WikiScopeKind.Briefing,
      container,
      hrefBase: createBriefingWikiHrefBase(container, rootPage?.id ?? null),
      name: access.template.name,
      event: null,
      positions,
      viewer,
      frozen: false,
      allPages,
      pages,
      pagesById: new Map(allPages.map((page) => [page.id, page])),
      rootPage,
      permissions,
    };
  });
