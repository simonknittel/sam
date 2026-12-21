"use client";

import { useSharingPopoverOpener } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverProvider";
import { DESKTOP_COMPANION_LOCATION } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { ConsumerProblem } from "@/modules/remote-control-program/consumer/consumerProblem";
import { SESSION_EXPIRED_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import clsx from "clsx";
import { GameConnectionStatus } from "../../runtime/gameConnectionStatus";
import type { LiveDashboardRuntime } from "../../runtime/useLiveDashboardRuntime";

const PROBLEM_TEXTS: Readonly<Record<ConsumerProblem, string>> = {
  [ConsumerProblem.RequestFailed]:
    "SAM ist gerade nicht erreichbar. Es wird gleich erneut versucht.",
  [ConsumerProblem.TooManyConsumers]:
    "Game MFD ist in zu vielen Tabs geöffnet. Hier kommen neue Daten deshalb nur etwa einmal pro Minute an.",
  [ConsumerProblem.Forbidden]:
    "Du kannst die Live-Daten gerade nicht sehen. Entweder fehlt dir eine Berechtigung, oder das Remote Control Program ist derzeit abgeschaltet.",
  [ConsumerProblem.SessionExpired]: SESSION_EXPIRED_TEXT,
};

const MILLISECONDS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;

const formatDuration = (milliseconds: number) => {
  const seconds = Math.round(milliseconds / MILLISECONDS_PER_SECOND);
  if (seconds < 2 * SECONDS_PER_MINUTE) return `${seconds} Sekunden`;

  return `${Math.floor(seconds / SECONDS_PER_MINUTE)} Minuten`;
};

const getConnectionText = ({
  newestValueAt,
  runtime,
}: LiveDashboardRuntime) => {
  const { status } = runtime;
  switch (status) {
    case GameConnectionStatus.Loading:
    case GameConnectionStatus.Live:
      return null;
    case GameConnectionStatus.NotInUniverse:
      return "Sobald du im Spiel bist, siehst du hier deine Daten.";
    case GameConnectionStatus.NoData:
      return "Es kommen noch keine Daten aus dem Spiel an.";
    case GameConnectionStatus.Stale:
      return newestValueAt
        ? `Seit ${formatDuration(runtime.now.getTime() - newestValueAt.getTime())} keine neuen Daten aus dem Spiel.`
        : "Es kommen keine neuen Daten aus dem Spiel an.";
    default:
      throw new Error(`Unknown status: ${status satisfies never}`);
  }
};

/** Null while the data arrives */
export const getBannerText = (connection: LiveDashboardRuntime) =>
  connection.problem
    ? PROBLEM_TEXTS[connection.problem]
    : getConnectionText(connection);

interface Props {
  readonly connection: LiveDashboardRuntime;
  /** The sharing popover is below a view in fullscreen */
  readonly onBeforeOpenSharingPopover: () => void;
}

/**
 * The one message above the dashboard while no live data arrives. The panel
 * gets smaller for it, thus it covers no key and no warning.
 */
export const ConnectionBanner = ({
  connection,
  onBeforeOpenSharingPopover,
}: Props) => {
  const opener = useSharingPopoverOpener();

  const text = getBannerText(connection);
  if (text === null) return null;

  // The main menu is not a problem
  const isHint =
    !connection.problem &&
    connection.runtime.status === GameConnectionStatus.NotInUniverse;

  return (
    <div
      role="status"
      className={clsx(
        "flex min-h-13 flex-none items-center justify-center gap-3 px-4 py-2 text-sm",
        {
          "bg-neutral-800 text-neutral-200": isHint,
          "bg-amber-400 font-semibold text-neutral-950": !isHint,
        },
      )}
    >
      <p>{text}</p>

      {opener && !isHint && !connection.problem && (
        <button
          type="button"
          className="min-h-9 shrink-0 cursor-pointer bg-neutral-950 px-3 text-neutral-50 outline-offset-2 outline-neutral-950 hover:bg-neutral-800 focus-visible:outline-2 active:bg-neutral-700"
          onClick={() => {
            onBeforeOpenSharingPopover();
            opener.open(DESKTOP_COMPANION_LOCATION);
          }}
        >
          Verbindung prüfen
        </button>
      )}
    </div>
  );
};
