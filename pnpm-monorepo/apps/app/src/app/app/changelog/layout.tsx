import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Changelog);

export default function Layout({ children }: LayoutProps<"/app/changelog">) {
  return (
    <AppLayout appId={AppId.Changelog}>
      <MaxWidthContent maxWidth="prose">{children}</MaxWidthContent>
    </AppLayout>
  );
}
