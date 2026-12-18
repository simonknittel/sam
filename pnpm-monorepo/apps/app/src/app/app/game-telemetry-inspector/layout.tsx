import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.GameTelemetryInspector);

export default function Layout({
  children,
}: LayoutProps<"/app/game-telemetry-inspector">) {
  return (
    <AppLayout appId={AppId.GameTelemetryInspector}>
      <MaxWidthContent>{children}</MaxWidthContent>
    </AppLayout>
  );
}
