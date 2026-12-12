import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { SilcTransactions } from "@/modules/silc/components/SilcTransactions";
import { AppId } from "@sam-monorepo/domain";
import { forbidden, notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/spynet/citizen/[id]/silc">) => {
    const entity = await getCitizenById((await props.params).id);
    if (!entity) return {};

    return {
      title: `SILC - ${entity.handle || entity.id}`,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/spynet/citizen/[id]/silc">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/citizen/[id]/silc",
  );
  if (!authentication.session.entity) forbidden();

  const entity = await getCitizenById((await params).id);
  if (!entity) notFound();

  if (entity.id === authentication.session.entity.id) {
    await authentication.authorizePage(
      "silcTransactionOfCurrentCitizen",
      "read",
    );
  } else {
    await authentication.authorizePage("silcTransactionOfOtherCitizen", "read");
  }

  return (
    <SuspenseWithErrorBoundaryTile>
      <SilcTransactions citizenId={entity.id} />
    </SuspenseWithErrorBoundaryTile>
  );
}
