import type { ReactNode } from "react";
import { CursorPaginationControls } from "../CursorPagination/CursorPaginationControls";
import type { ActiveListFilters } from "../utils/listFilters";
import { EmptyState } from "./EmptyState";
import { Table, TBody, THead } from "./Table";
import { Tile } from "./Tile";

export interface TableColumn {
  readonly key: string;
  readonly label: ReactNode;
  /** For example `"150px"` or `"minmax(280px,1fr)"` */
  readonly track: string;
  /** Pixels */
  readonly minWidth: number;
  readonly headerClassName?: string;
}

export interface TablePagination {
  readonly nextCursor: string | null;
  readonly prevCursor: string | null;
}

/** Matches the `gap-2` the table's head and rows lay their cells out with. */
const COLUMN_GAP = 8;

interface Props {
  readonly className?: string;
  readonly heading?: ReactNode;
  /** See `Tile` */
  readonly headingId?: string;
  readonly subheading?: ReactNode;
  readonly cta?: ReactNode;
  /** A note above the table */
  readonly description?: ReactNode;
  readonly columns: readonly TableColumn[];
  /** See `Table` */
  readonly tableClassName?: string;
  readonly isEmpty: boolean;
  /** The text for a list without entries */
  readonly emptyMessage: ReactNode;
  /** See `EmptyState` */
  readonly activeFilters?: ActiveListFilters | null;
  /** See `EmptyState` */
  readonly filteredEmptyMessage?: ReactNode;
  readonly pagination?: TablePagination;
  readonly bodyClassName?: string;
  /** Below the table and the pagination */
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}

export const TableTile = ({
  className,
  heading,
  headingId,
  subheading,
  cta,
  description,
  columns,
  tableClassName,
  isEmpty,
  emptyMessage,
  activeFilters,
  filteredEmptyMessage,
  pagination,
  bodyClassName,
  footer,
  children,
}: Props) => {
  const minWidth =
    columns.reduce((total, column) => total + column.minWidth, 0) +
    COLUMN_GAP * Math.max(columns.length - 1, 0);

  return (
    <Tile
      className={className}
      heading={heading}
      headingId={headingId}
      subheading={subheading}
      cta={cta}
      childrenClassName="flex flex-col gap-4"
    >
      {description && <p className="text-sm text-neutral-400">{description}</p>}

      {isEmpty ? (
        <EmptyState
          activeFilters={activeFilters}
          filteredMessage={filteredEmptyMessage}
        >
          {emptyMessage}
        </EmptyState>
      ) : (
        <Table
          columns={columns.map((column) => column.track).join(" ")}
          minWidth={minWidth}
          tableClassName={tableClassName}
        >
          <THead>
            {columns.map((column) => (
              <th key={column.key} className={column.headerClassName}>
                {column.label}
              </th>
            ))}
          </THead>

          <TBody className={bodyClassName}>{children}</TBody>
        </Table>
      )}

      {pagination && (
        <CursorPaginationControls
          nextCursor={pagination.nextCursor}
          prevCursor={pagination.prevCursor}
        />
      )}

      {footer}
    </Tile>
  );
};
