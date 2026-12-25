import { useSearchRecording } from "@/modules/search/hooks/useSearchRecording";
import { SpynetSearchHitContent } from "@/modules/spynet/components/SpynetSearchHitContent";
import { useSpynetSearch } from "@/modules/spynet/hooks/useSpynetSearch";
import { SearchPlace, type SearchContentType } from "@sam-monorepo/domain";
import { useCmdKContext } from "./CmdKContext";
import { SearchHitGroups } from "./SearchHitGroups";

interface Props {
  readonly query: string;
  readonly type: SearchContentType | null;
  readonly onSelect: () => void;
}

export const SpynetSearchPage = ({ query, type, onSelect }: Props) => {
  const search = useSpynetSearch(query, type);
  const { endedQueryRef } = useCmdKContext();
  const { recordOpenedHit } = useSearchRecording(
    SearchPlace.Spynet,
    search,
    endedQueryRef,
  );

  return (
    <SearchHitGroups
      // A new filter also adds the same hits again (see CmdKDialog)
      key={search.type}
      search={search}
      heading="Spynet durchsuchen"
      renderHit={(hit) => <SpynetSearchHitContent hit={hit} />}
      onSelect={(hit) => {
        recordOpenedHit(hit);
        onSelect();
      }}
      showsEmptyMessage
    />
  );
};
