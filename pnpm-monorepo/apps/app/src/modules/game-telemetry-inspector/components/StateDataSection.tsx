"use client";

import Note from "@/modules/common/components/Note";
import {
  RelativeDate,
  RelativeDateVariant,
} from "@/modules/common/components/RelativeDate";
import { Tile } from "@/modules/common/components/Tile";
import { CAPABILITY_LABELS } from "@/modules/remote-control-program/components/sharing-popover/catalogTexts";
import { ConsumerProblem } from "@/modules/remote-control-program/consumer/consumerProblem";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  TrpcClient,
  WatchCurrentStatesProcedure,
} from "@/modules/remote-control-program/consumer/CurrentStatesConsumer";
import { useCurrentStates } from "@/modules/remote-control-program/consumer/useCurrentStates";
import { SESSION_EXPIRED_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import {
  DEFAULT_FIELD_HISTORY_RANGE,
  STATE_CAPABILITY_IDS,
  type FieldHistoryRange,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { formatTimeWithSeconds } from "../utils/formatTimeWithSeconds";
import {
  getStateSectionId,
  INSPECTOR_SECTION_IDS,
} from "../utils/inspectorSections";
import { getValueSeverities } from "../utils/valueSeverities";
import { StateValueTable } from "./StateValueTable";

const PROBLEM_TEXTS: Readonly<Record<ConsumerProblem, string>> = {
  [ConsumerProblem.RequestFailed]:
    "Die Live-Daten konnten nicht geladen werden. Es wird gleich erneut versucht.",
  [ConsumerProblem.TooManyConsumers]:
    "Der Game Telemetry Inspector ist in zu vielen Tabs geöffnet. In diesem Tab erscheinen neue Daten deshalb nur etwa einmal pro Minute. Schließe am besten ein paar Tabs.",
  [ConsumerProblem.Forbidden]:
    "Du kannst die Live-Daten gerade nicht sehen. Entweder fehlt dir eine Berechtigung, oder das Remote Control Program ist derzeit abgeschaltet.",
  [ConsumerProblem.SessionExpired]: SESSION_EXPIRED_TEXT,
};

const PROBLEM_NOTE_TYPES: Readonly<
  Record<ConsumerProblem, NonNullable<ComponentProps<typeof Note>["type"]>>
> = {
  [ConsumerProblem.RequestFailed]: "warning",
  [ConsumerProblem.TooManyConsumers]: "warning",
  [ConsumerProblem.Forbidden]: "error",
  [ConsumerProblem.SessionExpired]: "error",
};

const createInspectorProcedure =
  (client: TrpcClient): WatchCurrentStatesProcedure =>
  (input, options) =>
    client.gameTelemetryInspector.watchCurrentStates.mutate(input, options);

interface Props {
  readonly ownerCitizenId: string;
}

/**
 * The current value of each state of the Game Telemetry of the citizen,
 * live: each field with its path and its history
 */
export const StateDataSection = ({ ownerCitizenId }: Props) => {
  const ownerCitizenIds = useMemo(() => [ownerCitizenId], [ownerCitizenId]);
  /** The same range for all fields, thus a user selects it only one time */
  const [historyRange, setHistoryRange] = useState(DEFAULT_FIELD_HISTORY_RANGE);
  const { getState, now, problem } = useCurrentStates(
    ownerCitizenIds,
    STATE_CAPABILITY_IDS,
    createInspectorProcedure,
  );

  const views = STATE_CAPABILITY_IDS.map((capabilityId) => ({
    capabilityId,
    view: getState(ownerCitizenId, capabilityId),
  }));
  const newestView = getNewestView(views.map(({ view }) => view));

  return (
    <Tile
      id={INSPECTOR_SECTION_IDS.data}
      heading="Daten"
      childrenClassName="flex flex-col gap-6"
    >
      {problem && (
        <Note
          type={PROBLEM_NOTE_TYPES[problem]}
          message={PROBLEM_TEXTS[problem]}
        />
      )}

      {newestView && <SharedMeta view={newestView} now={now} />}

      {views.map(({ capabilityId, view }) => (
        <StateBlock
          key={capabilityId}
          ownerCitizenId={ownerCitizenId}
          capabilityId={capabilityId}
          view={view}
          newestView={newestView}
          historyRange={historyRange}
          onHistoryRangeChange={setHistoryRange}
        />
      ))}
    </Tile>
  );
};

type ViewWithState = Extract<
  CurrentStateView<StateCapabilityId>,
  { readonly status: CurrentStateStatus.Current | CurrentStateStatus.Stale }
>;

const hasState = (
  view: CurrentStateView<StateCapabilityId>,
): view is ViewWithState =>
  view.status === CurrentStateStatus.Current ||
  view.status === CurrentStateStatus.Stale;

/** The view with the newest observation. Its frame gives the shared line. */
const getNewestView = (views: readonly CurrentStateView<StateCapabilityId>[]) =>
  views
    .filter(hasState)
    .reduce<ViewWithState | null>(
      (newest, view) =>
        !newest ||
        new Date(view.state.observed_at) > new Date(newest.state.observed_at)
          ? view
          : newest,
      null,
    );

/** A stale value has no color, like in the lineup */
const NO_SEVERITIES: ReadonlyMap<string, never> = new Map<string, never>();

/** States from one frame differ in their time by a few milliseconds */
const SAME_FRAME_MILLISECONDS = 1_000;

interface SharedMetaProps {
  readonly view: ViewWithState;
  /** The time of SAM */
  readonly now: Date;
}

/** The line of the newest frame. All states of one frame share it. */
const SharedMeta = ({ view, now }: SharedMetaProps) => (
  <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
    <MetaItem label="Beobachtet">
      {formatTimeWithSeconds(new Date(view.state.observed_at))}
    </MetaItem>
    <MetaItem label="Empfangen">
      <RelativeDate
        date={view.receivedAt}
        now={now}
        variant={RelativeDateVariant.Age}
      />
    </MetaItem>
    <MetaItem label="Environment">
      {view.state.game_environment ?? "Unbekannt"}
    </MetaItem>
    <MetaItem label="Build">{view.state.game_build ?? "Unbekannt"}</MetaItem>
  </dl>
);

interface StateBlockContentProps {
  readonly ownerCitizenId: string;
  readonly view: CurrentStateView<StateCapabilityId>;
  readonly newestView: ViewWithState | null;
  readonly historyRange: FieldHistoryRange;
  readonly onHistoryRangeChange: (range: FieldHistoryRange) => void;
}

interface StateBlockProps extends StateBlockContentProps {
  readonly capabilityId: StateCapabilityId;
}

const StateBlock = ({ capabilityId, ...contentProps }: StateBlockProps) => {
  return (
    <section
      id={getStateSectionId(capabilityId)}
      className="flex scroll-mt-16 flex-col gap-2 border-t border-white/10 pt-4 lg:scroll-mt-32"
    >
      <h3 className="flex flex-wrap items-baseline gap-x-3 font-bold">
        {CAPABILITY_LABELS[capabilityId]}
        <span className="font-mono text-sm font-normal text-neutral-500">
          {capabilityId}
        </span>
      </h3>

      <StateBlockContent {...contentProps} />
    </section>
  );
};

const StateBlockContent = ({
  ownerCitizenId,
  view,
  newestView,
  historyRange,
  onHistoryRangeChange,
}: StateBlockContentProps) => {
  switch (view.status) {
    case CurrentStateStatus.Loading:
      return (
        <p className="animate-pulse text-sm text-neutral-500">Wird geladen …</p>
      );

    case CurrentStateStatus.NotShared:
      return (
        <p className="text-sm text-neutral-500">Nicht für dich freigegeben</p>
      );

    case CurrentStateStatus.Unavailable:
    case CurrentStateStatus.NoValue:
      return <p className="text-sm text-neutral-500">Keine Live-Daten</p>;

    case CurrentStateStatus.Stale:
    case CurrentStateStatus.Current: {
      const { state } = view;
      const isOlder =
        newestView !== null &&
        new Date(newestView.state.observed_at).getTime() -
          new Date(state.observed_at).getTime() >
          SAME_FRAME_MILLISECONDS;
      const isOtherEnvironment =
        newestView !== null &&
        state.game_environment !== newestView.state.game_environment;
      const isOtherBuild =
        newestView !== null && state.game_build !== newestView.state.game_build;
      const isStale = view.status === CurrentStateStatus.Stale;

      return (
        <>
          {/* Only what differs from the shared line */}
          {(isOlder || isOtherEnvironment || isOtherBuild || isStale) && (
            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
              {isOlder && (
                <MetaItem label="Beobachtet">
                  {formatTimeWithSeconds(new Date(state.observed_at))}
                </MetaItem>
              )}
              {isOtherEnvironment && (
                <MetaItem label="Environment">
                  {state.game_environment ?? "Unbekannt"}
                </MetaItem>
              )}
              {isOtherBuild && (
                <MetaItem label="Build">
                  {state.game_build ?? "Unbekannt"}
                </MetaItem>
              )}
              {isStale && (
                <MetaItem label="Status">
                  <span className="text-yellow-500">Veraltet</span>
                </MetaItem>
              )}
            </dl>
          )}

          <StateValueTable
            ownerCitizenId={ownerCitizenId}
            capabilityId={state.capability_id}
            gameEnvironment={state.game_environment}
            value={state.value}
            severities={isStale ? NO_SEVERITIES : getValueSeverities(state)}
            historyRange={historyRange}
            onHistoryRangeChange={onHistoryRangeChange}
          />
        </>
      );
    }

    default:
      throw new Error(`Unknown current state status: ${view satisfies never}`);
  }
};

interface MetaItemProps {
  readonly label: string;
  readonly children: ReactNode;
}

const MetaItem = ({ label, children }: MetaItemProps) => (
  <div className="flex gap-1">
    <dt>{label}:</dt>
    <dd className="text-neutral-300">{children}</dd>
  </div>
);
