import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Link } from "@/modules/common/components/Link";
import { formatDate } from "@/modules/common/utils/formatDate";
import { collectVisibleWikiPageAncestors } from "@sam-monorepo/application";
import {
  BriefingAudienceKind,
  BriefingTier,
  collectVisibleWikiSubtree,
  collectWikiPageDescendants,
  getBriefingAudience,
  getEffectiveBriefingAudience,
  isBriefingAudienceAvailable,
  isEventWikiRootPage,
  mapBriefingAudienceToEventWikiScope,
  type ResolvedBriefingPageAccess,
} from "@sam-monorepo/domain";
import { FaHistory } from "react-icons/fa";
import {
  type EventWikiContext,
  type EventWikiContextPage,
} from "../queries/getEventWikiContext";
import { getWikiFavoritePageIds } from "../queries/getWikiFavorites";
import { getWikiPageStaticContent } from "../queries/getWikiPageStaticContent";
import { getWikiPageTags } from "../queries/getWikiPageTags";
import { getEventWikiPositionOptions } from "../utils/getEventWikiPositionOptions";
import { getWikiCollabUrl } from "../utils/getWikiCollabUrl";
import { resolveEventWikiPageAccess } from "../utils/resolveEventWikiPageAccess";
import { createEventWikiHrefMode } from "../utils/wikiPageHref";
import { getEventWikiReadAudienceLabel } from "../utils/wikiReadAudienceLabel";
import { CopyWikiPageModal } from "./CopyWikiPageModal";
import { DeleteWikiPageModal } from "./DeleteWikiPageModal";
import { EventWikiPagePermissionsProvider } from "./EventWikiPagePermissionsProvider";
import { MoveWikiPageModal } from "./MoveWikiPageModal";
import { ReportWikiPageModal } from "./ReportWikiPageModal";
import { TrackWikiPageVisit } from "./TrackWikiPageVisit";
import { WikiEditModeProvider } from "./WikiEditModeProvider";
import { WikiEditModeToggle } from "./WikiEditModeToggle";
import { WikiPageBreadcrumbs } from "./WikiPageBreadcrumbs";
import { WikiPageEditorSection } from "./WikiPageEditorSection";
import { WikiPageExportImportModal } from "./WikiPageExportImportModal";
import { WikiPageFavoriteButton } from "./WikiPageFavoriteButton";
import { WikiPageHeading } from "./WikiPageHeading";
import { WikiPagePermissionsButton } from "./WikiPagePermissionsButton";
import { WikiPageReadAudienceBadge } from "./WikiPageReadAudienceBadge";
import { WikiPageSidebarModeModal } from "./WikiPageSidebarModeModal";
import { WikiPageTags } from "./WikiPageTags";

interface Props {
  readonly context: EventWikiContext;
  readonly page: EventWikiContextPage;
  readonly permissions: ResolvedBriefingPageAccess;
}

