import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { CreateEventButton } from "@/modules/events/components/CreateEvent/CreateEventButton";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Events);

export default function Layout({ children }: LayoutProps<"/app/events">) {
  return (
    <AppLayout appId={AppId.Events} cta={<CreateEventButton />}>
      <MaxWidthContent>{children}</MaxWidthContent>
    </AppLayout>
  );
}
