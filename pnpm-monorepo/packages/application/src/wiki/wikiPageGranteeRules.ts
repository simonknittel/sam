import {
  AccessGranteeKind,
  createWikiPageAccessResolver,
  findWikiPageReaderRoleIds,
  WIKI_PAGE_ACCESS,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { toAccessViewerOfCitizen } from "../access/accessViewer.js";
import { loadEffectivePermissionsOfCitizens } from "../auth/effectivePermissionsOfCitizens.js";
import type { ApplicationContext } from "../context.js";
import { ValidationError } from "../errors.js";
import type { WikiContextPage } from "./wikiContext.js";
import {
  WikiCitizensCannotReadParentError,
  WikiErrorMessage,
  WikiRolesCannotReadParentError,
} from "./wikiErrors.js";
import {
  toWikiPageViewerOfCitizen,
  type WikiPermissionRoleWithName,
} from "./wikiPermissionRoles.js";

/**
 * Nobody gets access to a page that they cannot reach: each role and each
 * citizen of the grants of a page must be able to read its parent page. The
 * pickers offer only such roles, thus this finds the grantees that lost
 * their access to the parent in the meantime. The names of the roles and
 * the citizens help more than a part of the selection that disappears
 * silently.
 *
 * @param pages All pages of the global wiki, also the pages in the trash
 * @throws WikiRolesCannotReadParentError for a role
 * @throws WikiCitizensCannotReadParentError for a citizen
 */
export const requireWikiPageGranteesReadParent = async (
  context: Pick<ApplicationContext, "prisma">,
  pages: readonly WikiContextPage[],
  parentId: string,
  grants: readonly AccessGrant[],
  roles: readonly WikiPermissionRoleWithName[],
): Promise<void> => {
  const roleIds = new Set<string>();
  const citizenIds = new Set<string>();
  for (const { grantee } of grants) {
    if (grantee.kind === AccessGranteeKind.Role) roleIds.add(grantee.roleId);
    if (grantee.kind === AccessGranteeKind.Citizen)
      citizenIds.add(grantee.citizenId);
  }

  if (roleIds.size > 0) {
    const readerRoleIds = findWikiPageReaderRoleIds(pages, roles, parentId);
    const rejectedRoleIds = [...roleIds].filter(
      (roleId) => !readerRoleIds.has(roleId),
    );
    if (rejectedRoleIds.length > 0)
      throw new WikiRolesCannotReadParentError(
        rejectedRoleIds.map(
          (roleId) => roles.find((role) => role.id === roleId)?.name ?? roleId,
        ),
      );
  }

  if (citizenIds.size > 0) {
    const permissionsByCitizenId = await loadEffectivePermissionsOfCitizens(
      context,
      { id: { in: [...citizenIds] } },
    );
    const pagesById = new Map(pages.map((page) => [page.id, page]));
    const canReadParent = (citizenId: string) =>
      createWikiPageAccessResolver(
        pages,
        toAccessViewerOfCitizen(
          citizenId,
          permissionsByCitizenId.get(citizenId),
          WIKI_PAGE_ACCESS,
        ),
        pagesById,
      ).get(parentId)?.canRead === true;

    const rejectedCitizenIds = [...citizenIds].filter(
      (citizenId) => !canReadParent(citizenId),
    );
    if (rejectedCitizenIds.length > 0) {
      const citizens = await context.prisma.citizen.findMany({
        where: { id: { in: rejectedCitizenIds } },
        select: { handle: true },
        orderBy: { handle: "asc" },
      });
      throw new WikiCitizensCannotReadParentError(
        citizens.map(({ handle }) => handle),
      );
    }
  }
};

/**
 * The owner of a child page must read its parent page: else the owner would
 * manage a page that they cannot reach
 *
 * @param pages All pages of the global wiki, also the pages in the trash
 * @throws ValidationError when the citizen cannot read the parent page
 */
export const requireWikiPageOwnerReadsParent = async (
  context: Pick<ApplicationContext, "prisma">,
  pages: readonly WikiContextPage[],
  parentId: string,
  ownerId: string,
): Promise<void> => {
  const ownerViewer = await toWikiPageViewerOfCitizen(context, ownerId);
  const ownerCanReadParent = createWikiPageAccessResolver(
    pages,
    ownerViewer,
  ).get(parentId)?.canRead;
  if (!ownerCanReadParent)
    throw new ValidationError(WikiErrorMessage.OwnerCannotReadParent);
};
