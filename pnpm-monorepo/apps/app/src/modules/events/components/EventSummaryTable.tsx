import clsx from "clsx";
import type { ReactNode } from "react";

export interface EventSummaryTableRow {
  readonly key: string;
  readonly label: ReactNode;
  readonly count: number;
}

interface Props {
  readonly className?: string;
  /** The heading of the first column, for example "Rolle" */
  readonly nameHeading: string;
  readonly rows: readonly EventSummaryTableRow[];
}

const GRID_COLS = "grid-cols-[256px_56px]";

export const EventSummaryTable = ({ className, nameHeading, rows }: Props) => {
  return (
    <table className={clsx("w-full min-w-80", className)}>
      <thead>
        <tr className={clsx("grid items-center gap-4 pb-2", GRID_COLS)}>
          <th className="p-0 text-left text-neutral-500">{nameHeading}</th>
          <th className="p-0 text-left text-neutral-500">Anzahl</th>
        </tr>
      </thead>

      <tbody>
        {rows.map((row) => (
          <tr
            key={row.key}
            className={clsx("grid items-center gap-4", GRID_COLS)}
          >
            <td className="overflow-hidden p-px">{row.label}</td>
            <td className="overflow-hidden">{row.count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
