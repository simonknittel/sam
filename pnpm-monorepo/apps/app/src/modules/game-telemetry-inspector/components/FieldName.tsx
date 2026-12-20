"use client";

import { BreakableName } from "@/modules/common/components/BreakableName";
import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";

/** A pointer that moves across the table must not open the popover of each row */
const OPEN_DELAY_MILLISECONDS = 300;

interface Props {
  readonly name: string;
  /** The official text, not translated. Null for a field without one. */
  readonly description: string | null;
}

/** The name of a field as the trigger of the popover with its description */
export const FieldName = ({ name, description }: Props) => {
  if (description === null) return <BreakableName name={name} />;

  return (
    <PopoverBaseUI
      title={`Beschreibung von ${name}`}
      trigger={
        <>
          <BreakableName name={name} />
          <span className="sr-only">, Beschreibung anzeigen</span>
        </>
      }
      triggerClassName="cursor-pointer rounded-secondary wrap-break-word transition-colors hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white active:bg-white/20 data-popup-open:bg-white/10 data-popup-open:text-white motion-reduce:transition-none"
      openDelay={OPEN_DELAY_MILLISECONDS}
      pinOnInteraction
      align="start"
      childrenClassName="w-max max-w-[min(24rem,calc(100vw-1rem))]"
    >
      <p lang="en" className="text-sm whitespace-pre-line">
        {description}
      </p>
    </PopoverBaseUI>
  );
};
