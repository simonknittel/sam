import { FilterChip } from "@/modules/common/components/FilterChip";
import type { SearchContentType } from "@sam-monorepo/domain";
import clsx from "clsx";
import type { Ref } from "react";
import { SEARCH_CONTENT_TYPE_DISPLAYS } from "../utils/searchContentTypes";

interface Props {
  readonly ref?: Ref<HTMLDivElement>;
  readonly types: readonly SearchContentType[];
  /** Null: the search is in all types */
  readonly selectedType: SearchContentType | null;
  readonly onSelect: (type: SearchContentType | null) => void;
  readonly className?: string;
}

/** One chip for each source. The chips scroll sideways on a small screen. */
export const SearchTypeFilter = ({
  ref,
  types,
  selectedType,
  onSelect,
  className,
}: Props) => {
  // One type is the same as all types
  if (types.length < 2) return null;

  return (
    <div
      ref={ref}
      role="group"
      aria-label="Nach Quelle filtern"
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
        const isSelected = type === selectedType;

        return (
          <FilterChip
            key={type}
            isPressed={isSelected}
            onClick={() => onSelect(isSelected ? null : type)}
          >
            {icon}
            {pluralLabel}
          </FilterChip>
        );
      })}
    </div>
  );
};
