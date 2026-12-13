import { TableTile } from "@/modules/common/components/TableTile";
import { FLEET_COLUMNS, FleetRow } from "@/modules/fleet/components/FleetRow";
import type { EventDetails } from "@sam-monorepo/application";
import { getEventFleet } from "../utils/getEventFleet";

interface Props {
  readonly className?: string;
  readonly event: Pick<EventDetails, "id">;
}

export const FleetTab = async ({ className, event }: Props) => {
  const eventFleet = await getEventFleet(event);

  return (
    <TableTile
      className={className}
      heading="Flotte"
      columns={FLEET_COLUMNS}
      isEmpty={eventFleet.length === 0}
      emptyMessage="Keine Teilnehmer oder Teilnehmer ohne flight ready Schiffe."
    >
      {eventFleet.map((row) => (
        <FleetRow key={row.variant.id} row={row} />
      ))}
    </TableTile>
  );
};
