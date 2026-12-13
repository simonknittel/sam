import { requireAuthenticationPage } from "@/modules/auth/server";
import { TableTile } from "@/modules/common/components/TableTile";
import type { Citizen } from "@sam-monorepo/database/client";
import { type SearchParams } from "nuqs/server";
import { getEntriesOfCitizen } from "../queries/getEntriesOfCitizen";
import { citizenPenaltyEntryFilters } from "../utils/penaltyEntryListFilters";
import { CreatePenaltyEntryButton } from "./CreatePenaltyEntry/CreatePenaltyEntryButton";
import { getPenaltyEntryColumns, PenaltyEntryRow } from "./PenaltyEntryRow";

interface Props {
  readonly className?: string;
  readonly citizenId: Citizen["id"];
  readonly searchParams: Promise<SearchParams>;
}

export const EntriesOfCitizenTable = async ({
  className,
  citizenId,
  searchParams,
}: Props) => {
  const authentication = await requireAuthenticationPage();
  const filters = await citizenPenaltyEntryFilters.load(searchParams);
  const [showCreate, showDelete] = await Promise.all([
    authentication.authorize("penaltyEntry", "create"),
    authentication.authorize("penaltyEntry", "delete"),
  ]);

  const entries = await getEntriesOfCitizen(citizenId, filters.status);

  return (
    <TableTile
      className={className}
      heading="Strafpunkte"
      cta={showCreate ? <CreatePenaltyEntryButton /> : null}
      columns={getPenaltyEntryColumns(false)}
      isEmpty={entries.length === 0}
      emptyMessage="Keine Strafpunkte vorhanden."
      activeFilters={citizenPenaltyEntryFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine Strafpunkte für diese Filter."
    >
      {entries.map((entry) => (
        <PenaltyEntryRow
          key={entry.id}
          entry={entry}
          showCitizenColumn={false}
          showDelete={showDelete}
        />
      ))}
    </TableTile>
  );
};
