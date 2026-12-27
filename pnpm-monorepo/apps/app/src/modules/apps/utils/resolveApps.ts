import type { Page } from "@/modules/common/components/layouts/DefaultLayout/Navigation";
import { getPublicUploadUrl } from "@/modules/common/utils/getPublicUploadUrl";
import { getExternalAppHref } from "@/modules/external-apps/utils/externalAppHref";
import { renderExternalAppIcon } from "@/modules/external-apps/utils/externalAppIcons";
import {
  satisfiesAnyPermissionString,
  type Actor,
  type OpenablePublishedExternalApp,
  type PublishedExternalApp,
} from "@sam-monorepo/application";
import {
  APP_NAMES,
  EXTERNAL_APP_ABOUT_PAGE_SLUG,
  toIntegratedAppKey,
  type ReadMarkerSubject,
} from "@sam-monorepo/domain";
import { INTEGRATED_APPS } from "./INTEGRATED_APPS";
import {
  AppKind,
  type AppAccessRule,
  type AppImage,
  type AppLink,
  type AppTabDefinition,
  type CommandMenuAppEntry,
  type CommandMenuSubEntry,
  type CreateFormEntry,
  type CreateLinkEntry,
  type IntegratedAppDefinition,
} from "./types";

/**
 * The functions of this file read the manifest (`INTEGRATED_APPS`) for one
 * actor, and add the external apps from the database. The queries of the
 * module bind them to the request.
 */

export const isAllowedByRule = async (
  rule: AppAccessRule | undefined,
  actor: Actor,
) => {
  if (!rule) return true;
  if (!satisfiesAnyPermissionString(actor, rule.permissionStrings))
    return false;

  return rule.check ? await rule.check(actor) : true;
};

/** The rule of the page rule whose route contains the page, else the rule of the app */
export const getPageAccessRule = (
  app: IntegratedAppDefinition,
  requestPath: string,
): AppAccessRule =>
  app.pageRules?.find(
    (pageRule) =>
      requestPath === pageRule.path ||
      requestPath.startsWith(`${pageRule.path}/`),
  )?.access ?? app.access;

const filterAllowed = async <Item extends { readonly access?: AppAccessRule }>(
  items: readonly Item[],
  actor: Actor,
) => {
  const allowed = await Promise.all(
    items.map((item) => isAllowedByRule(item.access, actor)),
  );

  return items.filter((_item, index) => allowed[index]);
};

const toIntegratedAppLink = async (
  app: IntegratedAppDefinition,
  actor: Actor,
): Promise<AppLink> => {
  if (!(await isAllowedByRule(app.access, actor)))
    return {
      kind: AppKind.Redacted,
      id: app.id,
      tags: app.tags,
      featured: app.featured,
    };

  return {
    kind: AppKind.Integrated,
    name: APP_NAMES[app.id],
    slug: app.id,
    href: app.href,
    description: app.description,
    image: app.imageSrc && { src: app.imageSrc, isUnoptimized: false },
    tags: app.tags,
    featured: app.featured,
    aboutHref: null,
  };
};

const UNOPTIMIZED_MIME_TYPES: readonly string[] = [
  "image/svg+xml",
  "image/gif",
];

const toExternalAppImage = (
  image: OpenablePublishedExternalApp["image"],
): AppImage | null =>
  image && {
    src: getPublicUploadUrl(image.id),
    isUnoptimized: UNOPTIMIZED_MIME_TYPES.includes(image.mimeType),
  };

const toExternalAppLink = (app: PublishedExternalApp): AppLink => {
  const base = { tags: app.tags, featured: app.isFeatured };
  if (!app.canOpen) return { ...base, kind: AppKind.Redacted, id: app.id };

  return {
    ...base,
    kind: AppKind.External,
    name: app.name,
    slug: app.slug,
    href: getExternalAppHref(app.slug),
    description: app.description,
    image: toExternalAppImage(app.image),
    aboutHref: getExternalAppHref(app.slug, EXTERNAL_APP_ABOUT_PAGE_SLUG),
  };
};

/**
 * Sorted by name. An app that the actor may not open stays in the list,
 * redacted. The browser cannot sort the list, because these apps have no name
 * there.
 */
export const resolveAppLinks = async (
  actor: Actor,
  externalApps: readonly PublishedExternalApp[],
): Promise<AppLink[]> => {
  const integratedLinks = await Promise.all(
    Object.values(INTEGRATED_APPS).map(async (app) => ({
      name: APP_NAMES[app.id],
      link: await toIntegratedAppLink(app, actor),
    })),
  );
  const externalLinks = externalApps.map((app) => ({
    name: app.name,
    link: toExternalAppLink(app),
  }));

  return [...integratedLinks, ...externalLinks]
    .toSorted((first, second) => first.name.localeCompare(second.name, "de"))
    .map(({ link }) => link);
};

