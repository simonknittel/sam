import { requireAuthenticationPage } from "@/modules/auth/server";
import { ExternalAppsTable } from "@/modules/external-apps/components/ExternalAppsTable";
import {
  canUseMyExternalAppAdministration,
  getEditableExternalApps,
} from "@/modules/external-apps/queries/getEditableExternalApps";
import type { Metadata } from "next";
import { forbidden } from "next/navigation";

export const metadata: Metadata = {
  title: "Externe Apps",
};

export default async function Page() {
  const authentication = await requireAuthenticationPage("/app/apps/external");
  if (!(await canUseMyExternalAppAdministration())) forbidden();

  const [apps, canManage] = await Promise.all([
    getEditableExternalApps(),
    authentication.authorize("externalApp", "manage"),
  ]);

  return <ExternalAppsTable apps={apps} canManage={canManage} />;
}
