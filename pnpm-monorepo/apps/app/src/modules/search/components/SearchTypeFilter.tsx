import { FilterChip } from "@/modules/common/components/FilterChip";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import type { SearchContentType } from "@sam-monorepo/domain";
import clsx from "clsx";
import type { Ref } from "react";
import { SEARCH_CONTENT_TYPE_DISPLAYS } from "../utils/searchContentTypes";

interface Props {
  readonly ref?: Ref<HTMLDivElement>;
  readonly types: readonly SearchContentType[];
  /** Empty: the search is in all types */
  readonly selectedTypes: readonly SearchContentType[];
  readonly onSelect: (types: SearchContentType[]) => void;
  /** Without it, a click on a chip removes the other type */
  readonly isMultiple?: boolean;
  /** With a padding: the scroll area cuts off the outline of a chip */
  readonly className: string;
}

/**
 * One chip for each source. The chips scroll sideways on a small screen. They
 * are one stop of the Tab key, and the arrow keys move between them. The
 * parent moves the focus to the hits, because each list of hits is different.
 */
export const SearchTypeFilter = ({
  ref,
  types,
  selectedTypes,
  onSelect,
  isMultiple = false,
  className,
}: Props) => {
  // One type is the same as all types
  if (types.length < 2) return null;

  return (
    <ToggleGroup
      ref={ref}
      aria-label="Nach Quelle filtern"
      multiple={isMultiple}
      value={selectedTypes}
      onValueChange={onSelect}
      className={clsx("flex gap-1 overflow-x-auto lg:flex-wrap", className)}
      // The focus stays in the search field, thus the user can continue to type
      onMouseDown={(event) => event.preventDefault()}
      // On a chip, the keys must not select or open a hit of the list
      onKeyDown={(event) => {
        if (event.key !== "Tab" && event.key !== "Escape")
          event.stopPropagation();
      }}
    >
      {types.map((type) => {
        const { pluralLabel, icon } = SEARCH_CONTENT_TYPE_DISPLAYS[type];

        return (
          <Toggle
            key={type}
            value={type}
            render={<FilterChip isPressed={selectedTypes.includes(type)} />}
          >
            <span className="opacity-50">{icon}</span>
            {pluralLabel}
          </Toggle>
        );
      })}
    </ToggleGroup>
  );
};