/** Empty for an actor without access to the app */
export const resolveNavigationTabs = async (
  app: IntegratedAppDefinition,
  actor: Actor,
): Promise<Page[]> => {
  if (!(await isAllowedByRule(app.access, actor))) return [];

  const tabGroups = await Promise.all(
    app.navigation.map(async (entry): Promise<Page[]> => {
      if ("load" in entry) return entry.load(actor);

      if (!(await isAllowedByRule(entry.access, actor))) return [];

      const count = entry.count ? await entry.count() : 0;

      return [
        {
          title: count > 0 ? `${entry.title} (${count})` : entry.title,
          url: entry.url,
          icon: entry.icon,
          external: entry.external,
        },
      ];
    }),
  );

  return tabGroups.flat();
};

/** Null also when the actor may use none of them: the entry opens the app */
const resolveCommandMenuSubEntries = async (
  app: IntegratedAppDefinition,
  actor: Actor,
): Promise<CommandMenuSubEntry[] | null> => {
  const { subEntries } = app.commandMenu;
  if (!subEntries) return null;

  const definitions =
    typeof subEntries === "function" ? subEntries(actor) : subEntries;
  const allowedDefinitions = await filterAllowed(definitions, actor);
  if (allowedDefinitions.length <= 0) return null;

  return allowedDefinitions.map(({ label, keywords, target }) => ({
    label,
    keywords,
    target,
  }));
};

/**
 * Without the tabs that come from data and the tabs that open a different
 * site. The entry of the app already opens its first page.
 */
const resolveCommandMenuTabs = async (
  app: IntegratedAppDefinition,
  actor: Actor,
  subEntries: readonly CommandMenuSubEntry[] | null,
): Promise<CommandMenuSubEntry[]> => {
  const knownHrefs = new Set([
    app.href,
    ...(subEntries ?? []).flatMap(({ target }) =>
      "href" in target ? target.href : [],
    ),
  ]);
  const tabs = app.navigation.filter(
    (entry): entry is AppTabDefinition =>
      !("load" in entry) && !entry.external && !knownHrefs.has(entry.url),
  );

  return (await filterAllowed(tabs, actor)).map(({ title, url }) => ({
    label: title,
    target: { href: url },
  }));
};

/** Only the apps that the actor may open */
export const resolveCommandMenuEntries = async (
  actor: Actor,
  externalApps: readonly PublishedExternalApp[],
): Promise<CommandMenuAppEntry[]> => {
  const integratedEntries = await Promise.all(
    (await filterAllowed(Object.values(INTEGRATED_APPS), actor)).map(
      async (app): Promise<CommandMenuAppEntry> => {
        const subEntries = await resolveCommandMenuSubEntries(app, actor);

        return {
          slug: app.id,
          label: APP_NAMES[app.id],
          keywords: app.commandMenu.keywords,
          icon: app.icon,
          href: app.href,
          subEntries,
          tabs: await resolveCommandMenuTabs(app, actor, subEntries),
        };
      },
    ),
  );

  const externalEntries = externalApps
    .filter((app) => app.canOpen)
    .map((app): CommandMenuAppEntry => ({
      slug: `external-${app.slug}`,
      label: app.name,
      keywords: [],
      icon: renderExternalAppIcon(app.icon),
      href: getExternalAppHref(app.slug),
      subEntries: null,
      tabs: [],
    }));

  return [...integratedEntries, ...externalEntries];
};

export interface CreateEntries {
  readonly forms: CreateFormEntry[];
  readonly links: CreateLinkEntry[];
}

/**
 * A form has its own rule, independent of the access to its app. A page of
 * an external app follows the access to the app.
 */
export const resolveCreateEntries = async (
  actor: Actor,
  externalApps: readonly PublishedExternalApp[],
): Promise<CreateEntries> => {
  const forms = (
    await filterAllowed(
      Object.values(INTEGRATED_APPS).flatMap((app) => app.createForms),
      actor,
    )
  ).map((definition): CreateFormEntry => ({
    id: definition.id,
    label: definition.label,
    heading: definition.heading,
    width: definition.width,
    form: definition.form,
  }));

  const links = externalApps
    .filter((app) => app.canOpen)
    .flatMap((app) =>
      app.createMenuPages.map((page): CreateLinkEntry => ({
        label: page.title,
        href: getExternalAppHref(app.slug, page.slug),
      })),
    );

  return { forms, links };
};

/**
 * The sum of the badge sources of each app, by the key of the app. An app
 * without a count above 0 is not in the result.
 */
export const resolveAppDotBadgeCounts = (
  newItemCounts: Readonly<Record<ReadMarkerSubject, number>>,
): Record<string, number> => {
  const countsByApp = Object.values(INTEGRATED_APPS).map(
    (app) =>
      [
        toIntegratedAppKey(app.id),
        app.badgeSources.reduce(
          (sum, subject) => sum + newItemCounts[subject],
          0,
        ),
      ] as const,
  );

  return Object.fromEntries(countsByApp.filter(([, count]) => count > 0));
};
