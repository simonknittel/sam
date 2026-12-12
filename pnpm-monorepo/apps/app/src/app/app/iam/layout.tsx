import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { CreateRoleButton } from "@/modules/roles/components/CreateRole/CreateRoleButton";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.Iam);

export default function Layout({ children }: LayoutProps<"/app/iam">) {
  return (
    <AppLayout appId={AppId.Iam} cta={<CreateRoleButton />}>
      {children}
    </AppLayout>
  );
}
