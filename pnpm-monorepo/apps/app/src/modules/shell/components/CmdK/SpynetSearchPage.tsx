import { useSearchContentTypes } from "@/modules/search/hooks/useSearchContentTypes";
import { useSearchRecording } from "@/modules/search/hooks/useSearchRecording";
import { SpynetSearchHitContent } from "@/modules/spynet/components/SpynetSearchHitContent";
import { useSpynetSearch } from "@/modules/spynet/hooks/useSpynetSearch";
import {
  AppId,
  SearchContentAge,
  SearchPlace,
  type SearchContentType,
} from "@sam-monorepo/domain";
import { useCmdKContext } from "./CmdKContext";
import { SearchHitGroups } from "./SearchHitGroups";

interface Props {
  readonly query: string;
  readonly type: SearchContentType | null;
  readonly onSelect: () => void;
}

export const SpynetSearchPage = ({ query, type, onSelect }: Props) => {
  const search = useSpynetSearch(query, type);
  const types = useSearchContentTypes({
    isOpen: true,
    age: SearchContentAge.Current,
    appId: AppId.Spynet,
  });
  const { endedQueryRef } = useCmdKContext();
  const { recordOpenedHit, discardSearch } = useSearchRecording(
    SearchPlace.Spynet,
    search,
    endedQueryRef,
  );

  return (
    <SearchHitGroups
      // A new filter also adds the same hits again (see CmdKDialog)
      key={search.types.join()}
      search={search}
      heading="Spynet durchsuchen"
      renderHit={(hit) => <SpynetSearchHitContent hit={hit} />}
      onSelect={(hit) => {
        recordOpenedHit(hit);
        onSelect();
      }}
      resultTypes={type ? [type] : types}
      // The search continues on the results page, which records it
      onShowAllResults={() => {
        discardSearch();
        onSelect();
      }}
      showsEmptyMessage
    />
  );
};
