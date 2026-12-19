"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import type { FieldHistoryRange } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { FieldHistory, type HistoryField } from "./FieldHistory";

/** A pointer that moves across the table must not load the history of each row */
const OPEN_DELAY_MILLISECONDS = 300;

interface Props {
  readonly field: HistoryField;
  readonly range: FieldHistoryRange;
  readonly onRangeChange: (range: FieldHistoryRange) => void;
  /** The current value of the field */
  readonly children: ReactNode;
}

/** The value of a field as the trigger of the popover with its history */
export const FieldHistoryPopover = ({
  field,
  range,
  onRangeChange,
  children,
}: Props) => (
  <PopoverBaseUI
    title={`Verlauf von ${field.fieldPath}`}
    trigger={
      <>
        {children}
        <span className="sr-only">, Verlauf anzeigen</span>
      </>
    }
    triggerClassName="block w-full cursor-pointer rounded-secondary px-1 break-all transition-colors hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/20 data-popup-open:bg-white/10 motion-reduce:transition-none"
    openDelay={OPEN_DELAY_MILLISECONDS}
    pinOnInteraction
    childrenClassName="w-[min(28rem,calc(100vw-1rem))]"
  >
    <FieldHistory field={field} range={range} onRangeChange={onRangeChange} />
  </PopoverBaseUI>
);