/** The callers must check the viewer's read permission first */
export const EventWikiPageContent = async ({
  context,
  page,
  permissions,
}: Props) => {
  const [staticContent, favoritePageIds, pageTags] = await Promise.all([
    getWikiPageStaticContent(context, page.id),
    getWikiFavoritePageIds(),
    getWikiPageTags(context, page.id),
  ]);

  const hrefMode = createEventWikiHrefMode(
    context.container,
    context.rootPage?.id ?? null,
  );
  const isRootPage = isEventWikiRootPage(page);
  /**
   * The freeze keeps canAdmin (read-only manage views), so the mutating
   * affordances hide on it explicitly.
   */
  const canMutateStructure =
    permissions.canAdmin && !context.frozen && !isRootPage;
  const canAdministrate = permissions.canAdmin;
  const canManagePermissions = canAdministrate && !context.frozen;

  /** A template has no participation switch: its scopes are data */
  const participationEnabled = context.event?.participationEnabled ?? true;
  const effectiveReadAudience = getEffectiveBriefingAudience(
    context,
    page.id,
    BriefingTier.View,
  );
  const readAudienceLabel = getEventWikiReadAudienceLabel(
    isBriefingAudienceAvailable(
      effectiveReadAudience.kind,
      participationEnabled,
    )
      ? effectiveReadAudience
      : { kind: BriefingAudienceKind.Managers, positionId: null },
    (positionId) =>
      context.positions.find((position) => position.id === positionId)?.name,
  );

  const descendantIds = collectWikiPageDescendants(context.pages, page.id);
  const visibleDescendantCount = collectVisibleWikiSubtree(
    context.pages,
    page.id,
    (id) => context.permissions.get(id)?.canRead === true,
  ).length;

  const sourceTitle = (sourceId: string | undefined) =>
    !sourceId || sourceId === page.id
      ? undefined
      : context.pagesById.get(sourceId)?.title;
  const collabUrl = getWikiCollabUrl();

  /** The dialog works with the scopes of the old columns */
  const ownReadScope = mapBriefingAudienceToEventWikiScope(
    getBriefingAudience(page, BriefingTier.View),
  );
  const ownEditScope = mapBriefingAudienceToEventWikiScope(
    getBriefingAudience(page, BriefingTier.Edit),
  );
  const parentScopeOf = (tier: BriefingTier) =>
    page.parentId
      ? mapBriefingAudienceToEventWikiScope(
          getEffectiveBriefingAudience(context, page.parentId, tier),
        )
      : null;

  const article = (
    <article className="rounded-primary bg-secondary p-4">
      <WikiPageBreadcrumbs
        hrefMode={hrefMode}
        ancestors={collectVisibleWikiPageAncestors(context, page)}
      />

      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="max-w-full min-w-0">
          <WikiPageHeading
            pageId={page.id}
            iconId={page.iconId}
            title={page.title}
            canChangeIcon={canAdministrate && !context.frozen}
            canRename={canMutateStructure}
          />

          {/**
           * Unlike the global page header there is no details popover:
           * its tRPC route resolves via the global context and would 404
           * for event pages. Mounting it needs a scope-aware route first.
           */}
          <p className="mt-1 text-xs text-white/20">
            <span className="font-mono uppercase">Aktualisiert:</span>{" "}
            {formatDate(page.updatedAt)}
            {" · "}
            <WikiPageReadAudienceBadge label={readAudienceLabel} />
          </p>
        </div>

        <div className="flex flex-wrap gap-1">
          {permissions.canEdit && collabUrl && <WikiEditModeToggle />}

          <WikiPageFavoriteButton
            pageId={page.id}
            isFavorite={favoritePageIds.has(page.id)}
          />

          <ReportWikiPageModal pageId={page.id} title={page.title} />

          {/** Copying from a frozen event stays possible, like exporting */}
          <CopyWikiPageModal
            pageId={page.id}
            title={page.title}
            visibleDescendantCount={visibleDescendantCount}
          />

          {canAdministrate && (
            <Button2
              as={Link}
              href={`${hrefMode.basePath}/${page.id}/snapshots`}
              variant={Button2Variant.IconOnly}
              tooltip="Snapshots"
            >
              <FaHistory />
            </Button2>
          )}

          {canMutateStructure && (
            <>
              <MoveWikiPageModal
                pageId={page.id}
                allowTopLevel={false}
                currentParentId={page.parentId}
              />
              <WikiPageSidebarModeModal
                pageId={page.id}
                sidebarMode={page.sidebarMode}
              />
            </>
          )}

          {canManagePermissions && <WikiPagePermissionsButton />}

          {canMutateStructure && (
            <DeleteWikiPageModal
              pageId={page.id}
              title={page.title}
              descendantCount={descendantIds.length}
            />
          )}

          {canAdministrate && (
            <WikiPageExportImportModal
              pageId={page.id}
              title={page.title}
              canImport={!context.frozen}
            />
          )}
        </div>
      </div>

      <WikiPageTags
        className="mt-1"
        pageId={page.id}
        tags={pageTags}
        canEdit={permissions.canEdit}
      />

      <div className="mt-4">
        <WikiPageEditorSection
          pageId={page.id}
          canEdit={permissions.canEdit}
          canUploadImages={permissions.canUploadImages}
          canUploadAttachments={permissions.canUploadAttachments}
          staticContent={staticContent}
        />
      </div>
    </article>
  );

  return (
    <WikiEditModeProvider key={page.id}>
      <TrackWikiPageVisit pageId={page.id} />

      {canManagePermissions ? (
        <EventWikiPagePermissionsProvider
          pageId={page.id}
          isRootPage={isRootPage}
          participationEnabled={participationEnabled}
          readScope={ownReadScope.scope}
          readScopePositionId={ownReadScope.positionId}
          editScope={ownEditScope.scope}
          imageUploadability={page.imageUploadability}
          attachmentUploadability={page.attachmentUploadability}
          positionOptions={getEventWikiPositionOptions(context.positions)}
          positions={context.positions.map((position) => ({
            id: position.id,
            parentPositionId: position.parentPositionId,
          }))}
          inheritedFrom={{
            read: sourceTitle(permissions.readScopeSourceId),
            edit: sourceTitle(permissions.editScopeSourceId),
            imageUploadability: sourceTitle(
              permissions.imageUploadabilitySourceId,
            ),
            attachmentUploadability: sourceTitle(
              permissions.attachmentUploadabilitySourceId,
            ),
          }}
          parentReadScope={parentScopeOf(BriefingTier.View)}
          parentEditScope={parentScopeOf(BriefingTier.Edit)}
          accessGroups={resolveEventWikiPageAccess(context.allPages, page.id, {
            participationEnabled,
            positions: context.positions,
            titleOf: (pageId) => context.pagesById.get(pageId)?.title,
          })}
        >
          {article}
        </EventWikiPagePermissionsProvider>
      ) : (
        article
      )}
    </WikiEditModeProvider>
  );
};
