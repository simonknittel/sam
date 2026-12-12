import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Spynet);

export default function Layout({ children }: LayoutProps<"/app/spynet">) {
  return <AppLayout appId={AppId.Spynet}>{children}</AppLayout>;
}
