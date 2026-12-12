import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Notes } from "@/modules/citizen/components/notes/Notes";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/spynet/citizen/[id]/notes">) => {
    const entity = await getCitizenById((await props.params).id);
    if (!entity) return {};

    return {
      title: `Notizen - ${entity.handle || entity.id}`,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/spynet/citizen/[id]/notes">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/citizen/[id]/notes",
  );
  await authentication.authorizePage("citizen", "read");

  const entity = await getCitizenById((await params).id);
  if (!entity) notFound();

  return (
    <SuspenseWithErrorBoundaryTile>
      <Notes entity={entity} />
    </SuspenseWithErrorBoundaryTile>
  );
}
