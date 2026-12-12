import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { CreateTaskButton } from "@/modules/tasks/components/CreateTask/CreateTaskButton";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Tasks);

export default function Layout({ children }: LayoutProps<"/app/tasks">) {
  return (
    <AppLayout appId={AppId.Tasks} cta={<CreateTaskButton />}>
      <MaxWidthContent>{children}</MaxWidthContent>
    </AppLayout>
  );
}
