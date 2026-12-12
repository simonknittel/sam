import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Link } from "@/modules/common/components/Link";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import { getAdminSetting } from "@/modules/settings/queries/getAdminSettings";
import { WikiFeaturedPages } from "@/modules/wiki/components/WikiFeaturedPages";
import { WikiPageIcon } from "@/modules/wiki/components/WikiPageIcon";
import { WikiSearch } from "@/modules/wiki/components/WikiSearch";
import {
  getWikiContext,
  type WikiContextPage,
} from "@/modules/wiki/queries/getWikiContext";
import { getWikiRecentVisitPageIds } from "@/modules/wiki/queries/getWikiRecentVisitPageIds";
import { resolveWikiFeaturedPages } from "@/modules/wiki/utils/wikiFeaturedPages";
import {
  getAccessibleWikiPage,
  WikiPageAccessTier,
} from "@sam-monorepo/application";
import { AppId, SettingKey } from "@sam-monorepo/domain";
import { forbidden } from "next/navigation";

const RECENT_LIMIT = 20;

export default async function Page() {
  await authorizeAppPage(AppId.Wiki, "/app/wiki");

  return (
    <SuspenseWithErrorBoundaryTile>
      <Landing />
    </SuspenseWithErrorBoundaryTile>
  );
}

const Landing = async () => {
  const [context, recentVisitPageIds, featuredPageIds] = await Promise.all([
    getWikiContext(),
    getWikiRecentVisitPageIds(),
    getAdminSetting(SettingKey.WikiFeaturedPageIds),
  ]);
  if (!context) forbidden();

  const visiblePage = (pageId: string) =>
    getAccessibleWikiPage(context, pageId, WikiPageAccessTier.Read);

  const featuredPages = resolveWikiFeaturedPages(
    featuredPageIds,
    context.pagesById,
    (pageId) => context.permissions.get(pageId)?.canRead === true,
  );

  const recentlyVisited = recentVisitPageIds
    .map(visiblePage)
    .filter((page) => page !== null)
    .slice(0, RECENT_LIMIT);

  const readablePages = context.pages.filter(
    (page) => context.permissions.get(page.id)?.canRead,
  );

  const recentlyUpdated = readablePages
    .toSorted((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, RECENT_LIMIT);

  const recentlyCreated = readablePages
    .toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, RECENT_LIMIT);

  return (
    <div className="flex flex-col gap-0.5">
      <section className="rounded-primary bg-secondary p-4">
        <WikiSearch className="mx-auto w-full max-w-xl" />
      </section>

      {featuredPages.length > 0 && <WikiFeaturedPages pages={featuredPages} />}

      {(recentlyVisited.length > 0 ||
        recentlyUpdated.length > 0 ||
        recentlyCreated.length > 0) && (
        <div className="grid gap-0.5 lg:grid-cols-2 xl:grid-cols-3">
          {recentlyVisited.length > 0 && (
            <PageListSection
              heading="Zuletzt besucht"
              pages={recentlyVisited}
            />
          )}

          {recentlyUpdated.length > 0 && (
            <PageListSection
              heading="Zuletzt aktualisiert"
              pages={recentlyUpdated}
              timestamp={PageListTimestamp.UpdatedAt}
            />
          )}

          {recentlyCreated.length > 0 && (
            <PageListSection
              heading="Zuletzt erstellt"
              pages={recentlyCreated}
              timestamp={PageListTimestamp.CreatedAt}
            />
          )}
        </div>
      )}
    </div>
  );
};

enum PageListTimestamp {
  CreatedAt = "createdAt",
  UpdatedAt = "updatedAt",
}

interface PageListSectionProps {
  readonly heading: string;
  readonly pages: WikiContextPage[];
  readonly timestamp?: PageListTimestamp;
}

const PageListSection = ({
  heading,
  pages,
  timestamp,
}: PageListSectionProps) => {
  return (
    <section className="rounded-primary bg-secondary p-4">
      <h2 className="font-mono text-xl font-bold uppercase">{heading}</h2>

      <ul className="mt-4 flex flex-col gap-2">
        {pages.map((page) => (
          <li
            key={page.id}
            className="flex items-baseline justify-between gap-2"
          >
            <Link
              href={`/app/wiki/${page.id}/${page.slug}`}
              className="inline-flex items-center gap-2 text-interaction-500 hover:text-interaction-300"
            >
              {page.iconId && <WikiPageIcon iconId={page.iconId} />}
              {page.title}
            </Link>

            {timestamp && (
              <span className="text-sm text-neutral-500">
                {formatDate(page[timestamp])}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
