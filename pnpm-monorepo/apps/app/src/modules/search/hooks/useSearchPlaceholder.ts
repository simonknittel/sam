import { useMediaQuery } from "@base-ui/react/unstable-use-media-query";
import type { SearchContentType } from "@sam-monorepo/domain";
import { useEffect, useState } from "react";
import { SEARCH_CONTENT_TYPE_DISPLAYS } from "../utils/searchContentTypes";

const DEFAULT_PLACEHOLDER = "Suche ...";

const CHANGE_INTERVAL_MILLISECONDS = 2_500;

/**
 * Names one type after the other, thus the user sees what the search finds
 *
 * @param isActive False while the user cannot see the placeholder
 */
export const useSearchPlaceholder = (
  types: readonly SearchContentType[],
  isActive: boolean,
) => {
  const prefersReducedMotion = useMediaQuery(
    "(prefers-reduced-motion: reduce)",
    { defaultMatches: false },
  );
  const isCycling = isActive && !prefersReducedMotion;

  const [changeCount, setChangeCount] = useState(0);
  useEffect(() => {
    if (!isCycling) return;

    const interval = setInterval(
      () => setChangeCount((count) => count + 1),
      CHANGE_INTERVAL_MILLISECONDS,
    );

    return () => clearInterval(interval);
  }, [isCycling]);

  const type = types[changeCount % types.length];
  if (!isCycling || !type) return DEFAULT_PLACEHOLDER;

  return `Suche nach ${SEARCH_CONTENT_TYPE_DISPLAYS[type].dativeLabel} ...`;
};
