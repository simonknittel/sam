import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { getWikiPageLinkTarget } from "@/modules/wiki/queries/getWikiPageLinkTarget";
import { isWikiPageLinkKey } from "@/modules/wiki/utils/wikiPageLinks";
import { AppId } from "@sam-monorepo/domain";
import { notFound, redirect } from "next/navigation";

/**
 * Stable URL for the configurable page links, so client components can link
 * them without resolving the setting themselves.
 */
export default async function Page({
  params,
}: PageProps<"/app/wiki/link/[key]">) {
  await authorizeAppPage(AppId.Wiki, "/app/wiki/link/[key]");

  const { key } = await params;
  if (!isWikiPageLinkKey(key)) notFound();

  const target = await getWikiPageLinkTarget(key);
  redirect(target?.href ?? "/app/wiki");
}
