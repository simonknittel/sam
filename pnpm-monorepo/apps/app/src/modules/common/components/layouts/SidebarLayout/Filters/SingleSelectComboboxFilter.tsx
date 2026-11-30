"use client";

import { cursorPaginationParsers } from "@/modules/common/CursorPagination/cursorPaginationParsers";
import { Combobox } from "@base-ui/react/combobox";
import clsx from "clsx";
import { useTopLoader } from "nextjs-toploader";
import { parseAsString, useQueryState, useQueryStates } from "nuqs";
import { useEffect, useId } from "react";
import { FaCheck, FaChevronDown } from "react-icons/fa";
import { useFilterTransition } from "../FilterTransition";

interface Item {
  readonly value: string;
  readonly label: string;
}

interface Props {
  readonly name: string;
  readonly label: string;
  readonly items: Item[];
  readonly className?: string;
  readonly placeholder?: string;
  readonly resetCursorPagination?: boolean;
}

export const SingleSelectComboboxFilter = ({
  name,
  label,
  items,
  className,
  placeholder,
  resetCursorPagination,
}: Props) => {
  const id = useId();
  const [isLoading, startTransition] = useFilterTransition();

  const [selectedValue, setSelectedValue] = useQueryState(
    name,
    parseAsString.withDefault(items[0]?.value ?? "").withOptions({
      shallow: false,
      startTransition,
    }),
  );

  const [, setPagination] = useQueryStates(cursorPaginationParsers, {
    shallow: false,
    startTransition,
  });

  /**
   * The combobox gets the plain values, not the item objects: a server render
   * gives new objects, and Base UI compares the value by identity. A new
   * object resets the text that the user typed.
   */
  const labelByValue = new Map(items.map((item) => [item.value, item.label]));

  const setValueAndResetPagination = (newValue: string | null) => {
    void setSelectedValue(newValue);
    if (resetCursorPagination)
      void setPagination({ cursor: null, direction: null });
  };

  const loader = useTopLoader();

  useEffect(() => {
    if (isLoading) {
      loader.start();
    }
  }, [loader, isLoading]);

  return (
    <div className={clsx("corners-secondary bg-secondary p-2", className)}>
      <p className="font-mono text-sm text-white/40 uppercase">{label}</p>

      <Combobox.Root
        items={items.map((item) => item.value)}
        value={labelByValue.has(selectedValue) ? selectedValue : null}
        itemToStringLabel={(value: string) => labelByValue.get(value) ?? value}
        onValueChange={setValueAndResetPagination}
      >
        <div className="mt-1">
          <div className="relative rounded-secondary border border-neutral-800 bg-neutral-900 p-1 outline-offset-4 outline-interaction-700 focus-visible:outline-2">
            <Combobox.InputGroup>
              <Combobox.Input
                id={id}
                aria-label={label}
                placeholder={placeholder}
                className="h-6 w-full min-w-16 flex-1 border-0 bg-transparent px-1 text-sm outline-none placeholder:text-neutral-500"
                autoComplete="off"
                autoCorrect="off"
                spellCheck="false"
                autoCapitalize="off"
                data-bwignore="true"
                data-1p-ignore="true"
                data-lpignore="true"
              />

              <Combobox.Trigger className="absolute top-0 right-0 inline-flex h-8 w-6 cursor-pointer items-center justify-center rounded text-brand-red-500 hover:text-brand-red-300">
                <FaChevronDown className="size-3" />
              </Combobox.Trigger>
            </Combobox.InputGroup>
          </div>
        </div>

        <Combobox.Portal>
          <Combobox.Positioner sideOffset={4} className="z-30 outline-none">
            <Combobox.Popup className="z-30 max-h-[min(20rem,var(--available-height))] w-(--anchor-width) overflow-y-auto rounded-secondary border border-neutral-700 bg-neutral-950 py-1 shadow-xl shadow-black/30 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
              <Combobox.Empty>
                <div className="px-3 py-2 text-sm text-neutral-500">
                  Keine Treffer
                </div>
              </Combobox.Empty>

              <Combobox.List>
                {(value: string) => (
                  <Combobox.Item
                    key={value}
                    value={value}
                    className="grid cursor-pointer grid-cols-[0.75rem_1fr] items-center gap-2 px-3 py-1.5 text-sm outline-none data-highlighted:bg-neutral-800"
                  >
                    <Combobox.ItemIndicator className="col-start-1 text-brand-red-300">
                      <FaCheck className="size-2.5" />
                    </Combobox.ItemIndicator>

                    <div
                      title={labelByValue.get(value)}
                      className="col-start-2 truncate"
                    >
                      {labelByValue.get(value)}
                    </div>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  );
};
