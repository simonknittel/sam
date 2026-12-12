import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Roles } from "@/modules/citizen/components/roles/Roles";
import { RolesHistory } from "@/modules/citizen/components/roles/RolesHistory";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async ({ params }: PageProps<"/app/spynet/citizen/[id]/roles">) => {
    const entity = await getCitizenById((await params).id);
    if (!entity) return {};

    return {
      title: `Rollen - ${entity.handle || entity.id}`,
    };
  },
);

export default async function Page({
  params,
  searchParams,
}: PageProps<"/app/spynet/citizen/[id]/roles">) {
  await authorizeAppPage(AppId.Spynet, "/app/spynet/citizen/[id]/roles");

  const entity = await getCitizenById((await params).id);
  if (!entity) notFound();

  return (
    <div className="flex flex-col gap-4">
      <SuspenseWithErrorBoundaryTile>
        <Roles entity={entity} />
      </SuspenseWithErrorBoundaryTile>

      <SuspenseWithErrorBoundaryTile>
        <RolesHistory entity={entity} searchParams={searchParams} />
      </SuspenseWithErrorBoundaryTile>
    </div>
  );
}
