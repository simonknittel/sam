"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import { CapabilityId } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaSkull, FaUser } from "react-icons/fa6";
import {
  getPersonSeverity,
  getShipSeverity,
  LiveStatusSeverity,
} from "../../utils/lineupLiveStatus";
import { LineupLiveStatusDetails } from "./LineupLiveStatusDetails";
import { useLineupLiveStatus } from "./LineupLiveStatusProvider";
import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "./liveStatusSeverityClassNames";
import {
  LINEUP_SHIP_ICON,
  PERSON_SEVERITY_TEXTS,
  SHIP_SEVERITY_TEXTS,
  STALE_PERSON_TEXT,
  STALE_SHIP_TEXT,
  STATUS_WITHOUT_VALUE_TEXTS,
} from "./liveStatusTexts";

/** Without readable live data, or with a stale value */
const GREY_ICON_CLASS_NAME = "text-neutral-600";

/** A ship without a severity, for example in a seat without countermeasures */
const NEUTRAL_ICON_CLASS_NAME = "text-neutral-300";

/**
 * The ship icon shows only while the state has a vehicle. The
 * countermeasures give its color, and a stale vehicle is grey. Null: no
 * icon.
 */
const getShipIcon = (ship: CurrentStateView<CapabilityId.ShipStatus>) => {
  switch (ship.status) {
    case CurrentStateStatus.Current: {
      const { vehicle } = ship.state.value;
      if (vehicle === null) return null;

      const severity = getShipSeverity(vehicle);
      const shipText = `im Schiff: ${vehicle.class_name}`;
      return severity === null
        ? { className: NEUTRAL_ICON_CLASS_NAME, text: shipText }
        : {
            className: LIVE_STATUS_SEVERITY_CLASS_NAMES[severity],
            text: `${shipText}, ${SHIP_SEVERITY_TEXTS[severity]}`,
          };
    }

    case CurrentStateStatus.Stale:
      return ship.state.value.vehicle === null
        ? null
        : { className: GREY_ICON_CLASS_NAME, text: STALE_SHIP_TEXT };

    case CurrentStateStatus.Loading:
    case CurrentStateStatus.Unavailable:
    case CurrentStateStatus.NotShared:
    case CurrentStateStatus.NoValue:
      return null;

    default:
      throw new Error(`Unknown state status: ${ship satisfies never}`);
  }
};

const getPersonIcon = (vitals: CurrentStateView<CapabilityId.PlayerVitals>) => {
  switch (vitals.status) {
    case CurrentStateStatus.Current: {
      const severity = getPersonSeverity(vitals.state.value);

      return {
        // Only a health of 0 gives the severity High
        icon: severity === LiveStatusSeverity.High ? FaSkull : FaUser,
        className: LIVE_STATUS_SEVERITY_CLASS_NAMES[severity],
        text: PERSON_SEVERITY_TEXTS[severity],
      };
    }

    case CurrentStateStatus.Stale:
      return {
        icon: FaUser,
        className: GREY_ICON_CLASS_NAME,
        text: STALE_PERSON_TEXT,
      };

    case CurrentStateStatus.Loading:
    case CurrentStateStatus.Unavailable:
    case CurrentStateStatus.NotShared:
    case CurrentStateStatus.NoValue:
      return {
        icon: FaUser,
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
 * countermeasures. Without readable current vitals, the person icon is
 * grey. The ship icon shows only with a vehicle. The popover shows the
 * values.
 */
export const LineupLiveStatusCell = ({ citizen }: Props) => {
  const { getState, now } = useLineupLiveStatus();
  const vitals = getState(citizen.id, CapabilityId.PlayerVitals);
  const ship = getState(citizen.id, CapabilityId.ShipStatus);

  const personIcon = getPersonIcon(vitals);
  const shipIcon = getShipIcon(ship);
  const PersonIcon = personIcon.icon;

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

          <PersonIcon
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
