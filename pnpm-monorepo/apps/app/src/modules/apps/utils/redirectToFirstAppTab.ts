import type { AppId } from "@sam-monorepo/domain";
import { notFound, redirect } from "next/navigation";
import { authorizeAppPage } from "./authorizeAppPage";
import { getAppNavigationTabs } from "./queries/getAppNavigationTabs";

/** For an app whose start page is its first tab that the viewer may open */
export const redirectToFirstAppTab = async (
  appId: AppId,
  requestPath: string,
) => {
  await authorizeAppPage(appId, requestPath);

  const [firstTab] = await getAppNavigationTabs(appId);
  if (!firstTab) notFound();

  redirect(firstTab.url);
};
