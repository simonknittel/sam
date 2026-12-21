"use client";

import clsx from "clsx";
import type { ReactNode } from "react";
import { HudEmptyText } from "../../components/hud/HudDisplay";
import type { DashboardGroupEntry } from "../../runtime/DashboardGroupsContext";
import { DashboardRuntimeProvider } from "../../runtime/DashboardRuntimeContext";
import { GameConnectionStatus } from "../../runtime/gameConnectionStatus";

/** A place of a group widget: one citizen, or the ALL keys */
export type GroupSlotItem =
  | { readonly isAll: false; readonly entry: DashboardGroupEntry }
  | {
      readonly isAll: true;
      /** The listed citizens, also without access */
      readonly entries: readonly DashboardGroupEntry[];
    };

interface StatusMark {
  readonly className: string;
  readonly text: string;
}

const STATUS_MARKS: Readonly<Record<GameConnectionStatus, StatusMark>> = {
  [GameConnectionStatus.Live]: { className: "bg-(--hud-safe)", text: "LIVE" },
  [GameConnectionStatus.NotInUniverse]: {
    className: "bg-(--hud-caution)",
    text: "NOT IN THE UNIVERSE",
  },
  [GameConnectionStatus.Stale]: {
    className: "bg-(--hud-dim)",
    text: "OLD DATA",
  },
  [GameConnectionStatus.Loading]: {
    className: "border border-(--hud-dim)",
    text: "LOADING",
  },
  [GameConnectionStatus.NoData]: {
    className: "border border-(--hud-dim)",
    text: "NO DATA",
  },
};

interface GroupNameProps {
  readonly item: GroupSlotItem;
  /** The name stands vertically, from the bottom to the top */
  readonly isVertical?: boolean;
  readonly className?: string;
}

/** The handle of the citizen, or ALL */
export const getGroupSlotName = (item: GroupSlotItem) =>
  item.isAll ? "ALL" : (item.entry.citizen.handle ?? "UNKNOWN");

/** The handle of the citizen with the status of the game, or ALL */
export const GroupName = ({
  item,
  isVertical = false,
  className,
}: GroupNameProps) => {
  if (item.isAll)
    return (
      <span
        className={clsx(
          "font-semibold tracking-wider text-(--hud-accent)",
          { "rotate-180 [writing-mode:vertical-rl]": isVertical },
          className,
        )}
      >
        ALL
      </span>
    );

  const { runtime } = item.entry;
  const name = getGroupSlotName(item);
  const mark = runtime && STATUS_MARKS[runtime.status];

  return (
    <span
      className={clsx(
        "flex min-h-0 min-w-0 items-center gap-1.5 font-semibold tracking-wide",
        { "flex-col-reverse": isVertical },
        className,
      )}
      title={mark ? `${name}: ${mark.text}` : `${name}: NO ACCESS`}
    >
      {mark && (
        <span
          className={clsx("size-1.5 shrink-0 rounded-full", mark.className)}
        />
      )}
      <span
        className={clsx("min-h-0 min-w-0 truncate uppercase", {
          "rotate-180 [writing-mode:vertical-rl]": isVertical,
          "text-(--hud-dim)": !runtime,
        })}
      >
        {name}
      </span>
      <span className="sr-only">{mark ? mark.text : "NO ACCESS"}</span>
    </span>
  );
};

interface GroupEntryRuntimeProps {
  readonly item: GroupSlotItem;
  readonly children: ReactNode;
}

/**
 * The cells of a citizen read the data of the citizen and send the actions to
 * the citizen. The ALL keys keep the own runtime.
 */
export const GroupEntryRuntime = ({
  item,
  children,
}: GroupEntryRuntimeProps) =>
  !item.isAll && item.entry.runtime ? (
    <DashboardRuntimeProvider value={item.entry.runtime}>
      {children}
    </DashboardRuntimeProvider>
  ) : (
    children
  );

export const isGroupSlotStale = (item: GroupSlotItem) =>
  !item.isAll && item.entry.runtime?.status === GameConnectionStatus.Stale;

export const hasGroupSlotAccess = (item: GroupSlotItem) =>
  item.isAll || item.entry.runtime !== null;

interface GroupNoAccessProps {
  readonly className?: string;
}

/** The place of the cells of a selected citizen without a grant for the viewer */
export const GroupNoAccess = ({ className }: GroupNoAccessProps) => (
  <HudEmptyText className={clsx("text-xs", className)}>NO ACCESS</HudEmptyText>
);
