import { requireAuthenticationPage } from "@/modules/auth/server";
import { Tile } from "@/modules/common/components/Tile";
import type { Citizen } from "@sam-monorepo/database/client";
import clsx from "clsx";
import { type SearchParams } from "nuqs/server";
import { getEntriesOfCitizen } from "../queries/getEntriesOfCitizen";
import { citizenPenaltyEntryFilters } from "../utils/penaltyEntryListFilters";
import { CreatePenaltyEntryButton } from "./CreatePenaltyEntry/CreatePenaltyEntryButton";
import { PenaltyEntriesTable } from "./PenaltyEntriesTable";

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
  const { status } = await citizenPenaltyEntryFilters.load(searchParams);
  const [showCreate, showDelete] = await Promise.all([
    authentication.authorize("penaltyEntry", "create"),
    authentication.authorize("penaltyEntry", "delete"),
  ]);

  const entries = await getEntriesOfCitizen(citizenId, status);
  const hasEntries = entries.length > 0;

  return (
    <Tile
      heading="Strafpunkte"
      cta={showCreate ? <CreatePenaltyEntryButton /> : null}
      className={clsx(className)}
    >
      {hasEntries ? (
        <PenaltyEntriesTable
          rows={entries}
          showDelete={showDelete}
          hideCitizenColumn
        />
      ) : (
        <p className="italic">Keine Strafpunkte vorhanden.</p>
      )}
    </Tile>
  );
};
