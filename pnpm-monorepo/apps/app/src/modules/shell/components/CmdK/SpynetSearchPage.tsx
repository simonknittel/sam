import { useSearchRecording } from "@/modules/search/hooks/useSearchRecording";
import { SearchStatus } from "@/modules/search/utils/getSearchState";
import { SpynetSearchHitContent } from "@/modules/spynet/components/SpynetSearchHitContent";
import { useSpynetSearch } from "@/modules/spynet/hooks/useSpynetSearch";
import { SEARCH_QUERY_MINIMUM_LENGTH, SearchPlace } from "@sam-monorepo/domain";
import { Command } from "cmdk";
import { useCmdKContext } from "./CmdKContext";
import { SearchHitGroups } from "./SearchHitGroups";

const HEADING = "Spynet durchsuchen";

interface Props {
  readonly query: string;
  readonly onSelect: () => void;
}

export const SpynetSearchPage = ({ query, onSelect }: Props) => {
  const search = useSpynetSearch(query);
  const { endedQueryRef } = useCmdKContext();
  const { recordOpenedHit } = useSearchRecording(
    SearchPlace.Spynet,
    search,
    endedQueryRef,
  );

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
