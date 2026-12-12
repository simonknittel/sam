import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { InheritanceMatrix } from "@/modules/roles/components/InheritanceMatrix";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Vererbungsmatrix",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Iam,
    "/app/iam/inheritance-matrix",
  );
  await authentication.authorizePage("role", "manage");

  return (
    <SuspenseWithErrorBoundaryTile>
      <InheritanceMatrix />
    </SuspenseWithErrorBoundaryTile>
  );
}
