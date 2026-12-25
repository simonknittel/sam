"use client";

import { FilterChip } from "@/modules/common/components/FilterChip";
import type { VariantCatalogTag } from "@/modules/fleet/queries/getVariantCatalog";

interface Props {
  readonly tag: VariantCatalogTag;
  readonly isPressed: boolean;
  readonly onClick: (tag: VariantCatalogTag) => void;
}

export const VariantTagChip = ({ tag, isPressed, onClick }: Props) => {
  return (
    <FilterChip
      isPressed={isPressed}
      // The flex layout drops the space between the key and the value
      aria-label={`${tag.key}: ${tag.value}`}
      onClick={() => onClick(tag)}
    >
      <span className="opacity-60">{tag.key}:</span>
      {tag.value}
    </FilterChip>
  );
};
