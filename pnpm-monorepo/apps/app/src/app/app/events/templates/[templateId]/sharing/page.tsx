import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Tile } from "@/modules/common/components/Tile";
import { TransferOwnership } from "@/modules/common/components/TransferOwnership";
import { transferEventTemplateOwnership } from "@/modules/event-templates/actions/transferEventTemplateOwnership";
import { EventTemplateRoleAccessEditor } from "@/modules/event-templates/components/EventTemplateRoleAccessEditor";
import { getEventTemplateById } from "@/modules/event-templates/queries/getEventTemplateById";
import { getEventTemplateSharingTiles } from "@/modules/event-templates/utils/getEventTemplateSharingTiles";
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

  const { template } = context;
  const isDeleted = template.deletedAt !== null;
  const { showsRoles, showsTransfer } =
    await getEventTemplateSharingTiles(context);

  /**
   * 404 and not 403: the absence of the tab and its inaccessibility must look
   * the same
   */
  if (!showsRoles && !showsTransfer) notFound();

  return (
    <div className="flex flex-col gap-4">
      {showsRoles && (
        <Tile heading="Rollen">
          {isDeleted ? (
            <p className="text-neutral-500">
              Diese Vorlage wurde gelöscht. Ihre Freigaben bleiben erhalten,
              wirken aber erst nach der Wiederherstellung wieder.
            </p>
          ) : (
            <>
              <p className="mb-4 text-sm text-neutral-400">
                „Lesen und verwenden“ erlaubt, die Vorlage anzusehen und ein
                Event daraus zu erstellen. „Bearbeiten“ erlaubt zusätzlich,
                Stammdaten, Aufstellung und Briefing zu ändern. „Verwalten“
                erlaubt außerdem, die Vorlage zu löschen und mit der
                Berechtigung „Event-Vorlagen teilen“ die Freigaben zu ändern.
                Den Besitz überträgt nur der Besitzer. Nutzer mit der
                Berechtigung „Events verwalten“ können jede Vorlage sehen und
                bearbeiten.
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
      )}

      {showsTransfer && (
        <Tile heading="Besitz">
          <p className="mb-4 text-sm text-neutral-400">
            Die Freigaben bleiben unverändert. Wenn du selbst keine Rolle mit
            Zugriff hast und die Berechtigung „Events verwalten“ fehlt,
            verlierst du mit der Übertragung jeden Zugriff auf diese Vorlage.
          </p>

          <TransferOwnership
            action={transferEventTemplateOwnership}
            itemId={template.id}
            currentOwnerId={template.ownerId}
            buttonLabel="Besitz übertragen"
            heading="Besitz übertragen"
            description="Der ausgewählte Citizen wird Besitzer dieser Vorlage. Er kann sie löschen und den Besitz weitergeben."
          />
        </Tile>
      )}
    </div>
  );
};
