import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.CornerstoneImageBrowser);

export default function Layout({
  children,
}: LayoutProps<"/app/tools/cornerstone-image-browser">) {
  return (
    <AppLayout appId={AppId.CornerstoneImageBrowser}>{children}</AppLayout>
  );
}
