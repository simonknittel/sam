import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { LiveStatusPopover } from "@/modules/remote-control-program/components/live-status/LiveStatusPopover";
import {
  findLocomotionText,
  formatSessionState,
} from "@/modules/remote-control-program/components/live-status/liveStatusTexts";
import type { PresenceStateViews } from "@/modules/remote-control-program/consumer/currentStates";
import type { CitizenReference } from "@sam-monorepo/application";
import { useRef, type ComponentProps } from "react";
import {
  FaCircleInfo,
  FaFileSignature,
  FaGaugeHigh,
  FaLocationDot,
  FaPersonWalking,
  FaRocket,
} from "react-icons/fa6";
import type { FriendActivity } from "../utils/friendActivity";
import {
  formatServerFramesPerSecond,
  formatVehicleType,
} from "../utils/friendListTexts";
import { FriendActivityRow } from "./FriendActivityRow";

interface Props {
  readonly citizen: CitizenReference;
  /** Null until the first snapshot of the states */
  readonly activity: FriendActivity | null;
  readonly views: PresenceStateViews;
  readonly now: Date;
}

/** A citizen whose game sends data now, with the values that the viewer can read */
export const ActiveFriend = ({ citizen, activity, views, now }: Props) => {
  const itemRef = useRef<HTMLLIElement>(null);
  const rows = activity ? getActivityRows(activity) : [];

  const details = activity && (
    <LiveStatusPopover
      citizen={citizen}
      views={views}
      now={now}
      pinOnInteraction
      // Next to the list. Next to the trigger, the popover covers the list.
      anchor={itemRef}
      side="left"
      trigger={<FaCircleInfo aria-hidden />}
      triggerTitle={`Weitere Details zu ${citizen.handle ?? "Unbekannt"}`}
      triggerClassName="-my-1 -mr-1 shrink-0 cursor-pointer rounded-secondary p-1.5 text-white/40 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white active:bg-white/20 data-popup-open:bg-white/10 data-popup-open:text-white"
    />
  );

  return (
    <li ref={itemRef} className="rounded-secondary bg-tertiary p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span
          className="min-w-0 truncate font-bold"
          title={citizen.handle ?? citizen.id}
        >
          <CitizenLink citizen={citizen} />
        </span>

        {activity && (
          <div className="flex shrink-0 items-center gap-1">
            <span className="font-mono text-xs">
              <span className="text-green-500">
                {formatSessionState(activity.sessionState)}
              </span>
              {activity.gameEnvironment && (
                <span className="text-white/60">
                  {" "}
                  · {activity.gameEnvironment}
                </span>
              )}
            </span>

            {rows.length <= 0 && details}
          </div>
        )}
      </div>

      {rows.length > 0 && (
        <div className="mt-2 flex items-end gap-2">
          <ul className="flex min-w-0 flex-1 flex-col gap-1">
            {rows.map((row) => (
              <FriendActivityRow key={row.label} {...row} />
            ))}
          </ul>

          {details}
        </div>
      )}
    </li>
  );
};

/** Only the values that the viewer can read. In the main menu, there are none. */
const getActivityRows = ({
  serverFramesPerSecond,
  locations,
  vehicle,
  locomotion,
  contract,
}: FriendActivity) => {
  const rows: ComponentProps<typeof FriendActivityRow>[] = [];

  // The area is more important than the system, thus it comes first
  const [area, ...surroundings] = locations
    .map(({ name }) => name)
    .toReversed();
  if (area)
    rows.push({
      icon: FaLocationDot,
      label: "Standort",
      value: area,
      details: surroundings.join(", "),
    });

  if (vehicle)
    rows.push({
      icon: FaRocket,
      label: formatVehicleType(vehicle.type),
      value: vehicle.name,
    });

  const locomotionText =
    locomotion === null ? null : findLocomotionText(locomotion);
  if (locomotionText)
    rows.push({
      icon: FaPersonWalking,
      label: "Fortbewegung",
      value: locomotionText,
    });

  if (contract)
    rows.push({
      icon: FaFileSignature,
      label: "Contract",
      value: contract.title ?? "Ohne Titel",
    });

  if (serverFramesPerSecond !== null)
    rows.push({
      icon: FaGaugeHigh,
      label: "Server",
      value: formatServerFramesPerSecond(serverFramesPerSecond),
    });

  return rows;
};
