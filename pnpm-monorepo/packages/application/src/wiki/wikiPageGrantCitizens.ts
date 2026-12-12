import {
  AccessGranteeKind,
  comparePermissionSets,
  type WikiPageAccessViewer,
} from "@sam-monorepo/domain";
import { loadEffectivePermissionsOfCitizens } from "../auth/effectivePermissionsOfCitizens.js";
import { CITIZEN_REFERENCE_SELECT } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { WikiPageAccessTier } from "./getAccessibleWikiPage.js";
import type { WikiCitizen } from "./wikiCitizen.js";
import type { WikiContext } from "./wikiContext.js";
import { requireAccessibleWikiPage } from "./wikiScope.js";

export interface WikiPageGrantCitizen {
  readonly citizen: WikiCitizen;
  /** The citizen as the resolver of the wiki sees it, with its roles */
  readonly viewer: WikiPageAccessViewer;
}

/**
 * The citizens of the citizen grants of the page and of its ancestors, for
 * the access overview and the citizen pickers of the permission dialog. The
 * roles of each citizen decide whether the citizen can reach the page. Only
 * for the managers of the page, like the dialog.
 *
 * @throws NotFoundError when the actor does not manage the page
 */
export const findWikiPageGrantCitizens = async (
  context: Pick<ApplicationContext, "prisma">,
  scope: WikiContext,
  pageId: string,
): Promise<WikiPageGrantCitizen[]> => {
  requireAccessibleWikiPage(scope, pageId, WikiPageAccessTier.Admin);

  const citizenIds = new Set<string>();
  const visited = new Set<string>();
  let current = scope.pagesById.get(pageId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    for (const { grantee } of current.grants)
      if (grantee.kind === AccessGranteeKind.Citizen)
        citizenIds.add(grantee.citizenId);
    current = current.parentId
      ? scope.pagesById.get(current.parentId)
      : undefined;
  }
  if (citizenIds.size === 0) return [];

  const where = { id: { in: [...citizenIds] } };
  const [citizens, permissionsByCitizenId] = await Promise.all([
    context.prisma.citizen.findMany({
      where,
      select: CITIZEN_REFERENCE_SELECT,
    }),
    loadEffectivePermissionsOfCitizens(context, where),
  ]);

  return citizens.map((citizen) => {
    const permissions = permissionsByCitizenId.get(citizen.id);

    return {
      citizen,
      viewer: {
        citizenId: citizen.id,
        roleIds: permissions?.roleIds ?? new Set(),
        hasOverridePermission: permissions
          ? comparePermissionSets(
              { resource: "wiki", operation: "manage" },
              permissions.permissionSets,
            )
          : false,
      },
    };
  });
};
