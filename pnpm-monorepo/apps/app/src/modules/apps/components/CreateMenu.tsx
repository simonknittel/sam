"use client";

import { useCreateContext } from "@/modules/common/components/CreateContext";
import { Link } from "@/modules/common/components/Link";
import {
  PopoverBaseUI,
  usePopoverBaseUI,
} from "@/modules/common/components/PopoverBaseUI";
import type { ComponentProps } from "react";
import { FaPlus } from "react-icons/fa";
import { CreateItemType, type CreateItem } from "../hooks/useCreateItems";

interface Props extends Pick<
  ComponentProps<typeof PopoverBaseUI>,
  | "triggerRender"
  | "triggerClassName"
  | "triggerTitle"
  | "side"
  | "positionerClassName"
  | "open"
  | "onOpenChange"
> {
  readonly items: readonly CreateItem[];
  /** Called after a click on an item, after the popover closed */
  readonly onSelect?: () => void;
}

/** The button "Neu", which opens a list of forms and create pages */
export const CreateMenu = ({ items, onSelect, ...popoverProps }: Props) => {
  if (items.length === 0) return null;

  return (
    <PopoverBaseUI
      {...popoverProps}
      title="Neu erstellen"
      trigger={
        <>
          <FaPlus />
          Neu
        </>
      }
      childrenClassName="flex flex-col gap-px w-52"
    >
      <Items items={items} onSelect={onSelect} />
    </PopoverBaseUI>
  );
};

interface ItemsProps {
  readonly items: readonly CreateItem[];
  readonly onSelect?: () => void;
}

const Items = ({ items, onSelect }: ItemsProps) => {
  const { closePopover } = usePopoverBaseUI();
  const { openCreateModal } = useCreateContext();

  const className =
    "block cursor-pointer hover:outline-interaction-700 focus-visible:outline-interaction-700 active:outline-interaction-500 outline-offset-4 outline outline-transparent transition-colors rounded-primary overflow-hidden bg-secondary group p-2 text-xs text-left";

  return (
    <div className="flex flex-col gap-0.5">
      {items.map((item) => {
        switch (item.type) {
          case CreateItemType.Link:
            return (
              <Link
                key={item.label}
                onClick={() => {
                  closePopover();
                  onSelect?.();
                }}
                href={item.href}
                className={className}
              >
                {item.label}
              </Link>
            );

          case CreateItemType.Modal:
            return (
              <button
                key={item.label}
                onClick={() => {
                  openCreateModal(item.formId);
                  closePopover();
                  onSelect?.();
                }}
                className={className}
              >
                {item.label}
              </button>
            );

          default:
            throw new Error(`Unknown item.type: ${item satisfies never}`);
        }
      })}
    </div>
  );
};
