import { SearchStatus } from "@/modules/search/utils/getSearchState";
import { SpynetSearchHitContent } from "@/modules/spynet/components/SpynetSearchHitContent";
import { useSpynetSearch } from "@/modules/spynet/hooks/useSpynetSearch";
import { SEARCH_QUERY_MINIMUM_LENGTH, SearchPlace } from "@sam-monorepo/domain";
import { Command } from "cmdk";
import { SearchHitGroups } from "./SearchHitGroups";
import { useMenuSearchRecording } from "./useMenuSearchRecording";

const HEADING = "Spynet durchsuchen";

interface Props {
  readonly query: string;
  readonly onSelect: () => void;
}

export const SpynetSearchPage = ({ query, onSelect }: Props) => {
  const search = useSpynetSearch(query);
  const recordOpenedHit = useMenuSearchRecording({
    place: SearchPlace.Spynet,
    search,
  });

  if (search.status === SearchStatus.Idle)
    return (
      <Command.Group heading={HEADING}>
        <Command.Item disabled>
          Mindestens {SEARCH_QUERY_MINIMUM_LENGTH} Zeichen eingeben
        </Command.Item>
      </Command.Group>
    );

  return (
    <SearchHitGroups
      search={search}
      heading={HEADING}
      renderHit={(hit) => <SpynetSearchHitContent hit={hit} />}
      onSelect={(hit) => {
        recordOpenedHit(hit);
        onSelect();
      }}
      showsEmptyMessage
    />
  );
};
