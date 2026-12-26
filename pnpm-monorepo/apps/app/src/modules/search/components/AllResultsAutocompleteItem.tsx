import { Link } from "@/modules/common/components/Link";
import { Autocomplete } from "@base-ui/react/autocomplete";
import type { SearchContentType } from "@sam-monorepo/domain";
import clsx from "clsx";
import { getSearchResultsHref } from "../utils/searchResultFilters";
import { AllResultsLabel } from "./AllResultsLabel";

/** For the `items` of the autocomplete: Base UI must know each item */
export const ALL_RESULTS_ITEM = { id: "all-results" } as const;

interface Props {
  readonly className: string;
  readonly query: string;
  readonly types: readonly SearchContentType[];
  readonly onSelect: () => void;
}

/**
 * The last item of the list. It stays visible at the bottom while the user
 * scrolls through the hits, thus it needs an opaque background, and the popup
 * needs a scroll padding (`scroll-pb-12`).
 */
export const AllResultsAutocompleteItem = ({
  className,
  query,
  types,
  onSelect,
}: Props) => (
  <Autocomplete.Item
    value={ALL_RESULTS_ITEM}
    render={<Link href={getSearchResultsHref(query, types)} />}
    onClick={onSelect}
    className={clsx("sticky bottom-0 flex items-center gap-2", className)}
  >
    <AllResultsLabel />
  </Autocomplete.Item>
);
