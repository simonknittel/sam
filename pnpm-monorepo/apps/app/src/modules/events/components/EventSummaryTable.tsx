import { TRow } from "@/modules/common/components/Table";
import { TableTile } from "@/modules/common/components/TableTile";
import type { ReactNode } from "react";

export interface EventSummaryTableRow {
  readonly key: string;
  readonly label: ReactNode;
  readonly count: number;
}

interface Props {
  readonly className?: string;
  readonly heading: string;
  /** Names the tile by its heading. Unique on the page. */
  readonly headingId: string;
  readonly subheading: string;
  /** The heading of the first column, for example "Rolle" */
  readonly nameHeading: string;
  readonly rows: readonly EventSummaryTableRow[];
  readonly emptyMessage: string;
}

export const EventSummaryTable = ({
  className,
  heading,
  headingId,
  subheading,
  nameHeading,
  rows,
  emptyMessage,
}: Props) => {
  return (
    <TableTile
      className={className}
      heading={heading}
      headingId={headingId}
      subheading={subheading}
      columns={[
        { key: "name", label: nameHeading, track: "256px", minWidth: 256 },
        { key: "count", label: "Anzahl", track: "64px", minWidth: 64 },
      ]}
      isEmpty={rows.length === 0}
      emptyMessage={emptyMessage}
    >
      {rows.map((row) => (
        <TRow key={row.key}>
          <td className="overflow-hidden p-px">{row.label}</td>
          <td>{row.count}</td>
        </TRow>
      ))}
    </TableTile>
  );
};
