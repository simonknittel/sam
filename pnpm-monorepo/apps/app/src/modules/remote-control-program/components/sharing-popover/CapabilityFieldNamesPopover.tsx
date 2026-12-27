import { BreakableName } from "@/modules/common/components/BreakableName";
import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import {
  STATE_FIELD_DEFINITIONS,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { FaInfoCircle } from "react-icons/fa";
import { CAPABILITY_LABELS } from "./catalogTexts";

interface Props {
  readonly capabilityId: StateCapabilityId;
}

/**
 * The technical names of all fields that a state contains, the same names as
 * in the Game Telemetry Inspector. A grant always shares all of them.
 */
export const CapabilityFieldNamesPopover = ({ capabilityId }: Props) => {
  const title = `Enthaltene Werte: ${CAPABILITY_LABELS[capabilityId]}`;
  const fieldNames = Object.keys(STATE_FIELD_DEFINITIONS[capabilityId]);

  return (
    <PopoverBaseUI
      title={title}
      trigger={<FaInfoCircle aria-hidden />}
      triggerTitle={title}
      triggerClassName="shrink-0 cursor-pointer rounded-secondary p-1.5 text-white/40 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white active:bg-white/20 data-popup-open:bg-white/10 data-popup-open:text-white"
      pinOnInteraction
      align="start"
      // Above the mobile bottom sheet (`z-50`), which can hold the form
      positionerClassName="z-60"
      childrenClassName="flex max-h-[min(24rem,var(--available-height))] w-max max-w-[min(32rem,calc(100vw-1rem))] flex-col gap-2 text-sm"
    >
      {/* The count tells that the list continues below its visible part */}
      <p className="font-bold">Enthaltene Werte ({fieldNames.length})</p>

      {/* The focus makes the list scrollable with the keyboard */}
      <div
        tabIndex={0}
        role="group"
        aria-label={title}
        className="min-h-0 overflow-y-auto overscroll-contain"
      >
        <ul className="flex flex-col gap-0.5 font-mono text-xs text-neutral-400">
          {fieldNames.map((fieldName) => (
            <li key={fieldName}>
              <BreakableName name={fieldName} />
            </li>
          ))}
        </ul>
      </div>
    </PopoverBaseUI>
  );
};
