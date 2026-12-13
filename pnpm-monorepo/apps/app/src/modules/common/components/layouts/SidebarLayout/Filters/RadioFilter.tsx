"use client";

import type {
  ChoiceFilterField,
  FilterChoice,
} from "@/modules/common/utils/listFilters";
import clsx from "clsx";
import { useQueryState } from "nuqs";
import { RadioGroup } from "../../../form/RadioGroup";
import { parseChoice, useListFilterUpdate } from "./useListFilterUpdate";

interface Props {
  readonly filter: ChoiceFilterField;
  /** Instead of the choices of the definition */
  readonly choices?: readonly FilterChoice[];
  readonly className?: string;
}

export const RadioFilter = ({ filter, choices, className }: Props) => {
  const { options, resetPagination } = useListFilterUpdate(filter);
  const visibleChoices = choices ?? filter.choices ?? [];

  const [value, setValue] = useQueryState(
    filter.name,
    parseChoice(filter, visibleChoices).withOptions(options),
  );

  const handleChange = (newValue: string) => {
    void setValue(newValue);
    resetPagination();
  };

  return (
    <div className={clsx("corners-secondary bg-secondary p-2", className)}>
      <p className="font-mono text-sm text-white/40 uppercase">
        {filter.label}
      </p>

      <RadioGroup
        label={filter.label}
        name={filter.name}
        items={visibleChoices}
        value={value}
        onChange={handleChange}
        className="mt-1"
      />
    </div>
  );
};
