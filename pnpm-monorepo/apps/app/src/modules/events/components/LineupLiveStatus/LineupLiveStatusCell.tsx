"use client";

import { LiveStatusPopover } from "@/modules/remote-control-program/components/live-status/LiveStatusPopover";
import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "@/modules/remote-control-program/components/live-status/liveStatusSeverityClassNames";
import {
  formatSessionState,
  LIFE_STATE_TEXTS,
  LINEUP_SHIP_ICON,
  PERSON_SEVERITY_TEXTS,
  SHIP_SEVERITY_TEXTS,
  STALE_PERSON_TEXT,
  STALE_SHIP_TEXT,
  STATUS_WITHOUT_VALUE_TEXTS,
} from "@/modules/remote-control-program/components/live-status/liveStatusTexts";
import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import {
  getLineupStatus,
  getPersonSeverity,
  getShipSeverity,
  LifeState,
  LiveStatusSeverity,
  type LineupStatus,
  type LineupStatusPartView,
} from "@/modules/remote-control-program/utils/liveStatus";
import {
  CapabilityId,
  type PlayerVitals,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import type { IconType } from "react-icons";
import { FaSkull, FaUser, FaUserInjured } from "react-icons/fa6";
import { useLineupLiveStatus } from "./LineupLiveStatusProvider";

/** Without readable live data, or with a stale value */
const GREY_ICON_CLASS_NAME = "text-neutral-600";

const getShipIcon = (vehicle: LineupStatusPartView<VehicleStatus>) => {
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
  { vitals, lifeState }: Pick<LineupStatus, "vitals" | "lifeState">,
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

const getVitalsIcon = (vitals: LineupStatusPartView<PlayerVitals>) => {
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

/** The smallest area, for example `Levski`. Null without a location. */
const getLocationLabel = ({
  location,
  sessionStateOutsideOfUniverse,
}: LineupStatus) => {
  if (sessionStateOutsideOfUniverse !== null)
    return {
      name: "Spiel",
      value: formatSessionState(sessionStateOutsideOfUniverse),
      isStale: false,
    };

  const area = location.value?.locations.at(-1);
  return area
    ? {
        name: "Standort",
        value: area.name,
        isStale: location.status === CurrentStateStatus.Stale,
      }
    : null;
};

interface Props {
  readonly citizen: { readonly id: string; readonly handle: string | null };
}

/**
 * The live status of the citizen of a position: the person icon with the
 * color of the vitals (a different icon for a downed or dead player), and
 * the ship icon with the color of the hull, of the shields and of the
 * countermeasures. Without readable current vitals, the person icon is
 * grey. The ship icon shows only with a vehicle. The location shows next to
 * the icons, or the main menu and the loading screen in its place. The popover
 * shows the values.
 */
export const LineupLiveStatusCell = ({ citizen }: Props) => {
  const { getState, now } = useLineupLiveStatus();
  const views = {
    playerStatus: getState(citizen.id, CapabilityId.PlayerStatus),
    location: getState(citizen.id, CapabilityId.Location),
    gameSession: getState(citizen.id, CapabilityId.GameSession),
  };
  const status = getLineupStatus(views);

  const personIcon = getPersonIcon(views.playerStatus.status, status);
  const shipIcon = getShipIcon(status.vehicle);
  const locationLabel = getLocationLabel(status);
  const PersonIcon = personIcon.icon;

  return (
    <LiveStatusPopover
      citizen={citizen}
      views={views}
      now={now}
      triggerClassName="-mx-1 flex w-fit max-w-full cursor-help items-center gap-1.5 rounded-secondary p-1 hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/20"
      trigger={
        <>
          {/* One text, because the browser adds a space between the items of a flex container */}
          <span className="sr-only">
            {[
              personIcon.text,
              shipIcon?.text,
              locationLabel && `${locationLabel.name}: ${locationLabel.value}`,
            ]
              .filter(Boolean)
              .join(", ")}
          </span>

          <PersonIcon
            aria-hidden
            className={clsx("size-5 flex-none", personIcon.className)}
          />

          {shipIcon && (
            <LINEUP_SHIP_ICON
              aria-hidden
              className={clsx("size-5 flex-none", shipIcon.className)}
            />
          )}

          {locationLabel && (
            <span
              aria-hidden
              title={locationLabel.value}
              className={clsx(
                "line-clamp-2 min-w-0 text-left text-xs leading-tight break-words",
                {
                  "text-neutral-500": locationLabel.isStale,
                  "text-neutral-300": !locationLabel.isStale,
                },
              )}
            >
              {locationLabel.value}
            </span>
          )}
        </>
      }
    />
  );
};
