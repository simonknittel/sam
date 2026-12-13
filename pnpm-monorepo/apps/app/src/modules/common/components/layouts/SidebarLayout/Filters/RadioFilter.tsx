"use client";

import {
  getFilterParser,
  type ChoiceFilterField,
  type FilterChoice,
} from "@/modules/common/utils/listFilters";
import { useQueryState } from "nuqs";
import { RadioGroup } from "../../../form/RadioGroup";
import { FilterFrame } from "./FilterFrame";
import { useListFilterUpdate } from "./useListFilterUpdate";

interface Props {
  readonly filter: ChoiceFilterField;
  /** Instead of the choices of the definition */
  readonly choices?: readonly FilterChoice[];
}

export const RadioFilter = ({ filter, choices }: Props) => {
  const { options, resetPagination } = useListFilterUpdate(filter);
  const visibleChoices = choices ?? filter.choices ?? [];

  const [value, setValue] = useQueryState(
    filter.name,
    getFilterParser(filter, visibleChoices).withOptions(options),
  );

  const handleChange = (newValue: string) => {
    void setValue(newValue);
    resetPagination();
  };

  return (
    <FilterFrame label={filter.label}>
      <RadioGroup
        label={filter.label}
        name={filter.name}
        items={visibleChoices}
        value={value}
        onChange={handleChange}
        className="mt-1"
      />
    </FilterFrame>
  );
};
