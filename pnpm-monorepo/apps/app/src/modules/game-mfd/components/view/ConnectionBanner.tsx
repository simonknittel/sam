"use client";

import { useSharingPopoverOpener } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverProvider";
import { DESKTOP_COMPANION_LOCATION } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { ConsumerProblem } from "@/modules/remote-control-program/consumer/consumerProblem";
import { SESSION_EXPIRED_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import {
  GameConnectionStatus,
  type LiveDashboardRuntime,
} from "../../runtime/useLiveDashboardRuntime";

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
  status,
  newestValueAt,
  runtime,
}: LiveDashboardRuntime) => {
  switch (status) {
    case GameConnectionStatus.Loading:
    case GameConnectionStatus.Live:
      return null;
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

interface Props {
  readonly connection: LiveDashboardRuntime;
  /** The sharing popover is below a view in fullscreen */
  readonly onBeforeOpenSharingPopover: () => void;
}

/** The one message above the dashboard while no live data arrives */
export const ConnectionBanner = ({
  connection,
  onBeforeOpenSharingPopover,
}: Props) => {
  const opener = useSharingPopoverOpener();

  const connectionText = getConnectionText(connection);
  const text = connection.problem
    ? PROBLEM_TEXTS[connection.problem]
    : connectionText;
  if (text === null) return null;

  return (
    <div
      role="status"
      className="absolute top-3 left-1/2 z-10 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 bg-amber-400 py-2 pr-2 pl-4 text-sm font-semibold text-neutral-950"
    >
      <p>{text}</p>

      {opener && !connection.problem && (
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
