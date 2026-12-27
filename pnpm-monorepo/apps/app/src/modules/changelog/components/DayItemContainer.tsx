"use client";

import { SmallBadge } from "@/modules/common/components/SmallBadge";
import {
  UnreadEdge,
  UnreadEdgeWidth,
} from "@/modules/common/components/UnreadEdge";
import { NewMarkerButton } from "@/modules/read-markers/components/NewMarkerButton";
import { useMarkAsRead } from "@/modules/read-markers/hooks/useMarkAsRead";
import { ReadMarkerSubject } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useRef, type ReactNode } from "react";

interface Props {
  readonly entryKey: string;
  /** Untracked entries never carry a "Neu" indicator */
  readonly isTracked: boolean;
  /** Never for an entry that the viewer cannot read */
  readonly isUnseenOnServer: boolean;
  readonly isRedacted?: boolean;
  readonly title: string;
  /** The kind and the apps of the entry */
  readonly labels?: readonly string[];
  readonly children: ReactNode;
}

export const DayItemContainer = ({
  entryKey,
  isTracked,
  isUnseenOnServer,
  isRedacted = false,
  title,
  labels,
  children,
}: Props) => {
  const { isNew, markAsRead } = useMarkAsRead(
    ReadMarkerSubject.ChangelogEntry,
    entryKey,
    isTracked && isUnseenOnServer,
  );
  /** The entry has no link, thus its title takes the focus of the marker */
  const titleRef = useRef<HTMLElement>(null);

  const handleNewMarkerClick = () => {
    titleRef.current?.focus();
    markAsRead();
  };

  return (
    <li
      id={entryKey}
      className={clsx("relative scroll-mt-16 pl-5 lg:scroll-mt-32", {
        "border-l-2 border-neutral-800/80 py-3 pr-3": isRedacted,
        "border-l border-l-transparent": !isRedacted && isNew,
        "border-l border-l-neutral-800/80": !isRedacted && !isNew,
      })}
    >
      {isNew && <UnreadEdge width={UnreadEdgeWidth.Thin} />}

      <div className="flex items-center gap-2">
        <strong
          ref={titleRef}
          tabIndex={-1}
          className="block font-mono font-bold uppercase outline-hidden"
        >
          {title}
        </strong>

        {isNew && (
          <NewMarkerButton
            onClick={handleNewMarkerClick}
            className="flex-none"
          />
        )}
      </div>

      {labels && labels.length > 0 && (
        <div className="mt-1 flex flex-wrap gap-1">
          {labels.map((label) => (
            <SmallBadge key={label} value={label} />
          ))}
        </div>
      )}

      <div className="mt-1 flex flex-col gap-2">{children}</div>
    </li>
  );
};
