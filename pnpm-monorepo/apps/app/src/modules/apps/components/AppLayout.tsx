import { DefaultLayout } from "@/modules/common/components/layouts/DefaultLayout";
import { APP_NAMES, type AppId } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { getAppNavigationTabs } from "../utils/queries/getAppNavigationTabs";
import { findIntegratedApp } from "../utils/resolveApps";

interface Props {
  readonly appId: AppId;
  readonly cta?: ReactNode;
  readonly children: ReactNode;
}

/** The frame of an integrated app, with its name and tabs from the manifest */
export const AppLayout = async ({ appId, cta, children }: Props) => {
  const app = findIntegratedApp(appId);
  const pages =
    app.navigation.length > 0 ? await getAppNavigationTabs(appId) : null;

  return (
    <DefaultLayout
      title={APP_NAMES[appId]}
      href={app.href}
      pages={pages}
      cta={cta}
    >
      {children}
    </DefaultLayout>
  );
};
