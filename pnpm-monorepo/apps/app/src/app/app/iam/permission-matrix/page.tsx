import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { PermissionMatrix } from "@/modules/roles/components/PermissionMatrix";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Berechtigungsmatrix",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Iam,
    "/app/iam/permission-matrix",
  );
  await authentication.authorizePage("role", "manage");

  return (
    <SuspenseWithErrorBoundaryTile>
      <PermissionMatrix />
    </SuspenseWithErrorBoundaryTile>
  );
}
