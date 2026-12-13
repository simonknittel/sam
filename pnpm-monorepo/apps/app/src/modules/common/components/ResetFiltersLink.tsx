"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Link } from "./Link";

interface Props {
  /** The URL parameters of the filters (see `ActiveListFilters`) */
  readonly names: readonly string[];
}

/** Keeps the other parameters of the URL, for example the sort */
export const ResetFiltersLink = ({ names }: Props) => {
  const pathname = usePathname();
  const searchParams = new URLSearchParams(useSearchParams());
  for (const name of names) searchParams.delete(name);

  return (
    <Link
      href={{ pathname, search: searchParams.toString() }}
      scroll={false}
      className="text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
    >
      Filter zurücksetzen
    </Link>
  );
};
