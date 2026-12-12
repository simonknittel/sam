import {
  getSettingFamilyKey,
  SettingFamily,
  SettingKey,
  WikiPageLinkKey,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import {
  readSettingFamilyValue,
  readSettingValues,
} from "../settings/readSettings.js";
import { ADMIN_SETTING_OWNER } from "../settings/settingOwner.js";

export interface WikiSettings {
  readonly iframeAllowlist: string[];
  /**
   * The pages on the landing page of the wiki, in the sequence of the wiki
   * managers. A page that a user deleted after the save stays in the list
   * until the next save: `resolveWikiFeaturedPages()` of the app removes it.
   */
  readonly featuredPageIds: string[];
  /** The dashboard tile checks the read permission of the viewer itself */
  readonly dashboardPageId: string | null;
  /**
   * The page of each page link. The consumers of the links use
   * `findWikiPageLinkTarget()`.
   */
  readonly pageLinkPageIds: Record<WikiPageLinkKey, string | null>;
}

const getPageLinkSettingKey = (key: WikiPageLinkKey) =>
  getSettingFamilyKey(SettingFamily.WikiPageLink, key);

/** No permission check: the values are raw */
export const findWikiSettings = async (
  context: Pick<ApplicationContext, "prisma">,
): Promise<WikiSettings> => {
  const pageLinkKeys = Object.values(WikiPageLinkKey);
  const values = await readSettingValues(context, ADMIN_SETTING_OWNER, [
    SettingKey.WikiIframeAllowlist,
    SettingKey.WikiFeaturedPageIds,
    SettingKey.WikiDashboardPageId,
    ...pageLinkKeys.map(getPageLinkSettingKey),
  ]);

  // `readSettingValues()` parses each value with the schema of its key
  return {
    iframeAllowlist: values.get(SettingKey.WikiIframeAllowlist) as string[],
    featuredPageIds: values.get(SettingKey.WikiFeaturedPageIds) as string[],
    dashboardPageId: values.get(SettingKey.WikiDashboardPageId) as
      string | null,
    pageLinkPageIds: Object.fromEntries(
      pageLinkKeys.map((key) => [
        key,
        values.get(getPageLinkSettingKey(key)) as string | null,
      ]),
    ) as Record<WikiPageLinkKey, string | null>,
  };
};

export interface WikiPageLinkTarget {
  readonly pageId: string;
  readonly title: string;
  readonly slug: string;
}

/**
 * The top bar of each page uses it, and the page checks the permissions when
 * the user opens it
 */
export const findWikiPageLinkTarget = async (
  context: Pick<ApplicationContext, "prisma">,
  { key }: { readonly key: WikiPageLinkKey },
): Promise<WikiPageLinkTarget | null> => {
  const pageId = await readSettingFamilyValue(
    context,
    SettingFamily.WikiPageLink,
    key,
  );
  if (!pageId) return null;

  const page = await context.prisma.wikiPage.findUnique({
    where: { id: pageId },
    select: { id: true, title: true, slug: true, deletedAt: true },
  });
  if (!page || page.deletedAt) return null;

  return { pageId: page.id, title: page.title, slug: page.slug };
};
