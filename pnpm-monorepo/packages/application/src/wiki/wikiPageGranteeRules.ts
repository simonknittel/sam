import {
  AccessGranteeKind,
  comparePermissionSets,
  createWikiPageAccessResolver,
  findWikiPageReaderRoleIds,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { loadEffectivePermissionsOfCitizens } from "../auth/effectivePermissionsOfCitizens.js";
import type { ApplicationContext } from "../context.js";
import { ValidationError } from "../errors.js";
import type { WikiContextPage } from "./wikiContext.js";
import {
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
 * their access to the parent in the meantime. The names of the roles help
 * more than a part of the selection that disappears silently.
 *
 * @param pages All pages of the global wiki, also the pages in the trash
 * @throws WikiRolesCannotReadParentError for a role
 * @throws ValidationError for a citizen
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
    const canReadParent = (citizenId: string) => {
      const permissions = permissionsByCitizenId.get(citizenId);

      return (
        createWikiPageAccessResolver(
          pages,
          {
            citizenId,
            roleIds: permissions?.roleIds ?? new Set(),
            hasOverridePermission: permissions
              ? comparePermissionSets(
                  { resource: "wiki", operation: "manage" },
                  permissions.permissionSets,
                )
              : false,
          },
          pagesById,
        ).get(parentId)?.canRead === true
      );
    };

    if ([...citizenIds].some((citizenId) => !canReadParent(citizenId)))
      throw new ValidationError(WikiErrorMessage.CitizensCannotReadParent);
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
