import { SettingFamily, type WikiPageLinkKey } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { readSettingFamilyValue } from "../settings/readSettings.js";

export interface WikiPageLinkTarget {
  readonly pageId: string;
  readonly title: string;
  readonly slug: string;
}

/**
 * The page of a page link, or null when the link is not set or the page is
 * in the trash. The top bar of each page uses it, and the page checks the
 * permissions when the user opens it.
 */
export const findWikiPageLinkTarget = async (
  context: Pick<ApplicationContext, "prisma">,
  { key }: { readonly key: WikiPageLinkKey },
): Promise<WikiPageLinkTarget | null> => {
  const pageId = await readSettingFamilyValue(
    context.prisma,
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
