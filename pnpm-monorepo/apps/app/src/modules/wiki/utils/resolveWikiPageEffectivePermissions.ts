import type { Citizen } from "@sam-monorepo/database/browser";
import {
  AccessGranteeKind,
  AccessLevel,
  createWikiPageAccessResolver,
  createWikiPageAccessRoleResolvers,
  type AccessGrantee,
  type ResolvedWikiPageAccess,
  type WikiPageAccessRole,
  type WikiPageAccessSource,
  type WikiPageAccessViewer,
} from "@sam-monorepo/domain";
import type { WikiRoleReadAudience } from "./wikiReadAudienceLabel";

/**
 * The groups of the access overview, in display order: the entries that
 * this page and its ancestors define first, the managers of the whole wiki
 * last.
 */
export enum WikiPageAccessReason {
  Everybody = "everybody",
  /** The audiences of the scopes of an event briefing page */
  EventAudience = "eventAudience",
  SelectedRole = "selectedRole",
  SelectedCitizen = "selectedCitizen",
  Owner = "owner",
  Manager = "manager",
  WikiManager = "wikiManager",
}

export type WikiPageAccessCitizen = Pick<
  Citizen,
  "id" | "handle" | "deletedAt"
>;

/** Exactly one of `roleId`, `citizen` and `label` is set */
export interface WikiPageAccessEntry {
  readonly roleId?: string;
  readonly citizen?: WikiPageAccessCitizen;
  readonly label?: string;
  /** Where this entry gets the permission from, e.g. `von "Flotte"` */
  readonly note?: string;
  readonly canRead: boolean;
  readonly canEdit: boolean;
  readonly canAdmin: boolean;
}

export interface WikiPageAccessGroup {
  readonly reason: WikiPageAccessReason;
  readonly entries: readonly WikiPageAccessEntry[];
}

/** A citizen of a citizen grant, with its roles (see `findWikiPageGrantCitizens()`) */
export interface WikiPageGrantCitizen {
  readonly citizen: WikiPageAccessCitizen;
  readonly viewer: WikiPageAccessViewer;
}

interface Options {
  /** The owner after inheritance */
  readonly owner: WikiPageAccessCitizen | null;
  /** Title of the page supplying the owner, if it is inherited */
  readonly ownerInheritedFrom?: string;
  readonly titleOf: (pageId: string) => string | undefined;
  /** The citizens of the citizen grants of the page and of its ancestors */
  readonly grantCitizens?: readonly WikiPageGrantCitizen[];
}

/**
 * What a citizen without any role and without ownership gets. Both the
 * dialog's access overview and the header badge collapse to "everybody with
 * wiki access" on it, so they read it from the same place and cannot
 * disagree.
 */
const resolveAnyonePermissions = (
  pages: readonly WikiPageAccessSource[],
  pageId: string,
) =>
  createWikiPageAccessResolver(pages, {
    citizenId: null,
    roleIds: new Set(),
    hasOverridePermission: false,
  }).get(pageId);

/**
 * Who may read the page, condensed for the header badge. Every reader of
 * every wiki page pays for this, so it stays separate from the dialog's
 * lists above and does the least it can: a page everybody may read needs no
 * role resolution at all, and one reading role already answers the
 * question.
 *
 * Roles that read the page only because they hold `wiki;manage` are left
 * out. Those read every page, so they would make every restricted page look
 * shared and the "nobody but the owner and the managers" case would never
 * appear. The exclusion goes by the source of the access, not by the role:
 * a role that also has explicit access here still counts. The
 * `Wiki-Management` note below is no substitute, because a role carries it
 * even when it has such explicit access.
 */
