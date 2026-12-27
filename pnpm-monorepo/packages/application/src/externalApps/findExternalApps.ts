import {
  parseExternalAppIcon,
  type AppTag,
  type ExternalAppIcon,
} from "@sam-monorepo/domain";
import { ACCESS_GRANT_SELECT } from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import type { CitizenReference } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import {
  buildEditableExternalAppsWhere,
  resolveExternalAppPermissions,
  toExternalAppViewer,
} from "./externalAppAccess.js";
import {
  EXTERNAL_APP_SELECT,
  toAppTags,
  toExternalAppIframe,
  toExternalAppTeam,
  toExternalAppVisibility,
  type ExternalAppIframe,
  type ExternalAppImage,
  type ExternalAppPage,
  type ExternalAppRow,
  type ExternalAppVisibility,
} from "./externalAppRows.js";

interface PublishedExternalAppBase {
  readonly id: string;
  readonly name: string;
  readonly tags: readonly AppTag[];
  readonly isFeatured: boolean;
}

/** An app that the actor can open, as the tiles and the lists show it */
export interface OpenablePublishedExternalApp extends PublishedExternalAppBase {
  readonly canOpen: true;
  readonly slug: string;
  readonly description: string | null;
  readonly icon: ExternalAppIcon;
  readonly image: ExternalAppImage | null;
  /** The pages for the menu "Neu" */
  readonly createMenuPages: readonly Pick<ExternalAppPage, "slug" | "title">[];
}

/**
 * An app that the actor cannot open. The name is only for the order of the
 * list: do not show it to the actor.
 */
export interface RedactedPublishedExternalApp extends PublishedExternalAppBase {
  readonly canOpen: false;
}

export type PublishedExternalApp =
  OpenablePublishedExternalApp | RedactedPublishedExternalApp;

/**
 * The published apps with an iframe, sorted by name. The shell of the web app
 * calls it on each page.
 */
export const findPublishedExternalApps = (
  context: ApplicationContext,
  actor: Actor,
): Promise<PublishedExternalApp[]> =>
  withSpan(context, "findPublishedExternalApps", async () => {
    const viewer = toExternalAppViewer(actor);
    const apps = await context.prisma.externalApp.findMany({
      where: { publishedAt: { not: null }, iframe: { isNot: null } },
      select: {
        ...EXTERNAL_APP_SELECT,
        accessGrants: { select: ACCESS_GRANT_SELECT },
      },
      orderBy: { name: "asc" },
    });

    return apps.map((app): PublishedExternalApp => {
      const base = {
        id: app.id,
        name: app.name,
        tags: toAppTags(app.tags),
        isFeatured: app.featuredAt !== null,
      };
      if (!resolveExternalAppPermissions(app, viewer).canOpen)
        return { ...base, canOpen: false };

      return {
        ...base,
        canOpen: true,
        slug: app.slug,
        description: app.description,
        icon: parseExternalAppIcon(app.icon),
        image: app.image,
        createMenuPages: (app.iframe?.pages ?? [])
          .filter((page) => page.isInCreateMenu)
          .map(({ slug, title }) => ({ slug, title })),
      };
    });
  });

/** The app for its pages */
export interface OpenedExternalApp {
  readonly name: string;
  readonly slug: string;
  readonly description: string | null;
  readonly team: readonly CitizenReference[];
  readonly iframe: ExternalAppIframe;
}

/**
 * Null when the app does not exist, has no iframe, or when the actor cannot
 * open it. The team and the managers can also open a draft.
 */
export const findExternalAppBySlug = (
  context: ApplicationContext,
  actor: Actor,
  slug: string,
): Promise<OpenedExternalApp | null> =>
  withSpan(context, "findExternalAppBySlug", async () => {
    const app = await context.prisma.externalApp.findUnique({
      where: { slug },
      select: EXTERNAL_APP_SELECT,
    });
    const iframe = toExternalAppIframe(app?.iframe ?? null);
    if (
      !app ||
      !iframe ||
      !resolveExternalAppPermissions(app, toExternalAppViewer(actor)).canOpen
    )
      return null;

    return {
      name: app.name,
      slug: app.slug,
      description: app.description,
      team: toExternalAppTeam(app.accessGrants),
      iframe,
    };
  });

/** An app for the admin page */
export interface EditableExternalApp {
  readonly id: string;
  readonly name: string;
  readonly slug: string;
  readonly description: string | null;
  readonly icon: ExternalAppIcon;
  readonly tags: readonly AppTag[];
  readonly isFeatured: boolean;
  readonly isPublished: boolean;
  readonly image: ExternalAppImage | null;
  readonly team: readonly CitizenReference[];
  readonly visibility: ExternalAppVisibility;
  readonly iframe: ExternalAppIframe | null;
  /** False for the team, which changes only the description and the image */
  readonly canManage: boolean;
}

const toEditableExternalApp = (
  actor: Actor,
  app: ExternalAppRow,
): EditableExternalApp => ({
  id: app.id,
  name: app.name,
  slug: app.slug,
  description: app.description,
  icon: parseExternalAppIcon(app.icon),
  tags: toAppTags(app.tags),
  isFeatured: app.featuredAt !== null,
  isPublished: app.publishedAt !== null,
  image: app.image,
  team: toExternalAppTeam(app.accessGrants),
  visibility: toExternalAppVisibility(actor, app.accessGrants),
  iframe: toExternalAppIframe(app.iframe),
  canManage: resolveExternalAppPermissions(app, toExternalAppViewer(actor))
    .canManage,
});

/** All apps for a manager, and the own apps for a team member */
export const findEditableExternalApps = (
  context: ApplicationContext,
  actor: Actor,
): Promise<EditableExternalApp[]> =>
  withSpan(context, "findEditableExternalApps", async () => {
    const apps = await context.prisma.externalApp.findMany({
      where: buildEditableExternalAppsWhere(toExternalAppViewer(actor)),
      select: EXTERNAL_APP_SELECT,
      orderBy: { name: "asc" },
    });

    return apps.map((app) => toEditableExternalApp(actor, app));
  });

/** Null when the app does not exist, or when the actor cannot change it */
export const findEditableExternalApp = (
  context: ApplicationContext,
  actor: Actor,
  externalAppId: string,
): Promise<EditableExternalApp | null> =>
  withSpan(context, "findEditableExternalApp", async () => {
    const app = await context.prisma.externalApp.findFirst({
      where: {
        AND: [
          { id: externalAppId },
          buildEditableExternalAppsWhere(toExternalAppViewer(actor)),
        ],
      },
      select: EXTERNAL_APP_SELECT,
    });

    return app && toEditableExternalApp(actor, app);
  });

/** Whether the admin page shows something to the actor */
export const canUseExternalAppAdministration = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<boolean> => {
  const viewer = toExternalAppViewer(actor);
  if (viewer.hasOverridePermission) return true;
  if (viewer.citizenId === null) return false;

  const app = await context.prisma.externalApp.findFirst({
    where: buildEditableExternalAppsWhere(viewer),
    select: { id: true },
  });

  return app !== null;
};
