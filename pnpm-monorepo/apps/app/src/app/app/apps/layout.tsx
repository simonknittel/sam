import { requireAuthenticationPage } from "@/modules/auth/server";
import { DefaultLayout } from "@/modules/common/components/layouts/DefaultLayout";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { canUseMyExternalAppAdministration } from "@/modules/external-apps/queries/getEditableExternalApps";
import { EXTERNAL_APP_ADMINISTRATION_HREF } from "@/modules/external-apps/utils/externalAppHref";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    template: "%s - Apps",
    default: "Apps",
  },
};

export default async function Layout({ children }: LayoutProps<"/app/apps">) {
  await requireAuthenticationPage("/app/apps");

  return (
    <DefaultLayout
      title="Apps"
      href="/app/apps"
      pages={
        (await canUseMyExternalAppAdministration())
          ? [
              { title: "Übersicht", url: "/app/apps" },
              { title: "Externe Apps", url: EXTERNAL_APP_ADMINISTRATION_HREF },
            ]
          : null
      }
    >
      <MaxWidthContent>{children}</MaxWidthContent>
    </DefaultLayout>
  );
}
