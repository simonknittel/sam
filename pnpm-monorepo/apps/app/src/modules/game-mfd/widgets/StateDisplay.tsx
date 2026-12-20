"use client";

import {
  CurrentStateStatus,
  type StateOfCapability,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  DashboardWidgetSize,
  StateCapabilityId,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { HudDisplay } from "../components/hud/HudDisplay";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { NO_VALUE_TEXT } from "../utils/formatHudNumber";

/** A smaller display has no space for a text like "NO VEHICLE" */
const MINIMUM_CELLS_FOR_TEXT = 12;

const MILLISECONDS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;

interface Props<Id extends StateCapabilityId, Data> {
  readonly capabilityId: Id;
  readonly title: string;
  /** False: only without data, because the data tells what it is */
  readonly hasTitle?: boolean;
  /** Null: the game does not give the data */
  readonly select: (state: StateOfCapability<Id>) => Data | null;
  readonly emptyText: string;
  readonly designSize: DashboardWidgetSize;
  readonly children: (data: Data) => ReactNode;
}

/**
 * The frame of a part of one state, with all cases without a live value: the
 * value loads, the game gives none, or the value is old.
 */
export const StateDisplay = <Id extends StateCapabilityId, Data>({
  capabilityId,
  title,
  hasTitle = true,
  select,
  emptyText,
  designSize,
  children,
}: Props<Id, Data>) => {
  const { getState, now } = useDashboardRuntime();
  const view = getState(capabilityId);

  const data = view.state === null ? null : select(view.state);
  const hasSpaceForText =
    designSize.width * designSize.height >= MINIMUM_CELLS_FOR_TEXT;

  const getEmptyText = () => {
    if (data !== null) return null;
    if (!hasSpaceForText) return NO_VALUE_TEXT;
    if (view.status === CurrentStateStatus.Loading) return "LOADING";
    return view.state === null ? "NO DATA" : emptyText;
  };

  return (
    <HudDisplay
      title={hasTitle || data === null ? title : null}
      emptyText={getEmptyText()}
      ageText={
        view.status === CurrentStateStatus.Stale
          ? formatAge(now.getTime() - view.receivedAt.getTime())
          : null
      }
    >
      {data !== null && children(data)}
    </HudDisplay>
  );
};

/** For example "45 S" or "3 MIN" */
const formatAge = (milliseconds: number) => {
  const seconds = Math.round(milliseconds / MILLISECONDS_PER_SECOND);

  return seconds < SECONDS_PER_MINUTE
    ? `${seconds} S`
    : `${Math.floor(seconds / SECONDS_PER_MINUTE)} MIN`;
};
