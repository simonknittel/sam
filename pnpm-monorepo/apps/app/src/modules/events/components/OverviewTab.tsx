import { requireAuthenticationPage } from "@/modules/auth/server";
import { compareBy, SortOrder } from "@/modules/common/utils/searchAndSortList";
import { VariantTagBadge } from "@/modules/fleet/components/VariantTagBadge";
import type { VariantTagBadgeItem } from "@/modules/fleet/queries/shipQuery";
import { SingleRoleBadge } from "@/modules/roles/components/SingleRoleBadge";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";
import { getAssignedRoles } from "@/modules/roles/utils/getRoles";
import type { EventDetails } from "@sam-monorepo/application";
import { EventSource } from "@sam-monorepo/database/client";
import clsx from "clsx";
import { getEventFleet } from "../utils/getEventFleet";
import { getParticipants } from "../utils/getParticipants";
import { isEventManager } from "../utils/isEventManager";
import { isEventUpdatable } from "../utils/isEventUpdatable";
import { EventSummaryTable } from "./EventSummaryTable";
import { OverviewTile } from "./OverviewTile";
import { PersonalBriefing } from "./PersonalBriefing";

interface Props {
  readonly className?: string;
  readonly event: EventDetails;
}

const byNameAscending = compareBy(
  (row: { readonly name: string }) => row.name,
  SortOrder.Ascending,
);

export const OverviewTab = async ({ className, event }: Props) => {
  const authentication = await requireAuthenticationPage();
  const showFleetSummary = await authentication.authorize("orgFleet", "read");
  const showCoverUpload =
    event.source === EventSource.APP &&
    isEventUpdatable(event) &&
    (await isEventManager(event));

  return (
    <div
      className={clsx(
        "flex flex-col items-center gap-4 2xl:flex-row 2xl:items-start",
        className,
      )}
    >
      <OverviewTile
        event={event}
        showCoverUpload={showCoverUpload}
        className="w-full max-w-120 flex-none"
      />

      <div className="flex w-full flex-1 flex-col gap-2 3xl:flex-row md:flex-row lg:flex-col xl:flex-row 2xl:flex-col">
        <PersonalBriefing
          event={event}
          className="w-full flex-initial 3xl:w-1/2 md:w-1/2 lg:w-full xl:w-1/2 2xl:w-full"
        />

        {showFleetSummary && event.participationEnabled && (
          <FleetSummary
            event={event}
            className="w-full flex-initial 3xl:w-1/2 md:w-1/2 lg:w-full xl:w-1/2 2xl:w-full"
          />
        )}

        {event.participationEnabled && (
          <ParticipantsSummary
            event={event}
            className="w-full flex-initial 3xl:w-1/2 md:w-1/2 lg:w-full xl:w-1/2 2xl:w-full"
          />
        )}
      </div>
    </div>
  );
};

type FleetSummaryProps = Readonly<{
  className?: string;
  event: Pick<EventDetails, "id">;
}>;

const FleetSummary = async ({ className, event }: FleetSummaryProps) => {
  const eventFleet = await getEventFleet(event);

  const countedTags = new Map<
    string,
    { name: string; tag: VariantTagBadgeItem; count: number }
  >();

  for (const fleetVariant of eventFleet) {
    for (const tag of fleetVariant.variant.tags) {
      if (countedTags.has(tag.id)) {
        countedTags.set(tag.id, {
          name: tag.value,
          tag,
          count: countedTags.get(tag.id)!.count + 1,
        });
      } else {
        countedTags.set(tag.id, {
          name: tag.value,
          tag,
          count: 1,
        });
      }
    }
  }

  return (
    <EventSummaryTable
      className={className}
      heading="Flotte der Teilnehmer"
      subheading="Summe aller Tags. Nur flight ready."
      nameHeading="Tag"
      rows={[...countedTags.values()]
        .toSorted(byNameAscending)
        .map(({ tag, count }) => ({
          key: tag.id,
          label: <VariantTagBadge tag={tag} className="inline-flex" />,
          count,
        }))}
      emptyMessage="Die Teilnehmer haben keine flight ready Schiffe mit Tags."
    />
  );
};

type ParticipantsSummaryProps = Readonly<{
  className?: string;
  event: Pick<EventDetails, "id">;
}>;

const ParticipantsSummary = async ({
  className,
  event,
}: ParticipantsSummaryProps) => {
  const resolvedParticipants = await getParticipants(event);

  const countedRoles = new Map<
    string,
    {
      name: string;
      role: BadgeRole;
      count: number;
    }
  >();

  for (const resolvedParticipant of resolvedParticipants) {
    const roles = await getAssignedRoles(resolvedParticipant.citizen);

    for (const role of roles) {
      if (countedRoles.has(role.id)) {
        countedRoles.set(role.id, {
          name: role.name,
          role,
          count: countedRoles.get(role.id)!.count + 1,
        });
      } else {
        countedRoles.set(role.id, {
          name: role.name,
          role,
          count: 1,
        });
      }
    }
  }

  return (
    <EventSummaryTable
      className={className}
      heading="Rollen/Zertifikate der Teilnehmer"
      subheading="Summe aller Rollen/Zertifikate"
      nameHeading="Rolle"
      rows={[...countedRoles.values()]
        .toSorted(byNameAscending)
        .map(({ role, count }) => ({
          key: role.id,
          label: <SingleRoleBadge roleId={role.id} className="inline-flex" />,
          count,
        }))}
      emptyMessage="Die Teilnehmer haben keine Rollen oder Zertifikate."
    />
  );
};
