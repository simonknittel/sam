import { requireAuthenticationPage } from "@/modules/auth/server";
import { TableTile } from "@/modules/common/components/TableTile";
import { type SearchParams } from "nuqs/server";
import { getPenaltyEntriesPaginated } from "../queries/getPenaltyEntriesPaginated";
import { penaltyEntryListFilters } from "../utils/penaltyEntryListFilters";
import { CreatePenaltyEntryButton } from "./CreatePenaltyEntry/CreatePenaltyEntryButton";
import { getPenaltyEntryColumns, PenaltyEntryRow } from "./PenaltyEntryRow";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const PenaltyEntries = async ({ className, searchParams }: Props) => {
  const authentication = await requireAuthenticationPage();
  const filters = await penaltyEntryListFilters.load(searchParams);
  const { status, cursor, direction } = filters;

  const { entries, nextCursor, prevCursor } = await getPenaltyEntriesPaginated(
    status,
    cursor,
    direction,
  );

  const [showCreate, showDelete] = await Promise.all([
    authentication.authorize("penaltyEntry", "create"),
    authentication.authorize("penaltyEntry", "delete"),
  ]);

  return (
    <TableTile
      className={className}
      heading="Strafpunkte"
      cta={showCreate ? <CreatePenaltyEntryButton /> : null}
      columns={getPenaltyEntryColumns(true)}
      isEmpty={entries.length === 0}
      emptyMessage="Keine Strafpunkte vorhanden."
      activeFilters={penaltyEntryListFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine Strafpunkte für diese Filter."
      pagination={{ nextCursor, prevCursor }}
    >
      {entries.map((entry) => (
        <PenaltyEntryRow
          key={entry.id}
          entry={entry}
          showCitizenColumn
          showDelete={showDelete}
        />
      ))}
    </TableTile>
  );
};
