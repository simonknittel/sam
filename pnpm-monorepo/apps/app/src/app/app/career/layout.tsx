import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Career);

export default function Layout({ children }: LayoutProps<"/app/career">) {
  return <AppLayout appId={AppId.Career}>{children}</AppLayout>;
}
