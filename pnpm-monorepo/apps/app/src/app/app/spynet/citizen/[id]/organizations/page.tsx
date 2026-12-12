import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { OrganizationMembershipHistory } from "@/modules/citizen/components/OrganizationMembershipHistory";
import { OrganizationMembershipsTile } from "@/modules/citizen/components/OrganizationMembershipsTile";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/spynet/citizen/[id]/organizations">) => {
    const entity = await getCitizenById((await props.params).id);
    if (!entity) return {};

    return {
      title: `Organisationen - ${entity.handle || entity.id}`,
    };
  },
);

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/spynet/citizen/[id]/organizations">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/citizen/[id]/organizations",
  );
  await authentication.authorizePage("organizationMembership", "read");

  const entity = await getCitizenById((await params).id);
  if (!entity) notFound();

  return (
    <div className="flex flex-col gap-4">
      <SuspenseWithErrorBoundaryTile>
        <OrganizationMembershipsTile id={entity.id} />
      </SuspenseWithErrorBoundaryTile>

      <SuspenseWithErrorBoundaryTile>
        <OrganizationMembershipHistory
          id={entity.id}
          searchParams={searchParams}
        />
      </SuspenseWithErrorBoundaryTile>
    </div>
  );
}