export const resolveWikiPageReadAudience = (
  pages: readonly WikiPageAccessSource[],
  roles: readonly WikiPageAccessRole[],
  pageId: string,
): WikiRoleReadAudience => {
  if (resolveAnyonePermissions(pages, pageId)?.canRead)
    return { isEverybody: true, hasReadRoles: false };

  const rolesWithoutWikiManage = roles.map((role) => ({
    ...role,
    hasOverridePermission: false,
  }));

  return {
    isEverybody: false,
    hasReadRoles: createWikiPageAccessRoleResolvers(
      pages,
      rolesWithoutWikiManage,
    ).some(({ resolver }) => resolver.get(pageId)?.canRead),
  };
};

type ManageGranteeTest = (grantee: AccessGrantee) => boolean;

/** Whether the page gives the grantee a Manage grant itself */
const hasOwnManageGrant = (
  page: WikiPageAccessSource,
  isGrantee: ManageGranteeTest,
) =>
  page.grants.some(
    ({ grantee, level }) => level === AccessLevel.Manage && isGrantee(grantee),
  );

const isRoleGrantee =
  (role: WikiPageAccessRole): ManageGranteeTest =>
  (grantee) =>
    grantee.kind === AccessGranteeKind.Role &&
    role.effectiveRoleIds.includes(grantee.roleId);

const isCitizenGrantee =
  (citizenId: string): ManageGranteeTest =>
  (grantee) =>
    grantee.kind === AccessGranteeKind.Citizen &&
    grantee.citizenId === citizenId;

const findInheritedAdminSource = (
  page: WikiPageAccessSource,
  isGrantee: ManageGranteeTest,
  pagesById: ReadonlyMap<string, WikiPageAccessSource>,
) => {
  const visited = new Set([page.id]);
  let current = page.parentId ? pagesById.get(page.parentId) : undefined;

  while (current && !visited.has(current.id)) {
    visited.add(current.id);

    if (hasOwnManageGrant(current, isGrantee)) return current;

    current = current.parentId ? pagesById.get(current.parentId) : undefined;
  }

  return undefined;
};

/** `von "Flotte"` for a Manage grant of an ancestor */
const managerNote = (
  page: WikiPageAccessSource,
  isGrantee: ManageGranteeTest,
  pagesById: ReadonlyMap<string, WikiPageAccessSource>,
  titleOf: Options["titleOf"],
) => {
  const source = hasOwnManageGrant(page, isGrantee)
    ? undefined
    : findInheritedAdminSource(page, isGrantee, pagesById);
  const sourceTitle = source ? titleOf(source.id) : undefined;

  return sourceTitle ? `von "${sourceTitle}"` : undefined;
};

const tiersOf = ({
  canRead,
  canEdit,
  canAdmin,
}: Pick<ResolvedWikiPageAccess, "canRead" | "canEdit" | "canAdmin">) => ({
  canRead,
  canEdit,
  canAdmin,
});

const inheritedNote = (
  sourceId: string,
  pageId: string,
  titleOf: Options["titleOf"],
) => {
  const sourceTitle = sourceId === pageId ? undefined : titleOf(sourceId);
  return sourceTitle ? `geerbt von "${sourceTitle}"` : undefined;
};

/** The page whose setting gives the highest tier below Manage */
const selectedNote = (
  permissions: ResolvedWikiPageAccess,
  pageId: string,
  titleOf: Options["titleOf"],
) =>
  permissions.canEdit
    ? inheritedNote(permissions.editabilitySourceId, pageId, titleOf)
    : inheritedNote(permissions.visibilitySourceId, pageId, titleOf);

/** Whether the entry gets a tier that not everybody with wiki access has */
const addsOverAnyone = (
  permissions: ResolvedWikiPageAccess,
  anyone: ResolvedWikiPageAccess | undefined,
) =>
  (permissions.canEdit && !anyone?.canEdit) ||
  (permissions.canRead && !anyone?.canRead);

/**
 * Builds the "who can actually do this here?" overview of the permissions
 * dialog, as roles instead of citizens: role memberships are deliberately
 * not expanded. The owner and the citizens of citizen grants appear as their
 * own entries; such a citizen gets the tiers of its grants and its roles.
 *
 * Each entry appears once, with all of its tiers, in the group of the reason
 * for its highest tier. Groups without entries are left out. When everybody
 * with wiki access has a tier, a single entry says so, and roles that get
 * nothing beyond it are left out instead of repeating every role.
 */
