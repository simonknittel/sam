import { SearchHitContent } from "@/modules/search/components/SearchHitContent";
import { useContentSearch } from "@/modules/search/hooks/useContentSearch";
import { SearchPlace } from "@sam-monorepo/domain";
import type { RefObject } from "react";
import { SearchHitGroups } from "./SearchHitGroups";
import { useMenuSearchRecording } from "./useMenuSearchRecording";

interface Props {
  readonly query: string;
  readonly hasMenuItems: boolean;
  readonly isMenuItemOpenedRef: RefObject<boolean>;
  readonly onSelect: () => void;
}

/** The hits from the content of all apps, below the entries of the menu */
export const ContentSearchHits = ({
  query,
  hasMenuItems,
  isMenuItemOpenedRef,
  onSelect,
}: Props) => {
  const search = useContentSearch(query);
  const recordOpenedHit = useMenuSearchRecording({
    place: SearchPlace.CommandMenu,
    search,
    isMenuItemOpenedRef,
  });

  return (
    <SearchHitGroups
      search={search}
      heading="Inhalte"
      renderHit={(hit) => <SearchHitContent hit={hit} />}
      onSelect={(hit) => {
        recordOpenedHit(hit);
        onSelect();
      }}
      showsEmptyMessage={!hasMenuItems}
    />
  );
};
