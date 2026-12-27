import {
  parseExternalAppIcon,
  type AppTag,
  type ExternalAppIcon,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import {
  resolveExternalAppPermissions,
  toExternalAppViewer,
} from "./externalAppAccess.js";
import {
  toAppTags,
  toExternalAppIframe,
  toExternalAppTeam,
  toExternalAppVisibility,
  type ExternalAppRow,
} from "./externalAppRows.js";

interface ExternalAppPageOutput {
  readonly slug: string;
  readonly title: string;
  readonly url: string;
  readonly is_in_create_menu: boolean;
}

interface ExternalAppIframeOutput {
  readonly allow: string | null;
  readonly sandbox: string | null;
  readonly token: {
    readonly audience: string;
    readonly permission_resources: string[];
  } | null;
  readonly pages: ExternalAppPageOutput[];
}

export interface ExternalAppOutput {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  /** The page of SAM that shows the app. Null without an iframe. */
  readonly url: string | null;
  readonly description: string | null;
  readonly icon: ExternalAppIcon;
  readonly tags: AppTag[];
  readonly is_featured: boolean;
  readonly is_published: boolean;
  /** "Verantwortliche", without the deleted citizens */
  readonly team: CitizenReference[];
  readonly can_edit: boolean;
  readonly can_manage: boolean;
  /** Null for a user who can only open the app */
  readonly settings: {
    readonly visibility: {
      readonly everyone: boolean;
      /** Only the roles that the actor can see */
      readonly role_ids: string[];
      readonly hidden_role_count: number;
    };
    /** Null: the feature is off, thus nobody can open the app */
    readonly iframe: ExternalAppIframeOutput | null;
  } | null;
}

const toSettingsOutput = (
  actor: Actor,
  app: ExternalAppRow,
): NonNullable<ExternalAppOutput["settings"]> => {
  const visibility = toExternalAppVisibility(actor, app.accessGrants);
  const iframe = toExternalAppIframe(app.iframe);

  return {
    visibility: {
      everyone: visibility.isEveryone,
      role_ids: visibility.roleIds,
      hidden_role_count: visibility.hiddenRoleCount,
    },
    iframe: iframe && {
      allow: iframe.allow,
      sandbox: iframe.sandbox,
      token: iframe.token && {
        audience: iframe.token.audience,
        permission_resources: iframe.token.permissionResources,
      },
      pages: iframe.pages.map((page) => ({
        slug: page.slug,
        title: page.title,
        url: page.url,
        is_in_create_menu: page.isInCreateMenu,
      })),
    },
  };
};

export const toExternalAppOutput = (
  { urls }: Pick<ApplicationContext, "urls">,
  actor: Actor,
  app: ExternalAppRow,
): ExternalAppOutput => {
  const { canEdit, canManage } = resolveExternalAppPermissions(
    app,
    toExternalAppViewer(actor),
  );

  return {
    id: app.id,
    name: app.name,
    slug: app.slug,
    url: app.iframe && new URL(`/app/external/${app.slug}`, urls.baseUrl).href,
    description: app.description,
    icon: parseExternalAppIcon(app.icon),
    tags: toAppTags(app.tags),
    is_featured: app.featuredAt !== null,
    is_published: app.publishedAt !== null,
    team: toExternalAppTeam(app.accessGrants),
    can_edit: canEdit,
    can_manage: canManage,
    settings: canEdit ? toSettingsOutput(actor, app) : null,
  };
};
