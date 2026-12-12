import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Tile } from "@/modules/common/components/Tile";
import { EventTemplateRoleAccessEditor } from "@/modules/event-templates/components/EventTemplateRoleAccessEditor";
import { TransferEventTemplateOwnership } from "@/modules/event-templates/components/TransferEventTemplateOwnership";
import { getEventTemplateById } from "@/modules/event-templates/queries/getEventTemplateById";
import { getVisibleRoles } from "@/modules/roles/utils/getRoles";
import { getEventTemplateRoleShares } from "@sam-monorepo/application";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Freigabe",
};

export default async function Page({
  params,
}: PageProps<"/app/events/templates/[templateId]/sharing">) {
  await authorizeAppPage(
    AppId.Events,
    "/app/events/templates/[templateId]/sharing",
  );
  const { templateId } = await params;

  return (
    <SuspenseWithErrorBoundaryTile>
      <EventTemplateSharing templateId={templateId} />
    </SuspenseWithErrorBoundaryTile>
  );
}

interface Props {
  readonly templateId: string;
}

const EventTemplateSharing = async ({ templateId }: Props) => {
  const [context, visibleRoles] = await Promise.all([
    getEventTemplateById(templateId),
    getVisibleRoles(),
  ]);
  if (!context) notFound();

  /**
   * 404 and not 403: the absence of the tab and its inaccessibility must look
   * the same
   */
  if (!context.permissions.canChangeAccess) notFound();

  const { template } = context;
  const isDeleted = template.deletedAt !== null;

  return (
    <div className="flex flex-col gap-4">
      <Tile heading="Rollen">
        {isDeleted ? (
          <p className="text-neutral-500">
            Diese Vorlage wurde gelöscht. Ihre Freigaben bleiben erhalten,
            wirken aber erst nach der Wiederherstellung wieder.
          </p>
        ) : (
          <>
            <p className="mb-4 text-sm text-neutral-400">
              „Lesen und verwenden“ erlaubt, die Vorlage anzusehen und ein Event
              daraus zu erstellen. „Bearbeiten“ erlaubt zusätzlich, Stammdaten,
              Aufstellung und Briefing zu ändern. Freigaben, Besitz und Löschen
              bleiben beim Besitzer. Nutzer mit der globalen Berechtigung
              „Events verwalten“ können jede Vorlage unabhängig hiervon sehen
              und bearbeiten.
            </p>

            <EventTemplateRoleAccessEditor
              templateId={template.id}
              roleShares={getEventTemplateRoleShares(context.grants)}
              selectableRoles={visibleRoles.map((role) => ({
                id: role.id,
                name: role.name,
              }))}
            />
          </>
        )}
      </Tile>

      {!isDeleted && context.permissions.canTransferOwner && (
        <Tile heading="Besitz">
          <TransferEventTemplateOwnership
            templateId={template.id}
            currentOwnerId={template.ownerId}
          />
        </Tile>
      )}
    </div>
  );
};
