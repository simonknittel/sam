import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Tile } from "@/modules/common/components/Tile";
import { AdminSettingTiles } from "@/modules/settings/components/AdminSettingTiles";
import { getAdminSetting } from "@/modules/settings/queries/getAdminSettings";
import { WikiFeaturedPagesSettings } from "@/modules/wiki/components/WikiFeaturedPagesSettings";
import { getWikiContext } from "@/modules/wiki/queries/getWikiContext";
import { getManageableWikiPageTargets } from "@/modules/wiki/utils/getWikiPageTargets";
import { resolveWikiFeaturedPages } from "@/modules/wiki/utils/wikiFeaturedPages";
import { AppId, SettingKey } from "@sam-monorepo/domain";
import { forbidden } from "next/navigation";

export const metadata = {
  title: "Einstellungen",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Wiki,
    "/app/wiki/settings",
  );
  await authentication.authorizePage("wiki", "manage");

  return (
    <SuspenseWithErrorBoundaryTile>
      <div className="flex flex-col gap-4">
        <FeaturedPagesTile />
        <AdminSettingTiles appId={AppId.Wiki} />
      </div>
    </SuspenseWithErrorBoundaryTile>
  );
}

/** A special tile: the generic tiles have no sortable list of pages */
const FeaturedPagesTile = async () => {
  const [context, featuredPageIds] = await Promise.all([
    getWikiContext(),
    getAdminSetting(SettingKey.WikiFeaturedPageIds),
  ]);
  if (!context) forbidden();

  /**
   * Only reachable with wiki;manage, which reads every page — so this drops
   * nothing but the ids of pages deleted since they were featured.
   */
  const featuredPages = resolveWikiFeaturedPages(
    featuredPageIds,
    context.pagesById,
    () => true,
  );

  return (
    <Tile heading="Featured Seiten">
      <p className="mb-4 text-sm text-neutral-400">
        Diese Seiten erscheinen in dieser Reihenfolge im Featured-Bereich oben
        auf der Wiki-Startseite.
      </p>
      <WikiFeaturedPagesSettings
        initialPages={featuredPages.map((page) => ({
          id: page.id,
          title: page.title,
        }))}
        targets={getManageableWikiPageTargets(context)}
      />
    </Tile>
  );
};
