import { useSearchRecording } from "@/modules/search/hooks/useSearchRecording";
import type { SearchState } from "@/modules/search/utils/getSearchState";
import type { SearchPlace } from "@sam-monorepo/domain";
import { useEffect, useEffectEvent, type RefObject } from "react";

interface Options {
  readonly place: Exclude<SearchPlace, SearchPlace.Mcp>;
  readonly search: SearchState<{ readonly id: string }>;
  /**
   * True after the user opened an entry of the menu: then the text was not a
   * search for content
   */
  readonly isMenuItemOpenedRef?: RefObject<boolean>;
}

/**
 * The menu can close in many ways, for example with Escape or Ctrl+K. It
 * always removes its list, thus the search ends with its component.
 */
export const useMenuSearchRecording = ({
  place,
  search,
  isMenuItemOpenedRef,
}: Options) => {
  const { recordOpenedHit, recordClosedSearch } = useSearchRecording(
    place,
    search,
  );

  const handleEnd = useEffectEvent(() => {
    if (!isMenuItemOpenedRef?.current) recordClosedSearch();
  });

  useEffect(() => () => handleEnd(), []);

  return recordOpenedHit;
};
