import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { EntriesOfCitizenTable } from "@/modules/penalty-points/components/EntriesOfCitizenTable";
import { PenaltyPointsFilters } from "@/modules/penalty-points/components/PenaltyPointsFilters";
import { AppId } from "@sam-monorepo/domain";
import { forbidden, notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/spynet/citizen/[id]/penalty-points">) => {
    const entity = await getCitizenById((await props.params).id);
    if (!entity) return {};

    return {
      title: `Strafpunkte - ${entity.handle || entity.id}`,
    };
  },
);

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/spynet/citizen/[id]/penalty-points">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/citizen/[id]/penalty-points",
  );
  if (!authentication.session.entity) forbidden();

  const entity = await getCitizenById((await params).id);
  if (!entity) notFound();

  if (entity.id === authentication.session.entity.id) {
    await authentication.authorizePage("ownPenaltyEntry", "read");
  } else {
    await authentication.authorizePage("penaltyEntry", "read");
  }

  return (
    <div className="flex flex-col gap-4">
      <PenaltyPointsFilters />

      <SuspenseWithErrorBoundaryTile>
        <EntriesOfCitizenTable
          citizenId={entity.id}
          searchParams={searchParams}
        />
      </SuspenseWithErrorBoundaryTile>
    </div>
  );
}
