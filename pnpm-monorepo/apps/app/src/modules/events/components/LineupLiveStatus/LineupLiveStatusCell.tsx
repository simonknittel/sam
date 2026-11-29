"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import { CapabilityId } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaShuttleSpace, FaUser } from "react-icons/fa6";
import {
  formatVehicleClassName,
  getPersonCondition,
  PersonCondition,
} from "../../utils/lineupLiveStatus";
import { LineupLiveStatusDetails } from "./LineupLiveStatusDetails";
import { useLineupLiveStatus } from "./LineupLiveStatusProvider";
import {
  PERSON_CONDITION_TEXTS,
  STALE_PERSON_TEXT,
  STATUS_WITHOUT_VALUE_TEXTS,
} from "./liveStatusTexts";

const PERSON_CONDITION_CLASS_NAMES: Readonly<Record<PersonCondition, string>> =
  {
    [PersonCondition.Normal]: "text-green-500",
    [PersonCondition.Impaired]: "text-yellow-500",
    [PersonCondition.Critical]: "text-red-500",
  };

/** Without readable live data, or with a stale value */
const GREY_ICON_CLASS_NAME = "text-neutral-600";

const getPersonIcon = (vitals: CurrentStateView<CapabilityId.PlayerVitals>) => {
  switch (vitals.status) {
    case CurrentStateStatus.Current: {
      const condition = getPersonCondition(vitals.state.value);

      return {
        className: PERSON_CONDITION_CLASS_NAMES[condition],
        text: PERSON_CONDITION_TEXTS[condition],
      };
    }

    case CurrentStateStatus.Stale:
      return { className: GREY_ICON_CLASS_NAME, text: STALE_PERSON_TEXT };

    case CurrentStateStatus.Loading:
    case CurrentStateStatus.Unavailable:
    case CurrentStateStatus.NotShared:
    case CurrentStateStatus.NoValue:
      return {
        className: GREY_ICON_CLASS_NAME,
        text: `Vitalwerte: ${STATUS_WITHOUT_VALUE_TEXTS[vitals.status]}`,
      };

    default:
      throw new Error(`Unknown state status: ${vitals satisfies never}`);
  }
};

interface Props {
  readonly citizen: { readonly id: string; readonly handle: string | null };
}

/**
 * The live status of the citizen of a position: the person icon with the
 * color of the vitals, and the neutral ship icon while the citizen sits in
 * a powered ship. The popover shows the values.
 */
export const LineupLiveStatusCell = ({ citizen }: Props) => {
  const { getState, now } = useLineupLiveStatus();
  const vitals = getState(citizen.id, CapabilityId.PlayerVitals);
  const ship = getState(citizen.id, CapabilityId.ShipStatus);

  const personIcon = getPersonIcon(vitals);
  // LIVE 4.10.3 supplies no hull health, thus the ship icon has no color
  const vehicle =
    ship.status === CurrentStateStatus.Current
      ? ship.state.value.vehicle
      : null;

  return (
    <PopoverBaseUI
      title={`Live-Status von ${citizen.handle ?? "Unbekannt"}`}
      triggerClassName="-mx-1 flex w-fit cursor-help items-center gap-1.5 rounded-secondary p-1 hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/20"
      childrenClassName="w-72 max-w-[calc(100vw-2rem)] text-sm"
      trigger={
        <>
          {/* One text, because the browser adds a space between the items of a flex container */}
          <span className="sr-only">
            {vehicle
              ? `${personIcon.text}, im Schiff: ${formatVehicleClassName(vehicle.class_name)}`
              : personIcon.text}
          </span>

          <FaUser
            aria-hidden
            className={clsx("size-5", personIcon.className)}
          />

          {vehicle && (
            <FaShuttleSpace aria-hidden className="size-5 text-neutral-300" />
          )}
        </>
      }
    >
      <LineupLiveStatusDetails vitals={vitals} ship={ship} now={now} />
    </PopoverBaseUI>
  );
};
