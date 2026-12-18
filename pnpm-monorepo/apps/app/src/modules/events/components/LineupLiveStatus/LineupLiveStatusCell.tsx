"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import {
  CapabilityId,
  type PlayerVitals,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import type { IconType } from "react-icons";
import { FaSkull, FaUser, FaUserInjured } from "react-icons/fa6";
import {
  getPersonSeverity,
  getPlayerStatusParts,
  getShipSeverity,
  LifeState,
  LiveStatusSeverity,
  type PlayerStatusParts,
  type PlayerStatusPartView,
} from "../../utils/lineupLiveStatus";
import { LineupLiveStatusDetails } from "./LineupLiveStatusDetails";
import { useLineupLiveStatus } from "./LineupLiveStatusProvider";
import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "./liveStatusSeverityClassNames";
import {
  LIFE_STATE_TEXTS,
  LINEUP_SHIP_ICON,
  PERSON_SEVERITY_TEXTS,
  SHIP_SEVERITY_TEXTS,
  STALE_PERSON_TEXT,
  STALE_SHIP_TEXT,
  STATUS_WITHOUT_VALUE_TEXTS,
} from "./liveStatusTexts";

/** Without readable live data, or with a stale value */
const GREY_ICON_CLASS_NAME = "text-neutral-600";

const getShipIcon = (vehicle: PlayerStatusPartView<VehicleStatus>) => {
  switch (vehicle.status) {
    case CurrentStateStatus.Current: {
      const severity = getShipSeverity(vehicle.value);
      return {
        className: LIVE_STATUS_SEVERITY_CLASS_NAMES[severity],
        text: `im Schiff: ${vehicle.value.name}, ${SHIP_SEVERITY_TEXTS[severity]}`,
      };
    }

    case CurrentStateStatus.Stale:
      return { className: GREY_ICON_CLASS_NAME, text: STALE_SHIP_TEXT };

    case CurrentStateStatus.Loading:
    case CurrentStateStatus.Unavailable:
    case CurrentStateStatus.NotShared:
    case CurrentStateStatus.NoValue:
      return null;

    default:
      throw new Error(`Unknown state status: ${vehicle satisfies never}`);
  }
};

const LIFE_STATE_ICONS: Readonly<
  Record<Exclude<LifeState, LifeState.Alive>, IconType>
> = {
  [LifeState.Downed]: FaUserInjured,
  [LifeState.Dead]: FaSkull,
};

/**
 * A downed or dead player has its own red icon, also without vitals (see
 * `getLifeState()`)
 */
const getPersonIcon = (
  playerStatus: CurrentStateStatus,
  { vitals, lifeState }: PlayerStatusParts,
) => {
  if (
    playerStatus === CurrentStateStatus.Current &&
    lifeState !== null &&
    lifeState !== LifeState.Alive
  )
    return {
      icon: LIFE_STATE_ICONS[lifeState],
      className: LIVE_STATUS_SEVERITY_CLASS_NAMES[LiveStatusSeverity.High],
      text: LIFE_STATE_TEXTS[lifeState],
    };

  return getVitalsIcon(vitals);
};

const getVitalsIcon = (vitals: PlayerStatusPartView<PlayerVitals>) => {
  switch (vitals.status) {
    case CurrentStateStatus.Current: {
      const severity = getPersonSeverity(vitals.value);

      return {
        icon: FaUser,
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
 * color of the vitals (a different icon for a downed or dead player), and
 * the ship icon with the color of the hull, of the shields and of the
 * countermeasures. Without readable current vitals, the person icon is
 * grey. The ship icon shows only with a vehicle. The popover shows the
 * values.
 */
export const LineupLiveStatusCell = ({ citizen }: Props) => {
  const { getState, now } = useLineupLiveStatus();
  const playerStatus = getState(citizen.id, CapabilityId.PlayerStatus);
  const parts = getPlayerStatusParts(playerStatus);

  const personIcon = getPersonIcon(playerStatus.status, parts);
  const shipIcon = getShipIcon(parts.vehicle);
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
      <LineupLiveStatusDetails
        playerStatus={playerStatus}
        parts={parts}
        now={now}
      />
    </PopoverBaseUI>
  );
};
