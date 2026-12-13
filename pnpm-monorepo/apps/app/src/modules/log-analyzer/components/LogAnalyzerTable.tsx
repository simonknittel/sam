import { LoadMoreFooter } from "@/modules/common/components/LoadMoreFooter";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { useState } from "react";
import { collapseRepeatedEntries } from "../utils/collapseRepeatedEntries";
import { compareEntriesNewestFirst } from "../utils/compareEntries";
import { Entry } from "./Entry";
import { EntryClock } from "./EntryClock";
import { useLogAnalyzerContext } from "./LogAnalyzerContext";

const COLUMNS: TableColumn[] = [
  { key: "date", label: "Datum", track: "120px", minWidth: 120 },
  { key: "reporter", label: "Reporter", track: "140px", minWidth: 140 },
  { key: "type", label: "Typ", track: "200px", minWidth: 200 },
  { key: "message", label: "Nachricht", track: "1fr", minWidth: 378 },
  {
    key: "upload",
    label: "Upload",
    track: "72px",
    minWidth: 72,
    headerClassName: "text-center",
  },
  { key: "environment", label: "Environment", track: "140px", minWidth: 140 },
];

const ROWS_PER_PAGE = 200;

interface Props {
  readonly className?: string;
}

export const LogAnalyzerTable = ({ className }: Props) => {
  const { tableEntryFilterFn, entries } = useLogAnalyzerContext();
  const [visibleRowCount, setVisibleRowCount] = useState(ROWS_PER_PAGE);

  /**
   * The repeats collapse before the filters of the types: a hidden type, for
   * example the end of a session, still ends a repeat
   */
  const sortedFilteredEntries = collapseRepeatedEntries(
    entries.toSorted(compareEntriesNewestFirst),
  ).filter(tableEntryFilterFn);

  const visibleEntries = sortedFilteredEntries.slice(0, visibleRowCount);
  const hiddenRowCount = sortedFilteredEntries.length - visibleEntries.length;

  return (
    <EntryClock>
      <TableTile
        className={className}
        columns={COLUMNS}
        isEmpty={visibleEntries.length <= 0}
        emptyMessage="Keine Einträge für diesen Zeitraum und diese Filter."
        bodyClassName="text-sm"
        footer={
          hiddenRowCount > 0 && (
            <LoadMoreFooter
              onLoadMore={() =>
                setVisibleRowCount((rowCount) => rowCount + ROWS_PER_PAGE)
              }
            >
              {Math.min(hiddenRowCount, ROWS_PER_PAGE)} weitere anzeigen
            </LoadMoreFooter>
          )
        }
      >
        {visibleEntries.map((entry) => (
          <Entry key={entry.key} entry={entry} />
        ))}
      </TableTile>
    </EntryClock>
  );
};
