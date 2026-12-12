import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Statistics);

/**
 * Without a width limit: the frame of the dashboard uses the full content
 * area, like the frame of an external app
 */
export default function Layout({ children }: LayoutProps<"/app/statistics">) {
  return <AppLayout appId={AppId.Statistics}>{children}</AppLayout>;
}
