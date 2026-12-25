import { WikiPageNamespace, type Prisma } from "@sam-monorepo/database/client";
import {
  AppId,
  collectWikiPageAncestors,
  createBriefingWikiHrefBase,
  getEventContainerOfRow,
  GLOBAL_WIKI_HREF_BASE,
  SearchContentType,
} from "@sam-monorepo/domain";
import { buildWikiPageHref } from "@sam-monorepo/wiki-editor/helpers";
import type { ApplicationContext } from "../../context.js";
import { buildWikiContext } from "../../wiki/wikiContext.js";
import type {
  SearchContentDefinition,
  SearchContentFields,
} from "../searchContentDefinition.js";

const WIKI_PAGE_SEARCH_SELECT = {
  id: true,
  parentId: true,
  title: true,
  slug: true,
  searchText: true,
  eventId: true,
  templateId: true,
  tags: { select: { tag: { select: { name: true } } } },
} as const satisfies Prisma.WikiPageSelect;

type WikiPageSearchRow = Prisma.WikiPageGetPayload<{
  select: typeof WIKI_PAGE_SEARCH_SELECT;
}>;

const loadWikiPages = async (
  { prisma }: Pick<ApplicationContext, "prisma">,
  namespace: WikiPageNamespace,
  toPath: (page: WikiPageSearchRow) => string,
): Promise<SearchContentFields[]> => {
  const pages = await prisma.wikiPage.findMany({
    where: { namespace, deletedAt: null },
    select: WIKI_PAGE_SEARCH_SELECT,
  });
  const pagesById = new Map(pages.map((page) => [page.id, page]));

  return pages.map((page) => {
    // Who can read a page can also read the pages above it
    const breadcrumb = collectWikiPageAncestors(pagesById, page)
      .flatMap((ancestorId) => pagesById.get(ancestorId)?.title ?? [])
      .toReversed();

    return {
      id: page.id,
      title: page.title,
      keywords: [],
      tags: page.tags.map(({ tag }) => tag.name),
      body: page.searchText,
      context: breadcrumb.length > 0 ? breadcrumb.join(" › ") : null,
      date: null,
      path: toPath(page),
      isCurrent: true,
    };
  });
};

export const WIKI_PAGE_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.WikiPage,
  appId: AppId.Wiki,
  hasMeaning: true,
  isAllOrNothing: false,
  canOpenPages: () => true,
  loadContents: (context) =>
    loadWikiPages(context, WikiPageNamespace.WIKI, (page) =>
      buildWikiPageHref(GLOBAL_WIKI_HREF_BASE, page),
    ),
  loadVisibleIds: async (context, actor) => {
    const { pages, permissions } = await buildWikiContext(context, actor);

    return pages
      .filter((page) => permissions.get(page.id)?.canRead)
      .map((page) => page.id);
  },
};

export const BRIEFING_PAGE_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.BriefingPage,
  appId: AppId.Wiki,
  hasMeaning: true,
  isAllOrNothing: false,
  canOpenPages: () => true,
  loadContents: (context) =>
    loadWikiPages(context, WikiPageNamespace.EVENT, (page) => {
      const container = getEventContainerOfRow(page);
      if (!container)
        throw new Error("A briefing page has no event and no event template");

      return buildWikiPageHref(
        createBriefingWikiHrefBase(container, null),
        page,
      );
    }),
  loadVisibleIds: null,
};
