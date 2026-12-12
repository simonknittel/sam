import { requireAuthenticationPage } from "@/modules/auth/server";
import { canChooseCitizens } from "@/modules/citizen/utils/canChooseCitizens";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { Link } from "@/modules/common/components/Link";
import { formatDate } from "@/modules/common/utils/formatDate";
import { FavoriteButton } from "@/modules/favorites/components/FavoriteButton";
import { getFavoriteSubjectIds } from "@/modules/favorites/queries/getFavoriteSubjectIds";
import {
  AccessGranteeKind,
  AccessLevel,
  collectVisibleWikiSubtree,
  collectWikiPageDescendants,
  createWikiPageAccessResolver,
  FavoriteSubject,
  findWikiPageReaderRoleIds,
  includesAccessLevel,
  WikiScopeKind,
  type ResolvedWikiPageAccess,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { FaExternalLinkAlt, FaHistory } from "react-icons/fa";
import type {
  WikiContext,
  WikiContextPage,
  WikiSharedContextPage,
} from "../queries/getWikiContext";
import { getWikiPageGrantCitizens } from "../queries/getWikiPageGrantCitizens";
import { getWikiPageOwner } from "../queries/getWikiPageOwner";
import type { WikiPageStaticContent } from "../queries/getWikiPageStaticContent";
import { getWikiPageStaticContent } from "../queries/getWikiPageStaticContent";
import { getWikiPageTags } from "../queries/getWikiPageTags";
import { getWikiPermissionRoles } from "../queries/getWikiPermissionRoles";
import { getWikiCollabUrl } from "../utils/getWikiCollabUrl";
import {
  resolveWikiPageEffectivePermissions,
  resolveWikiPageReadAudience,
} from "../utils/resolveWikiPageEffectivePermissions";
import {
  buildWikiPageSnapshotsHref,
  getWikiPageRouteHref,
  GLOBAL_WIKI_HREF_MODE,
  type WikiPageHrefMode,
} from "../utils/wikiPageHref";
import { getWikiRoleReadAudienceLabel } from "../utils/wikiReadAudienceLabel";
import { CopyWikiPageModal } from "./CopyWikiPageModal";
import { DeleteWikiPageModal } from "./DeleteWikiPageModal";
import { MoveWikiPageModal } from "./MoveWikiPageModal";
import { ReportWikiPageModal } from "./ReportWikiPageModal";
import { TrackWikiPageVisit } from "./TrackWikiPageVisit";
import { WikiEditModeProvider } from "./WikiEditModeProvider";
import { WikiEditModeToggle } from "./WikiEditModeToggle";
import { WikiPageBreadcrumbs } from "./WikiPageBreadcrumbs";
import { WikiPageDetailsPopover } from "./WikiPageDetailsPopover";
import { WikiPageEditorSection } from "./WikiPageEditorSection";
import { WikiPageExportImportModal } from "./WikiPageExportImportModal";
import { WikiPageHeading } from "./WikiPageHeading";
import { WikiPagePermissionsButton } from "./WikiPagePermissionsButton";
import { WikiPagePermissionsProvider } from "./WikiPagePermissionsProvider";
import { WikiPageReadAudienceBadge } from "./WikiPageReadAudienceBadge";
import { WikiPageSidebarModeModal } from "./WikiPageSidebarModeModal";
import { WikiPageTags } from "./WikiPageTags";

interface Props {
  /** Always the global context — variant embeds keep the role model */
  readonly context: WikiContext;
  readonly page: WikiContextPage;
  readonly permissions: ResolvedWikiPageAccess;
  /**
   * The ancestors in the view scope (see `collectVisibleWikiPageAncestors()`):
   * the context above is always global, but an embed stops at its root page
   */
  readonly ancestors: readonly WikiSharedContextPage[];
  readonly hrefMode?: WikiPageHrefMode;
  /**
   * Variant embeds pass their scoped static content (embed-internal links);
   * defaults to the global resolution
   */
  readonly staticContent?: WikiPageStaticContent;
  readonly headerExtra?: ReactNode;
}

/**
 * Inside an embed the linked root page is locked: rename, move and delete
 * disappear — the same page stays fully editable under /app/wiki, so this is a
 * UX guard against accidentally dismantling the embed, not a security
 * boundary.
 */
export const WikiPageContent = async ({
  context,
  page,
  permissions,
  ancestors,
  hrefMode = GLOBAL_WIKI_HREF_MODE,
  staticContent,
  headerExtra,
}: Props) => {
  const isVariantScope = hrefMode.scope === WikiScopeKind.Variant;
  const isLockedRoot = page.id === hrefMode.rootPageId;

  const [
    effectiveOwner,
    resolvedStaticContent,
    favoritePageIds,
    pageTags,
    /**
     * Resolving permissions role by role needs every role of the org. The
     * badge in the header needs it for every reader, so this is on the path
     * of every page view.
     */
    permissionRoles,
    grantCitizens,
  ] = await Promise.all([
    getWikiPageOwner(context, page.id),
    staticContent ?? getWikiPageStaticContent(context, page.id),
    getFavoriteSubjectIds(FavoriteSubject.WikiPage),
    getWikiPageTags(context, page.id),
    getWikiPermissionRoles(),
    permissions.canAdmin ? getWikiPageGrantCitizens(context, page.id) : [],
  ]);

  const descendantIds = collectWikiPageDescendants(context.pages, page.id);
  const visibleDescendantCount = collectVisibleWikiSubtree(
    context.pages,
    page.id,
    (id) => context.permissions.get(id)?.canRead === true,
  ).length;

  const authentication = await requireAuthenticationPage();

  const sourceTitle = (sourceId: string) =>
    sourceId === page.id ? undefined : context.pagesById.get(sourceId)?.title;

  /**
   * The role grants at or above a level: a higher level includes the lower
   * ones, thus a Manage role appears in all three lists of the dialog. The
   * dialog writes the highest level of each role again.
   */
  const roleIdsOf = (level: AccessLevel) =>
    page.grants.flatMap(({ grantee, level: grantLevel }) =>
      grantee.kind === AccessGranteeKind.Role &&
      includesAccessLevel(grantLevel, level)
        ? [grantee.roleId]
        : [],
    );

  /**
   * Roles that cannot read the parent grant nothing here, so the dialog does
   * not offer them as selected — saving then drops them for good. Stored
   * entries like these are left over from before a parent was narrowed.
   */
  const grantingRoleIdsOf = (level: AccessLevel) =>
    page.parentId
      ? roleIdsOf(level).filter((roleId) => parentReadRoleIds.includes(roleId))
      : roleIdsOf(level);

  /**
   * Like the roles: a deleted citizen and a citizen who cannot read the
   * parent grant nothing here, thus the dialog does not offer them as
   * selected
   */
  const grantingCitizenIds = new Set(
    grantCitizens
      .filter(
        ({ citizen, viewer }) =>
          !citizen.deletedAt &&
          (!page.parentId ||
            createWikiPageAccessResolver(context.allPages, viewer).get(
              page.parentId,
            )?.canRead),
      )
      .map(({ citizen }) => citizen.id),
  );
  const citizenIdsOf = (level: AccessLevel) =>
    page.grants.flatMap(({ grantee, level: grantLevel }) =>
      grantee.kind === AccessGranteeKind.Citizen &&
      includesAccessLevel(grantLevel, level) &&
      grantingCitizenIds.has(grantee.citizenId)
        ? [grantee.citizenId]
        : [],
    );

  const readAudience = resolveWikiPageReadAudience(
    context.allPages,
    permissionRoles,
    page.id,
  );

  /** Only the fields of the citizen link go to the client */
  const ownerCitizen = effectiveOwner
    ? {
        id: effectiveOwner.id,
        handle: effectiveOwner.handle,
        deletedAt: effectiveOwner.deletedAt,
      }
    : null;

  const accessGroups = permissions.canAdmin
    ? resolveWikiPageEffectivePermissions(
        context.allPages,
        permissionRoles,
        page.id,
        {
          owner: ownerCitizen,
          ownerInheritedFrom: sourceTitle(permissions.ownerSourceId),
          titleOf: (pageId) => context.pagesById.get(pageId)?.title,
          grantCitizens,
        },
      )
    : [];
  const canPickCitizens = permissions.canAdmin && (await canChooseCitizens());
  const parentReadRoleIds =
    permissions.canAdmin && page.parentId
      ? [
          ...findWikiPageReaderRoleIds(
            context.allPages,
            permissionRoles,
            page.parentId,
          ),
        ]
      : [];

  const canCreateTopLevel = Boolean(
    !isVariantScope && (await authentication.authorize("wiki", "create")),
  );

  const collabUrl = getWikiCollabUrl();

  const article = (
    <article className="rounded-primary bg-secondary p-4">
      <WikiPageBreadcrumbs hrefMode={hrefMode} ancestors={ancestors} />

      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="max-w-full min-w-0">
          <WikiPageHeading
            pageId={page.id}
            iconId={page.iconId}
            title={page.title}
            canChangeIcon={permissions.canAdmin}
            canRename={permissions.canAdmin && !isLockedRoot}
          />

          <p className="mt-1 text-xs text-white/20">
            <WikiPageDetailsPopover pageId={page.id} />{" "}
            <span className="font-mono uppercase">Aktualisiert:</span>{" "}
            {formatDate(page.updatedAt)}
            {effectiveOwner && (
              <>
                {" · "}
                <span className="font-mono uppercase">Besitzer:</span>{" "}
                <CitizenLink
                  citizen={effectiveOwner}
                  avatarSize={CitizenAvatarSize.None}
                />
              </>
            )}
            {" · "}
            <WikiPageReadAudienceBadge
              label={getWikiRoleReadAudienceLabel(readAudience)}
            />
          </p>

          {headerExtra}
        </div>

        <div className="flex flex-wrap gap-1">
          {permissions.canEdit && collabUrl && <WikiEditModeToggle />}

          {isVariantScope && (
            <Button2
              as={Link}
              href={getWikiPageRouteHref(page)}
              variant={Button2Variant.IconOnly}
              tooltip="Im Wiki öffnen"
            >
              <FaExternalLinkAlt />
            </Button2>
          )}

          <FavoriteButton
            subject={FavoriteSubject.WikiPage}
            subjectId={page.id}
            isFavorite={favoritePageIds.has(page.id)}
          />

          <ReportWikiPageModal pageId={page.id} title={page.title} />

          <CopyWikiPageModal
            pageId={page.id}
            title={page.title}
            visibleDescendantCount={visibleDescendantCount}
          />

          {permissions.canAdmin && (
            <>
              <Button2
                as={Link}
                href={buildWikiPageSnapshotsHref(hrefMode, page.id)}
                variant={Button2Variant.IconOnly}
                tooltip="Snapshots"
              >
                <FaHistory />
              </Button2>
              {!isLockedRoot && (
                <MoveWikiPageModal
                  pageId={page.id}
                  allowTopLevel={canCreateTopLevel}
                  currentParentId={page.parentId}
                />
              )}
              <WikiPageSidebarModeModal
                pageId={page.id}
                sidebarMode={page.sidebarMode}
              />
              <WikiPagePermissionsButton />

              {!isLockedRoot && (
                <DeleteWikiPageModal
                  pageId={page.id}
                  title={page.title}
                  descendantCount={descendantIds.length}
                />
              )}
            </>
          )}

          {context.viewer.hasOverridePermission && (
            <WikiPageExportImportModal
              pageId={page.id}
              title={page.title}
              canImport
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
          staticContent={resolvedStaticContent}
        />
      </div>
    </article>
  );

  return (
    <WikiEditModeProvider key={page.id}>
      <TrackWikiPageVisit pageId={page.id} />

      {/*
        Only page managers get the dialog: its role ids must not reach anybody
        else
      */}
      {permissions.canAdmin ? (
        <WikiPagePermissionsProvider
          page={{
            id: page.id,
            parentId: page.parentId,
            ownerId: page.ownerId,
            visibility: page.visibility,
            editability: page.editability,
            imageUploadability: page.imageUploadability,
            attachmentUploadability: page.attachmentUploadability,
          }}
          effectiveOwner={ownerCitizen}
          canTransferOwner={permissions.canTransferOwner && canPickCitizens}
          canPickCitizens={canPickCitizens}
          readRoleIds={grantingRoleIdsOf(AccessLevel.View)}
          editRoleIds={grantingRoleIdsOf(AccessLevel.Edit)}
          adminRoleIds={grantingRoleIdsOf(AccessLevel.Manage)}
          readCitizenIds={citizenIdsOf(AccessLevel.View)}
          editCitizenIds={citizenIdsOf(AccessLevel.Edit)}
          adminCitizenIds={citizenIdsOf(AccessLevel.Manage)}
          inheritedFrom={{
            visibility: sourceTitle(permissions.visibilitySourceId),
            editability: sourceTitle(permissions.editabilitySourceId),
            imageUploadability: sourceTitle(
              permissions.imageUploadabilitySourceId,
            ),
            attachmentUploadability: sourceTitle(
              permissions.attachmentUploadabilitySourceId,
            ),
          }}
          parentReadRoleIds={parentReadRoleIds}
          accessGroups={accessGroups}
          hasDescendants={descendantIds.length > 0}
        >
          {article}
        </WikiPagePermissionsProvider>
      ) : (
        article
      )}
    </WikiEditModeProvider>
  );
};
