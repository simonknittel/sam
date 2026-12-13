import { requireAuthenticationPage } from "@/modules/auth/server";
import { canChooseCitizens } from "@/modules/citizen/utils/canChooseCitizens";
import { Button2Variant } from "@/modules/common/components/Button2";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { AddManagersButton } from "@/modules/common/components/Managers/AddManagersButton";
import { ManagerList } from "@/modules/common/components/Managers/ManagerList";
import { Tile } from "@/modules/common/components/Tile";
import { TransferOwnership } from "@/modules/common/components/TransferOwnership";
import { CreateOrUpdateSilcTransaction } from "@/modules/silc/components/CreateOrUpdateSilcTransaction";
import {
  toAccessManagerRows,
  type EventDetails,
} from "@sam-monorepo/application";
import { EventSource } from "@sam-monorepo/database/client";
import clsx from "clsx";
import { forbidden } from "next/navigation";
import type { SearchParams } from "nuqs/server";
import { addEventManagers } from "../actions/addEventManagers";
import { removeEventManager } from "../actions/removeEventManager";
import { transferEventOwnership } from "../actions/transferEventOwnership";
import { getEventApplications } from "../queries/getEventApplications";
import { getEventInvitations } from "../queries/getEventInvitations";
import { getEventAccess } from "../utils/getEventAccess";
import { getParticipants } from "../utils/getParticipants";
import { isEventManager } from "../utils/isEventManager";
import { isEventUpdatable } from "../utils/isEventUpdatable";
import { EventApplicationsTableTile } from "./EventApplicationsTableTile";
import { EventInvitationsTableFilters } from "./EventInvitationsTableFilters";
import { EventInvitationsTableTile } from "./EventInvitationsTableTile";
import { ParticipantsTableFilters } from "./ParticipantsTableFilters";
import { ParticipantsTableTile } from "./ParticipantsTableTile";

interface Props {
  readonly className?: string;
  readonly event: EventDetails;
  readonly searchParams: Promise<SearchParams>;
}

export const ParticipantsTab = async ({
  className,
  event,
  searchParams,
}: Props) => {
  const authentication = await requireAuthenticationPage();
  if (!authentication.session.entity) forbidden();
  const canManageEvent = await isEventManager(event);
  const showCreateSilcTransactionButton = await authentication.authorize(
    "silcTransactionOfOtherCitizen",
    "create",
  );

  const isAppEvent = event.source === EventSource.APP;
  /**
   * Participation is managed in Discord for Discord events, and the same
   * time gate as every other manager-driven mutation applies.
   */
  const canManageParticipants =
    isAppEvent && canManageEvent && isEventUpdatable(event);

  const access = await getEventAccess(event);
  const isUpdatable = isEventUpdatable(event);
  const canTransferOwner =
    access.canTransferOwner && isUpdatable && (await canChooseCitizens());

  const [resolvedParticipants, invitations, applications] = await Promise.all([
    getParticipants(event),
    getEventInvitations(event),
    getEventApplications(event),
  ]);

  return (
    <div className={clsx("flex flex-col gap-2", className)}>
      {/*
        The organizer is the owner of the event, the managers can be many. The
        columns are those of the sidebar and the table below (see
        `SidebarLayout`).
      */}
      <div className="grid gap-x-4 gap-y-2 md:grid-cols-[16rem_minmax(0,1fr)]">
        <Tile
          heading="Organisator"
          cta={
            canTransferOwner ? (
              <TransferOwnership
                action={transferEventOwnership}
                itemId={event.id}
                currentOwnerId={event.ownerId}
                buttonLabel="Organisator übertragen"
                buttonVariant={Button2Variant.Secondary}
                /* The heading and a label are wider than the column */
                showsButtonLabel={false}
                heading="Organisator übertragen"
                description="Der ausgewählte Citizen wird Organisator dieses Events. Die anderen Manager bleiben unverändert. Wenn du selbst kein Manager bist und die Berechtigung „Events verwalten“ fehlt, kannst du das Event danach nicht mehr verwalten."
              />
            ) : null
          }
        >
          {event.owner ? <CitizenLink citizen={event.owner} /> : "-"}
        </Tile>

        <Tile
          heading="Manager"
          cta={
            access.canChangeAccess && isUpdatable ? (
              <AddManagersButton action={addEventManagers} itemId={event.id} />
            ) : null
          }
        >
          <ManagerList
            itemId={event.id}
            {...toAccessManagerRows(event.accessGrants, event.ownerId)}
            removeAction={
              access.canChangeAccess && isUpdatable
                ? removeEventManager
                : undefined
            }
          />
        </Tile>
      </div>

      {showCreateSilcTransactionButton && (
        <Tile heading="SILC-Belohnung">
          <CreateOrUpdateSilcTransaction
            initialReceiverIds={resolvedParticipants.map(
              (participant) => participant.citizen.id,
            )}
            initialDescription={`Event: ${event.name}`}
          />
        </Tile>
      )}

      <SidebarLayout sidebar={<ParticipantsTableFilters />}>
        <ParticipantsTableTile
          event={event}
          participants={resolvedParticipants}
          isAppEvent={isAppEvent}
          canManageParticipants={canManageParticipants}
          searchParams={searchParams}
        />
      </SidebarLayout>

      {applications.length > 0 && (
        <EventApplicationsTableTile
          event={event}
          applications={applications}
          canManageParticipants={canManageParticipants}
        />
      )}

      {invitations.length > 0 && (
        <SidebarLayout
          sidebar={<EventInvitationsTableFilters />}
          mobileToggleLabel="Einladungen filtern"
        >
          <EventInvitationsTableTile
            event={event}
            invitations={invitations}
            canManageParticipants={canManageParticipants}
            searchParams={searchParams}
          />
        </SidebarLayout>
      )}
    </div>
  );
};
