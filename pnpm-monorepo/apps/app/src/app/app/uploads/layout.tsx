import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Uploads);

export default function Layout({ children }: LayoutProps<"/app/uploads">) {
  return (
    <AppLayout appId={AppId.Uploads}>
      <MaxWidthContent>{children}</MaxWidthContent>
    </AppLayout>
  );
}