export const resolveWikiPageEffectivePermissions = (
  pages: readonly WikiPageAccessSource[],
  roles: readonly WikiPageAccessRole[],
  pageId: string,
  { owner, ownerInheritedFrom, titleOf, grantCitizens = [] }: Options,
): WikiPageAccessGroup[] => {
  const pagesById = new Map(pages.map((page) => [page.id, page]));
  const page = pagesById.get(pageId);
  if (!page) return [];

  const anyone = resolveAnyonePermissions(pages, pageId);

  const entriesByReason = new Map<WikiPageAccessReason, WikiPageAccessEntry[]>(
    Object.values(WikiPageAccessReason).map((reason) => [reason, []]),
  );
  const addEntry = (reason: WikiPageAccessReason, entry: WikiPageAccessEntry) =>
    entriesByReason.get(reason)?.push(entry);

  if (anyone?.canRead) {
    addEntry(WikiPageAccessReason.Everybody, {
      label: "Alle mit Wiki-Zugriff",
      canRead: true,
      canEdit: anyone.canEdit,
      canAdmin: false,
    });
  }

  if (owner) {
    addEntry(WikiPageAccessReason.Owner, {
      citizen: {
        id: owner.id,
        handle: owner.handle,
        deletedAt: owner.deletedAt,
      },
      note: ownerInheritedFrom ? `von "${ownerInheritedFrom}"` : undefined,
      canRead: true,
      canEdit: true,
      canAdmin: true,
    });
  }

  /**
   * The same rule for a role and for a citizen of a citizen grant: the group
   * of the highest tier, and no entry when the tiers give nothing over
   * everybody with wiki access
   */
  const addGranteeEntry = (
    identity: Pick<WikiPageAccessEntry, "roleId" | "citizen">,
    permissions: ResolvedWikiPageAccess,
    hasOverridePermission: boolean,
    isGrantee: ManageGranteeTest,
    selectedReason: WikiPageAccessReason,
  ) => {
    if (permissions.canAdmin && hasOverridePermission) {
      addEntry(WikiPageAccessReason.WikiManager, {
        ...identity,
        ...tiersOf(permissions),
      });
      return;
    }

    if (permissions.canAdmin) {
      addEntry(WikiPageAccessReason.Manager, {
        ...identity,
        note: managerNote(page, isGrantee, pagesById, titleOf),
        ...tiersOf(permissions),
      });
      return;
    }

    if (!addsOverAnyone(permissions, anyone)) return;

    addEntry(selectedReason, {
      ...identity,
      note: selectedNote(permissions, pageId, titleOf),
      ...tiersOf(permissions),
    });
  };

  for (const { role, resolver } of createWikiPageAccessRoleResolvers(
    pages,
    roles,
  )) {
    const permissions = resolver.get(pageId);
    if (!permissions) continue;

    addGranteeEntry(
      { roleId: role.id },
      permissions,
      role.hasOverridePermission,
      isRoleGrantee(role),
      WikiPageAccessReason.SelectedRole,
    );
  }

  /** The owner already has all tiers; a deleted citizen cannot sign in */
  for (const { citizen, viewer } of grantCitizens) {
    if (citizen.id === owner?.id || citizen.deletedAt) continue;

    const permissions = createWikiPageAccessResolver(
      pages,
      viewer,
      pagesById,
    ).get(pageId);
    if (!permissions) continue;

    addGranteeEntry(
      { citizen },
      permissions,
      viewer.hasOverridePermission,
      isCitizenGrantee(citizen.id),
      WikiPageAccessReason.SelectedCitizen,
    );
  }

  return [...entriesByReason]
    .filter(([, entries]) => entries.length > 0)
    .map(([reason, entries]) => ({ reason, entries }));
};
