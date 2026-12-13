import clsx from "clsx";
import type { ReactNode } from "react";
import type { ActiveListFilters } from "../utils/listFilters";
import { ResetFiltersLink } from "./ResetFiltersLink";

interface Props {
  readonly className?: string;
  /** The text for a list without entries */
  readonly children: ReactNode;
  /**
   * With an active filter, the text says that no entry matches the filters
   * and offers their reset
   */
  readonly activeFilters?: ActiveListFilters | null;
  /** For example "Keine Schiffe für diese Filter." */
  readonly filteredMessage?: ReactNode;
}

/** The text of an empty list inside its tile */
export const EmptyState = ({
  className,
  children,
  activeFilters,
  filteredMessage = "Keine Einträge für diese Filter.",
}: Props) => (
  <p className={clsx("text-neutral-400", className)}>
    {activeFilters ? (
      <>
        {filteredMessage} <ResetFiltersLink names={activeFilters.names} />
      </>
    ) : (
      children
    )}
  </p>
);
