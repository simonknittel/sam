import { Link } from "@/modules/common/components/Link";
import { Autocomplete } from "@base-ui/react/autocomplete";
import type { SpynetSearchHit } from "@sam-monorepo/application";
import { SpynetSearchHitContent } from "../SpynetSearchHitContent";

interface Props {
  readonly hit: SpynetSearchHit;
  readonly onSelect: (hit: SpynetSearchHit) => void;
}

/**
 * A real link, thus a middle click opens the hit in a new tab. Base UI clicks
 * the highlighted item on Enter, thus the link also navigates with the
 * keyboard.
 */
export const SpynetSearchAutocompleteHit = ({ hit, onSelect }: Props) => {
  return (
    <Autocomplete.Item
      value={hit}
      render={<Link href={hit.path} />}
      onClick={() => onSelect(hit)}
      // The middle click is not a click event
      onAuxClick={(event) => {
        if (event.button === 1) onSelect(hit);
      }}
      className="flex cursor-pointer p-2 text-white hover:bg-neutral-700 active:bg-neutral-600 data-highlighted:bg-neutral-700"
    >
      <SpynetSearchHitContent hit={hit} />
    </Autocomplete.Item>
  );
};
