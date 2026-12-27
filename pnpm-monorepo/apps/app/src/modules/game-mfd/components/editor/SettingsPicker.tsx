"use client";

import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import type { ItemPickerItem } from "@/modules/common/components/ItemPicker/ItemPickerOption";
import { ItemPickerPanel } from "@/modules/common/components/ItemPicker/ItemPickerPanel";
import { ItemPickerPopover } from "@/modules/common/components/ItemPicker/ItemPickerPopover";
import { searchItems } from "@/modules/common/components/ItemPicker/searchItems";
import { useId, useState } from "react";
import { FaChevronDown } from "react-icons/fa";

export interface SettingsPickerItem<Id extends string> extends ItemPickerItem {
  readonly id: Id;
  /** The technical name */
  readonly description: string;
  /**
   * What the search finds besides the name. It finds a term only near the
   * start of a text, thus a long text also needs its parts.
   */
  readonly searchTerms: readonly string[];
}

interface Props<Id extends string> {
  readonly label: string;
  readonly searchPlaceholder: string;
  readonly items: readonly SettingsPickerItem<Id>[];
  readonly value: Id;
  readonly onChange: (id: Id) => void;
}

/** A selection of one item from a long list, with a search */
export const SettingsPicker = <Id extends string>({
  label,
  searchPlaceholder,
  items,
  value,
  onChange,
}: Props<Id>) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const labelId = useId();
  const valueId = useId();

  const selectedItem = items.find(({ id }) => id === value);
  const { matchedIds, isListed, getNameContent } = searchItems(items, query, [
    "name",
    "searchTerms",
  ]);

  return (
    <div>
      <p id={labelId} className="mb-2 text-white/90">
        {label}
      </p>

      <ItemPickerPopover
        title={label}
        trigger={
          <>
            <span id={valueId} className="min-w-0 truncate">
              {selectedItem?.name}
            </span>
            <FaChevronDown className="flex-none text-brand-red-500" />
          </>
        }
        triggerRender={
          <button
            type="button"
            title={selectedItem?.name}
            aria-labelledby={`${labelId} ${valueId}`}
            className="flex h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-secondary border border-neutral-800 bg-neutral-900 px-4 text-left outline-offset-4 outline-interaction-700 hover:bg-neutral-800 focus-visible:outline-2 active:bg-neutral-700"
          />
        }
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (!open) setQuery("");
        }}
      >
        <ItemPickerPanel
          mode={ItemPickerMode.Single}
          label={label}
          searchPlaceholder={searchPlaceholder}
          query={query}
          onQueryChange={setQuery}
          items={items
            .filter(({ id }) => isListed(id))
            .map((item) => ({ ...item, nameContent: getNameContent(item) }))}
          bestMatchId={matchedIds[0]}
          selectedIds={[value]}
          onSelect={(id) => {
            onChange(id as Id);
            setIsOpen(false);
            setQuery("");
          }}
          emptyText="Nichts gefunden"
        />
      </ItemPickerPopover>
    </div>
  );
};
