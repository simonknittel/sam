import type { Prisma } from "@sam-monorepo/database/client";
import {
  AppTag,
  getRoleAccessGrants,
  isEveryoneGrant,
  isExternalAppTokenResource,
  parseExternalAppIcon,
  type AuditExternalApp,
  type PermissionSet,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import {
  CITIZEN_REFERENCE_SELECT,
  toCitizenReferences,
  type CitizenReference,
} from "../citizenReference.js";
import { isRoleVisible } from "../roles/roleVisibility.js";

export const EXTERNAL_APP_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  icon: true,
  tags: true,
  featuredAt: true,
  publishedAt: true,
  image: { select: { id: true, mimeType: true } },
  iframe: {
    select: {
      allow: true,
      sandbox: true,
      tokenAudience: true,
      tokenPermissionResources: true,
      pages: {
        select: { slug: true, title: true, url: true, isInCreateMenu: true },
        orderBy: { position: "asc" },
      },
    },
  },
  accessGrants: {
    select: {
      ...ACCESS_GRANT_SELECT,
      granteeCitizen: { select: CITIZEN_REFERENCE_SELECT },
    },
  },
} as const satisfies Prisma.ExternalAppSelect;

export type ExternalAppRow = Prisma.ExternalAppGetPayload<{
  select: typeof EXTERNAL_APP_SELECT;
}>;

export type ExternalAppImage = NonNullable<ExternalAppRow["image"]>;

export interface ExternalAppPage {
  /** An empty text for the start page */
  readonly slug: string;
  readonly title: string;
  readonly url: string;
  readonly isInCreateMenu: boolean;
}

export interface ExternalAppToken {
  readonly audience: string;
  readonly permissionResources: PermissionSet["resource"][];
}

export interface ExternalAppIframe {
  readonly allow: string | null;
  readonly sandbox: string | null;
  /** Null: the app gets no token */
  readonly token: ExternalAppToken | null;
  /** In the order of the tabs. The first page is the start page. */
  readonly pages: readonly ExternalAppPage[];
}

const APP_TAGS: readonly string[] = Object.values(AppTag);

/** Without a stored value that is not a tag any more */
export const toAppTags = (tags: readonly string[]): AppTag[] =>
  tags.filter((tag): tag is AppTag => APP_TAGS.includes(tag));

export const toExternalAppIframe = (
  iframe: ExternalAppRow["iframe"],
): ExternalAppIframe | null =>
  iframe && {
    allow: iframe.allow,
    sandbox: iframe.sandbox,
    token:
      iframe.tokenAudience === null
        ? null
        : {
            audience: iframe.tokenAudience,
            permissionResources: iframe.tokenPermissionResources.filter(
              isExternalAppTokenResource,
            ),
          },
    pages: iframe.pages,
  };

/** Without the deleted citizens, sorted by the handle */
export const toExternalAppTeam = (
  accessGrants: ExternalAppRow["accessGrants"],
): CitizenReference[] =>
  toCitizenReferences(
    accessGrants.flatMap(({ granteeCitizen }) => granteeCitizen ?? []),
  ).toSorted((first, second) =>
    (first.handle ?? "").localeCompare(second.handle ?? ""),
  );

export interface ExternalAppVisibility {
  readonly isEveryone: boolean;
  /** Only the roles that the actor can see */
  readonly roleIds: string[];
  readonly hiddenRoleCount: number;
}

export const toExternalAppVisibility = (
  actor: Actor,
  accessGrants: ExternalAppRow["accessGrants"],
): ExternalAppVisibility => {
  const grants = toAccessGrants(accessGrants);
  const roleGrants = getRoleAccessGrants(grants);
  const roleIds = roleGrants
    .map(({ roleId }) => roleId)
    .filter((roleId) => isRoleVisible(actor, roleId));

  return {
    isEveryone: grants.some(isEveryoneGrant),
    roleIds,
    hiddenRoleCount: roleGrants.length - roleIds.length,
  };
};

export const toAuditExternalApp = (app: ExternalAppRow): AuditExternalApp => {
  const iframe = toExternalAppIframe(app.iframe);

  return {
    name: app.name,
    slug: app.slug,
    description: app.description,
    icon: parseExternalAppIcon(app.icon),
    tags: toAppTags(app.tags),
    isFeatured: app.featuredAt !== null,
    isPublished: app.publishedAt !== null,
    imageId: app.image?.id ?? null,
    iframe: iframe && {
      allow: iframe.allow,
      sandbox: iframe.sandbox,
      token: iframe.token && {
        audience: iframe.token.audience,
        permissionResources: [...iframe.token.permissionResources],
      },
      pages: iframe.pages.map(({ slug, title, url, isInCreateMenu }) => ({
        slug,
        title,
        url,
        isInCreateMenu,
      })),
    },
  };
};
