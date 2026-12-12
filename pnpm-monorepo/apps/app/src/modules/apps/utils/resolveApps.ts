import type { Page } from "@/modules/common/components/layouts/DefaultLayout/Navigation";
import {
  countNewItemsBySubject,
  countOpenDecisions,
  listOpenDecisions,
  OPEN_DECISION_GROUP_LIMIT,
  satisfiesAnyPermissionString,
  type Actor,
  type ApplicationContext,
} from "@sam-monorepo/application";
import { APP_NAMES, type AppId } from "@sam-monorepo/domain";
import { EXTERNAL_APPS, INTEGRATED_APPS } from "./INTEGRATED_APPS";
import {
  AppKind,
  BadgeSourceType,
  type AppAccessRule,
  type AppLink,
  type BadgeSource,
  type CommandMenuAppEntry,
  type CommandMenuSubEntry,
  type CreateFormEntry,
  type CreateLinkEntry,
  type OpenDecisionEntry,
  type ExternalAppDefinition,
  type IntegratedAppDefinition,
} from "./types";

/**
 * The functions of this file read the manifest (`INTEGRATED_APPS` and
 * `EXTERNAL_APPS`) for one actor. The queries of the module bind them to the
 * request.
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

export const findIntegratedApp = (appId: AppId): IntegratedAppDefinition => {
  const app = INTEGRATED_APPS.find((candidate) => candidate.id === appId);
  if (!app) throw new Error(`The app ${appId} is not in INTEGRATED_APPS`);

  return app;
};

export const findExternalApp = (slug: string) =>
  EXTERNAL_APPS.find((app) => app.slug === slug) ?? null;

export const getExternalAppHref = (app: ExternalAppDefinition) =>
  "externalUrl" in app.defaultPage
    ? app.defaultPage.externalUrl
    : `/app/external/${app.slug}`;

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
  const name = APP_NAMES[app.id];

  if (!(await isAllowedByRule(app.access, actor)))
    return {
      kind: AppKind.Redacted,
      name,
      tags: app.tags,
      featured: app.featured,
    };

  return {
    kind: AppKind.Integrated,
    name,
    slug: app.id,
    href: app.href,
    description: app.description,
    imageSrc: app.imageSrc,
    tags: app.tags,
    featured: app.featured,
    opensExternally: false,
    aboutHref: null,
  };
};

const toExternalAppLink = async (
  app: ExternalAppDefinition,
  actor: Actor,
): Promise<AppLink> => {
  if (!(await isAllowedByRule(app.access, actor)))
    return {
      kind: AppKind.Redacted,
      name: app.name,
      tags: app.tags,
      featured: app.featured,
    };

  return {
    kind: AppKind.External,
    name: app.name,
    slug: app.slug,
    href: getExternalAppHref(app),
    description: app.description,
    imageSrc: app.imageSrc,
    tags: app.tags,
    featured: app.featured,
    opensExternally: "externalUrl" in app.defaultPage,
    aboutHref: `/app/external/${app.slug}/about`,
  };
};

/** An app that the actor may not open stays in the list, redacted */
export const resolveAppLinks = async (actor: Actor): Promise<AppLink[]> =>
  Promise.all([
    ...INTEGRATED_APPS.map((app) => toIntegratedAppLink(app, actor)),
    ...EXTERNAL_APPS.map((app) => toExternalAppLink(app, actor)),
  ]);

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

      const count = entry.count ? await entry.count(actor) : 0;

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

const resolveCommandMenuSubEntries = async (
  app: IntegratedAppDefinition,
  actor: Actor,
): Promise<CommandMenuSubEntry[] | null> => {
  const { subEntries } = app.commandMenu;
  if (!subEntries) return null;

  const definitions =
    typeof subEntries === "function" ? subEntries(actor) : subEntries;

  return (await filterAllowed(definitions, actor)).map((definition) => ({
    label: definition.label,
    keywords: definition.keywords ?? [],
    target: definition.target,
  }));
};

/** Only the apps that the actor may open */
export const resolveCommandMenuEntries = async (
  actor: Actor,
): Promise<CommandMenuAppEntry[]> => {
  const integratedEntries = await Promise.all(
    (await filterAllowed(INTEGRATED_APPS, actor)).map(
      async (app): Promise<CommandMenuAppEntry> => ({
        slug: app.id,
        label: APP_NAMES[app.id],
        keywords: app.commandMenu.keywords,
        icon: app.icon,
        href: app.href,
        subEntries: await resolveCommandMenuSubEntries(app, actor),
      }),
    ),
  );

  const externalEntries = (await filterAllowed(EXTERNAL_APPS, actor)).map(
    (app): CommandMenuAppEntry => ({
      slug: `external-${app.slug}`,
      label: app.name,
      keywords: app.commandMenu.keywords,
      icon: app.icon,
      href: `/app/external/${app.slug}`,
      subEntries: null,
    }),
  );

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
): Promise<CreateEntries> => {
  const forms = (
    await filterAllowed(
      INTEGRATED_APPS.flatMap((app) => app.createForms),
      actor,
    )
  ).map((definition): CreateFormEntry => ({
    id: definition.id,
    label: definition.label,
    heading: definition.heading,
    width: definition.width,
    form: definition.form,
  }));

  const links = (await filterAllowed(EXTERNAL_APPS, actor)).flatMap((app) =>
    app.createLinks.map((link): CreateLinkEntry => ({
      label: link.title,
      href: `/app/external/${app.slug}/${link.slug}`,
    })),
  );

  return { forms, links };
};

/**
 * The sum of the badge sources of each app, by the slug of the app. An app
 * without a count above 0 is not in the result.
 */
export const resolveAppDotBadgeCounts = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<Record<string, number>> => {
  const newItemCounts = await countNewItemsBySubject(context, actor);

  const countBadgeSource = async (source: BadgeSource) => {
    switch (source.type) {
      case BadgeSourceType.ReadMarker:
        return newItemCounts[source.subject];

      case BadgeSourceType.OpenDecision:
        return countOpenDecisions(context, actor, source.kind);

      default:
        throw new Error(
          `Unknown badge source type: ${source satisfies never}`,
        );
    }
  };

  const countsByApp = await Promise.all(
    INTEGRATED_APPS.map(async (app) => {
      const counts = await Promise.all(app.badgeSources.map(countBadgeSource));
      return [app.id, counts.reduce((sum, count) => sum + count, 0)] as const;
    }),
  );

  return Object.fromEntries(countsByApp.filter(([, count]) => count > 0));
};

/** The subjects with open decisions of the viewer, the oldest first */
export const resolveOpenDecisionEntries = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<OpenDecisionEntry[]> => {
  const entriesBySource = await Promise.all(
    INTEGRATED_APPS.flatMap((app) =>
      app.badgeSources.map(async (source) => {
        if (source.type !== BadgeSourceType.OpenDecision) return [];

        const groups = await listOpenDecisions(context, actor, source.kind);
        return groups.map((group) => ({
          oldestAt: group.oldestAt,
          entry: {
            key: `${group.kind}:${group.subjectId}`,
            appName: APP_NAMES[app.id],
            subjectName: group.subjectName,
            description: source.describe(group.count),
            href: source.href(group.subjectId),
          } satisfies OpenDecisionEntry,
        }));
      }),
    ),
  );

  return entriesBySource
    .flat()
    .toSorted((first, second) => first.oldestAt.getTime() - second.oldestAt.getTime())
    .slice(0, OPEN_DECISION_GROUP_LIMIT)
    .map(({ entry }) => entry);
};
