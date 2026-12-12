import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { CreateProfitDistributionCycleButton } from "@/modules/profit-distribution/components/CreateProfitDistributionCycleButton";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.ProfitDistribution);

export default function Layout({ children }: LayoutProps<"/app/sincome">) {
  return (
    <AppLayout
      appId={AppId.ProfitDistribution}
      cta={<CreateProfitDistributionCycleButton />}
    >
      <MaxWidthContent>{children}</MaxWidthContent>
    </AppLayout>
  );
}
