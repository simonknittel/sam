import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { EventTemplateLineupTab } from "@/modules/event-templates/components/EventTemplateLineupTab";
import { getEventTemplateById } from "@/modules/event-templates/queries/getEventTemplateById";
import { getEventTemplateLineup } from "@/modules/event-templates/queries/getEventTemplateLineup";
import { canCopyLineupPositions } from "@/modules/events/queries/canCopyLineupPositions";
import {
  EMPTY_VARIANT_CATALOG,
  getVariantCatalog,
} from "@/modules/fleet/queries/getVariantCatalog";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Aufstellung",
};

export default async function Page({
  params,
}: PageProps<"/app/events/templates/[templateId]/lineup">) {
  await authorizeAppPage(
    AppId.Events,
    "/app/events/templates/[templateId]/lineup",
  );
  const { templateId } = await params;

  return (
    <SuspenseWithErrorBoundaryTile>
      <EventTemplateLineup templateId={templateId} />
    </SuspenseWithErrorBoundaryTile>
  );
}

interface Props {
  readonly templateId: string;
}

const EventTemplateLineup = async ({ templateId }: Props) => {
  const context = await getEventTemplateById(templateId);
  if (!context) notFound();

  const canEdit =
    context.permissions.canEdit && context.template.deletedAt === null;

  const [positions, variantCatalog, canCopyPositions] = await Promise.all([
    getEventTemplateLineup(templateId),
    canEdit ? getVariantCatalog() : EMPTY_VARIANT_CATALOG,
    canEdit ? false : canCopyLineupPositions(),
  ]);

  return (
    <EventTemplateLineupTab
      templateId={templateId}
      positions={positions}
      canEdit={canEdit}
      canCopyPositions={canCopyPositions}
      variantCatalog={variantCatalog}
    />
  );
};
