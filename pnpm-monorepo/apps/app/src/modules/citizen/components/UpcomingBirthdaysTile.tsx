import { Link } from "@/modules/common/components/Link";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { type SearchParams } from "nuqs/server";
import { getUpcomingBirthdays } from "../queries/getUpcomingBirthdays";
import { birthdayListFilters } from "../utils/birthdayListFilters";
import { UpcomingBirthdayRow } from "./UpcomingBirthdayRow";

const COLUMNS: TableColumn[] = [
  { key: "date", label: "Datum", track: "200px", minWidth: 200 },
  { key: "citizen", label: "Citizen", track: "1fr", minWidth: 200 },
  { key: "daysUntil", label: "Verbleibend", track: "160px", minWidth: 160 },
];

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const UpcomingBirthdaysTile = async ({
  className,
  searchParams,
}: Props) => {
  const filters = await birthdayListFilters.load(searchParams);
  const birthdays = await getUpcomingBirthdays(filters.q);

  return (
    <TableTile
      className={className}
      columns={COLUMNS}
      isEmpty={birthdays.length === 0}
      emptyMessage="Kein Citizen hat bisher einen Geburtstag angegeben."
      activeFilters={birthdayListFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Kein Citizen mit diesem Handle hat einen Geburtstag angegeben."
      footer={
        <p className="text-xs text-neutral-500">
          Du kannst deinen Geburtstag unter{" "}
          <Link
            href="/app/account/profile"
            className="font-mono text-interaction-500 uppercase hover:underline focus-visible:underline"
          >
            Account &gt; Profil
          </Link>{" "}
          eintragen.
        </p>
      }
    >
      {birthdays.map((birthday) => (
        <UpcomingBirthdayRow key={birthday.citizen.id} birthday={birthday} />
      ))}
    </TableTile>
  );
};
