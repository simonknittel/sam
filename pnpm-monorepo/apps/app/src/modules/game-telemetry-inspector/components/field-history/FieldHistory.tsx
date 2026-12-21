"use client";

import { BreakableName } from "@/modules/common/components/BreakableName";
import { QueryErrorNote } from "@/modules/remote-control-program/components/QueryErrorNote";
import { api, type RouterOutputs } from "@/trpc/react";
import {
  FieldHistoryRange,
  getStateFieldDefinition,
  isGraphFieldKind,
  listFieldHistoryRanges,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { keepPreviousData } from "@tanstack/react-query";
import clsx from "clsx";
import dynamic from "next/dynamic";
import { FieldHistoryList } from "./FieldHistoryList";
import { FieldHistoryRangeButtons } from "./FieldHistoryRangeButtons";

/** The graph library loads only for the first graph */
const FieldHistoryChart = dynamic(
  () => import("./FieldHistoryChart").then((mod) => mod.FieldHistoryChart),
  { ssr: false, loading: () => <LoadingText /> },
);

/**
 * The history grows while the popover is open. One pixel of the graph of a
 * longer range is more than 2 minutes.
 */
const REFRESH_INTERVALS_MILLISECONDS: Readonly<
  Record<FieldHistoryRange, number>
> = {
  [FieldHistoryRange.OneHour]: 5_000,
  [FieldHistoryRange.EightHours]: 5_000,
  [FieldHistoryRange.OneDay]: 60_000,
  [FieldHistoryRange.SevenDays]: 60_000,
};

/** A viewer can read these ranges also without a history grant */
const RANGES_WITHOUT_OLDER_ACCESS = listFieldHistoryRanges(false);

/** One field of a state of one citizen */
export interface HistoryField {
  readonly ownerCitizenId: string;
  readonly capabilityId: StateCapabilityId;
  readonly fieldPath: string;
  /** The game environment of the current value. A different one has its own history. */
  readonly gameEnvironment: string | null;
}

interface Props {
  readonly field: HistoryField;
  readonly range: FieldHistoryRange;
  readonly onRangeChange: (range: FieldHistoryRange) => void;
}

/** The history of one field: a graph for a number, else the changes */
export const FieldHistory = ({ field, range, onRangeChange }: Props) => {
  const query = api.gameTelemetryInspector.readFieldHistory.useQuery(
    {
      field: {
        owner_citizen_id: field.ownerCitizenId,
        capability_id: field.capabilityId,
        field_path: field.fieldPath,
        game_environment: field.gameEnvironment,
      },
      range,
    },
    {
      retry: false,
      refetchInterval: REFRESH_INTERVALS_MILLISECONDS[range],
      // A new range keeps the old graph until its data is there
      placeholderData: keepPreviousData,
    },
  );

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="font-mono wrap-break-word text-neutral-400">
        <BreakableName name={field.fieldPath} />
      </p>

      {/* The history tells which ranges the viewer can read. Until then, the buttons only keep their space. */}
      <div className={clsx(query.isPending && "invisible")}>
        <FieldHistoryRangeButtons
          ranges={
            query.isPending
              ? Object.values(FieldHistoryRange)
              : (query.data?.ranges ?? RANGES_WITHOUT_OLDER_ACCESS)
          }
          value={
            query.data && !query.isPlaceholderData ? query.data.range : range
          }
          onChange={onRangeChange}
        />
      </div>

      {/* The same height for each content, thus the popover does not move */}
      <div
        className={clsx(
          "h-48 transition-opacity motion-reduce:transition-none",
          query.isPlaceholderData && "opacity-50",
        )}
      >
        {query.isPending && <LoadingText />}

        {/* A failed refresh keeps the last history, the next one tries again */}
        {query.isError && !query.data && (
          <QueryErrorNote
            error={query.error}
            fallbackText="Der Verlauf konnte nicht geladen werden."
            onRetry={() => void query.refetch()}
          />
        )}

        {query.data && (
          <FieldHistoryContent field={field} history={query.data} />
        )}
      </div>
    </div>
  );
};

const LoadingText = () => (
  <p className="animate-pulse text-neutral-500 motion-reduce:animate-none">
    Wird geladen …
  </p>
);

interface FieldHistoryContentProps {
  readonly field: HistoryField;
  readonly history: RouterOutputs["gameTelemetryInspector"]["readFieldHistory"];
}

const FieldHistoryContent = ({ field, history }: FieldHistoryContentProps) => {
  if (history.steps.length === 0)
    return <p className="text-neutral-500">Keine Daten in diesem Zeitraum</p>;

  const definition = getStateFieldDefinition(
    field.capabilityId,
    field.fieldPath,
  );
  return definition && isGraphFieldKind(definition.kind) ? (
    <FieldHistoryChart history={history} title={field.fieldPath} />
  ) : (
    <FieldHistoryList
      capabilityId={field.capabilityId}
      fieldPath={field.fieldPath}
      history={history}
    />
  );
};
