"use client";

import { useSharingPopoverOpener } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverProvider";
import { DESKTOP_COMPANION_LOCATION } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { getConsumerProblemText } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import clsx from "clsx";
import { FaXmark } from "react-icons/fa6";
import { GameConnectionStatus } from "../../runtime/gameConnectionStatus";
import type { LiveDashboardRuntime } from "../../runtime/useLiveDashboardRuntime";

const getConnectionText = (status: GameConnectionStatus) => {
  switch (status) {
    case GameConnectionStatus.Loading:
    case GameConnectionStatus.Live:
      return null;
    case GameConnectionStatus.NotInUniverse:
      return "Sobald du im Spiel bist, siehst du hier deine Daten.";
    case GameConnectionStatus.NoData:
      return "Es kommen noch keine Daten aus dem Spiel an.";
    case GameConnectionStatus.Stale:
      return "Es kommen keine neuen Daten aus dem Spiel an.";
    default:
      throw new Error(`Unknown status: ${status satisfies never}`);
  }
};

/** Null while the data arrives */
export const getBannerText = (connection: LiveDashboardRuntime) =>
  connection.problem
    ? getConsumerProblemText(connection.problem, "Live-Daten")
    : getConnectionText(connection.runtime.status);

interface Props {
  readonly connection: LiveDashboardRuntime;
  /** The sharing popover is below a view in fullscreen */
  readonly onBeforeOpenSharingPopover: () => void;
  readonly onClose: () => void;
}

/**
 * The one message in the center of the dashboard while no live data arrives.
 * It covers the widgets behind it, thus the user can close it. Around it, the
 * keys still get the presses.
 * The parent needs the class `relative`.
 */
export const ConnectionBanner = ({
  connection,
  onBeforeOpenSharingPopover,
  onClose,
}: Props) => {
  const opener = useSharingPopoverOpener();

  const text = getBannerText(connection);
  if (text === null) return null;

  // The main menu is not a problem
  const isHint =
    !connection.problem &&
    connection.runtime.status === GameConnectionStatus.NotInUniverse;

  return (
    <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-4">
      <div
        role="status"
        className={clsx(
          "pointer-events-auto relative flex max-w-sm flex-col items-center gap-3 px-12 py-4 text-center text-sm shadow-lg shadow-black",
          {
            "bg-neutral-800 text-neutral-200": isHint,
            "bg-amber-400 font-semibold text-neutral-950": !isHint,
          },
        )}
      >
        <p className="text-balance">{text}</p>

        {opener && !isHint && !connection.problem && (
          <button
            type="button"
            className="min-h-9 cursor-pointer bg-neutral-950 px-3 text-neutral-50 outline-offset-2 outline-neutral-950 hover:bg-neutral-800 focus-visible:outline-2 active:bg-neutral-700"
            onClick={() => {
              onBeforeOpenSharingPopover();
              opener.open(DESKTOP_COMPANION_LOCATION);
            }}
          >
            Verbindung prüfen
          </button>
        )}

        <button
          type="button"
          title="Schließen"
          onClick={onClose}
          className="absolute top-0 right-0 grid size-10 cursor-pointer place-items-center text-lg -outline-offset-2 outline-current hover:bg-black/20 focus-visible:outline-2 active:bg-black/30"
        >
          <FaXmark aria-hidden />
          <span className="sr-only">Schließen</span>
        </button>
      </div>
    </div>
  );
};
