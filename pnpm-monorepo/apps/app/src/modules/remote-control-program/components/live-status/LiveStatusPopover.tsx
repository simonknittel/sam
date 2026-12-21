"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import type { ComponentProps } from "react";
import { LineupLiveStatusDetails } from "./LineupLiveStatusDetails";

interface Props
  extends
    Pick<
      ComponentProps<typeof PopoverBaseUI>,
      | "trigger"
      | "triggerClassName"
      | "triggerTitle"
      | "pinOnInteraction"
      | "anchor"
      | "side"
    >,
    ComponentProps<typeof LineupLiveStatusDetails> {
  readonly citizen: { readonly handle: string | null };
}

/** The popover with the live status of one citizen, for the lineup and the friend list */
export const LiveStatusPopover = ({
  citizen,
  views,
  now,
  ...popoverProps
}: Props) => (
  <PopoverBaseUI
    {...popoverProps}
    title={`Live-Status von ${citizen.handle ?? "Unbekannt"}`}
    // The content sets the width: one or two columns. On a phone, the popover with one column can be taller than the space on each side of the trigger.
    childrenClassName="max-h-(--available-height) overflow-y-auto overscroll-contain text-sm"
  >
    <LineupLiveStatusDetails views={views} now={now} />
  </PopoverBaseUI>
);
