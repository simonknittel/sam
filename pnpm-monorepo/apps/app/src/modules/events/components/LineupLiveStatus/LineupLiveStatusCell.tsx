"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import { CapabilityId } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaUser } from "react-icons/fa6";
import {
  getPersonLevel,
  getShipLevel,
  type ShipVehicle,
} from "../../utils/lineupLiveStatus";
import { LineupLiveStatusDetails } from "./LineupLiveStatusDetails";
import { useLineupLiveStatus } from "./LineupLiveStatusProvider";
import { LIVE_STATUS_LEVEL_CLASS_NAMES } from "./liveStatusLevelClassNames";
import {
  LINEUP_SHIP_ICON,
  PERSON_LEVEL_TEXTS,
  SHIP_LEVEL_TEXTS,
  STALE_PERSON_TEXT,
  STATUS_WITHOUT_VALUE_TEXTS,
} from "./liveStatusTexts";

/** Without readable live data, or with a stale value */
const GREY_ICON_CLASS_NAME = "text-neutral-600";

/** A ship without a level, for example in a seat without countermeasures */
const NEUTRAL_ICON_CLASS_NAME = "text-neutral-300";

/** The countermeasures give the color of the ship icon */
const getShipIcon = (vehicle: ShipVehicle) => {
  const level = getShipLevel(vehicle);
  const shipText = `im Schiff: ${vehicle.class_name}`;

  return level === null
    ? { className: NEUTRAL_ICON_CLASS_NAME, text: shipText }
    : {
        className: LIVE_STATUS_LEVEL_CLASS_NAMES[level],
        text: `${shipText}, ${SHIP_LEVEL_TEXTS[level]}`,
      };
};

const getPersonIcon = (vitals: CurrentStateView<CapabilityId.PlayerVitals>) => {
  switch (vitals.status) {
    case CurrentStateStatus.Current: {
      const level = getPersonLevel(vitals.state.value);

      return {
        className: LIVE_STATUS_LEVEL_CLASS_NAMES[level],
        text: PERSON_LEVEL_TEXTS[level],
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
 * color of the vitals, and the ship icon with the color of the
 * countermeasures while the citizen sits in a powered ship. The popover
 * shows the values.
 */
export const LineupLiveStatusCell = ({ citizen }: Props) => {
  const { getState, now } = useLineupLiveStatus();
  const vitals = getState(citizen.id, CapabilityId.PlayerVitals);
  const ship = getState(citizen.id, CapabilityId.ShipStatus);

  const personIcon = getPersonIcon(vitals);
  // A stale ship status shows no ship icon
  const vehicle =
    ship.status === CurrentStateStatus.Current
      ? ship.state.value.vehicle
      : null;
  const shipIcon = vehicle && getShipIcon(vehicle);

  return (
    <PopoverBaseUI
      title={`Live-Status von ${citizen.handle ?? "Unbekannt"}`}
      triggerClassName="-mx-1 flex w-fit cursor-help items-center gap-1.5 rounded-secondary p-1 hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/20"
      // The content sets the width: one or two columns. On a phone, the popover with one column can be taller than the space on each side of the cell.
      childrenClassName="max-h-(--available-height) overflow-y-auto overscroll-contain text-sm"
      trigger={
        <>
          {/* One text, because the browser adds a space between the items of a flex container */}
          <span className="sr-only">
            {shipIcon
              ? `${personIcon.text}, ${shipIcon.text}`
              : personIcon.text}
          </span>

          <FaUser
            aria-hidden
            className={clsx("size-5", personIcon.className)}
          />

          {shipIcon && (
            <LINEUP_SHIP_ICON
              aria-hidden
              className={clsx("size-5", shipIcon.className)}
            />
          )}
        </>
      }
    >
      <LineupLiveStatusDetails vitals={vitals} ship={ship} now={now} />
    </PopoverBaseUI>
  );
};
