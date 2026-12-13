"use client";

import { cursorPaginationParsers } from "@/modules/common/CursorPagination/cursorPaginationParsers";
import type { ListFilterField } from "@/modules/common/utils/listFilters";
import { useTopLoader } from "nextjs-toploader";
import { useQueryStates } from "nuqs";
import { useEffect } from "react";
import { useFilterTransition } from "../FilterTransition";

/**
 * The URL options of a sidebar filter and the reset of the pagination. Each
 * change renders the list on the server again, and the top loader shows it.
 * A sort that the list applies in the browser only changes the URL.
 */
export const useListFilterUpdate = (filter: ListFilterField) => {
  const [isLoading, startTransition] = useFilterTransition();

  const [, setPagination] = useQueryStates(cursorPaginationParsers, {
    shallow: false,
    startTransition,
  });

  const loader = useTopLoader();

  useEffect(() => {
    if (isLoading) loader.start();
  }, [loader, isLoading]);

  const sortsInBrowser = "sortsInBrowser" in filter && filter.sortsInBrowser;

  return {
    options: sortsInBrowser
      ? { shallow: true }
      : { shallow: false, startTransition },
    /** In the same tick as the value: nuqs gives both changes one URL update */
    resetPagination: () => {
      if (filter.resetsPagination)
        void setPagination({ cursor: null, direction: null });
    },
  };
};
