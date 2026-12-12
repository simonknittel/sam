import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { HumanResourcesRolesSetting } from "@/modules/iam/components/HumanResourcesRolesSetting";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Einstellungen",
};

export default async function Page() {
  const authentication = await authorizeAppPage(AppId.Iam, "/app/iam/settings");
  await authentication.authorizePage("role", "manage");

  return (
    <SuspenseWithErrorBoundaryTile>
      <HumanResourcesRolesSetting />
    </SuspenseWithErrorBoundaryTile>
  );
}
