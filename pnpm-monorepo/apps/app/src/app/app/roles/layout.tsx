import { AppLayout } from "@/modules/apps/components/AppLayout";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    template: "%s - Rollen",
    default: "Rollen",
  },
};

/** The page of a role is in the IAM app */
export default function Layout({ children }: LayoutProps<"/app/roles">) {
  return (
    <AppLayout appId={AppId.Iam}>
      <MaxWidthContent>{children}</MaxWidthContent>
    </AppLayout>
  );
}
