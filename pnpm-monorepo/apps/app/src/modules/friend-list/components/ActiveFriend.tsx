import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { LiveStatusPopover } from "@/modules/events/components/LineupLiveStatus/LiveStatusPopover";
import type { CitizenReference } from "@sam-monorepo/application";
import { useRef } from "react";
import {
  FaCircleInfo,
  FaFileSignature,
  FaGaugeHigh,
  FaLocationDot,
  FaPersonWalking,
  FaRocket,
} from "react-icons/fa6";
import {
  formatLocomotion,
  formatServerFramesPerSecond,
  formatSessionState,
  formatVehicleType,
} from "../utils/friendListTexts";
import type { FriendActivity, FriendStateViews } from "../utils/friendStatus";
import { FriendActivityRow } from "./FriendActivityRow";

interface Props {
  readonly citizen: CitizenReference;
  /** Null until the first snapshot of the states */
  readonly activity: FriendActivity | null;
  readonly views: FriendStateViews;
  readonly now: Date;
}

/** A citizen whose game sends data now, with the values that the viewer can read */
export const ActiveFriend = ({ citizen, activity, views, now }: Props) => {
  const itemRef = useRef<HTMLLIElement>(null);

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

            <LiveStatusPopover
              citizen={citizen}
              views={views}
              now={now}
              // A hover popover closes when the pointer moves slowly across the row to it
              openOnHover={false}
              // Next to the list. Next to the trigger, the popover covers the list.
              anchor={itemRef}
              side="left"
              trigger={<FaCircleInfo aria-hidden />}
              triggerTitle={`Weitere Details zu ${citizen.handle ?? "Unbekannt"}`}
              triggerClassName="-my-1 -mr-1 cursor-pointer rounded-secondary p-1.5 text-white/40 hover:bg-white/10 hover:text-white focus-visible:bg-white/10 focus-visible:text-white active:bg-white/20"
            />
          </div>
        )}
      </div>

      {activity && <ActivityRows activity={activity} />}
    </li>
  );
};

interface ActivityRowsProps {
  readonly activity: FriendActivity;
}

const ActivityRows = ({ activity }: ActivityRowsProps) => {
  const { serverFramesPerSecond, locations, vehicle, locomotion, contract } =
    activity;
  // The area is more important than the system, thus it comes first
  const [area, ...surroundings] = locations
    .map(({ name }) => name)
    .toReversed();
  const locomotionText =
    locomotion === null ? null : formatLocomotion(locomotion);
  if (
    !area &&
    !vehicle &&
    !locomotionText &&
    !contract &&
    serverFramesPerSecond === null
  )
    return null;

  return (
    <ul className="mt-2 flex flex-col gap-1">
      {area && (
        <FriendActivityRow
          icon={FaLocationDot}
          label="Standort"
          value={area}
          details={surroundings.join(", ")}
        />
      )}
      {vehicle && (
        <FriendActivityRow
          icon={FaRocket}
          label={formatVehicleType(vehicle.type)}
          value={vehicle.name}
        />
      )}
      {locomotionText && (
        <FriendActivityRow
          icon={FaPersonWalking}
          label="Fortbewegung"
          value={locomotionText}
        />
      )}
      {contract && (
        <FriendActivityRow
          icon={FaFileSignature}
          label="Contract"
          value={contract.title}
        />
      )}
      {serverFramesPerSecond !== null && (
        <FriendActivityRow
          icon={FaGaugeHigh}
          label="Server"
          value={formatServerFramesPerSecond(serverFramesPerSecond)}
        />
      )}
    </ul>
  );
};
