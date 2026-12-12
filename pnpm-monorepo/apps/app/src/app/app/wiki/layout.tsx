import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { requireAuthenticationPage } from "@/modules/auth/server";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { CreateWikiPageButton } from "@/modules/wiki/components/CreateWikiPageButton";
import { CreateWikiPageProvider } from "@/modules/wiki/components/CreateWikiPageProvider";
import { getWikiContext } from "@/modules/wiki/queries/getWikiContext";
import { getManageableWikiPageTargets } from "@/modules/wiki/utils/getWikiPageTargets";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Wiki);

export default async function Layout({ children }: LayoutProps<"/app/wiki">) {
  const [context, authentication] = await Promise.all([
    getWikiContext(),
    requireAuthenticationPage(),
  ]);

  const allowTopLevel = await authentication.authorize("wiki", "create");
  /**
   * The modal loads the targets itself when it opens (WikiPageTargetsLoader)
   */
  const hasTargets = context
    ? getManageableWikiPageTargets(context).length > 0
    : false;
  const canCreate = allowTopLevel || hasTargets;

  return (
    <CreateWikiPageProvider allowTopLevel={allowTopLevel}>
      <AppLayout
        appId={AppId.Wiki}
        cta={<CreateWikiPageButton canCreate={canCreate} />}
      >
        <MaxWidthContent>{children}</MaxWidthContent>
      </AppLayout>
    </CreateWikiPageProvider>
  );
}
