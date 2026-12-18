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
  STATE_CAPABILITY_IDS,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { useMemo, type ComponentProps, type ReactNode } from "react";
import { formatTimeWithSeconds } from "../utils/formatTimeWithSeconds";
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
 * live: each field with its path
 */
export const StateDataSection = ({ ownerCitizenId }: Props) => {
  const ownerCitizenIds = useMemo(() => [ownerCitizenId], [ownerCitizenId]);
  const { getState, now, problem } = useCurrentStates(
    ownerCitizenIds,
    STATE_CAPABILITY_IDS,
    createInspectorProcedure,
  );

  return (
    <Tile
      heading="Daten"
      subheading="Live aus der Game Telemetry"
      childrenClassName="flex flex-col gap-6"
    >
      {problem && (
        <Note
          type={PROBLEM_NOTE_TYPES[problem]}
          message={PROBLEM_TEXTS[problem]}
        />
      )}

      {STATE_CAPABILITY_IDS.map((capabilityId) => (
        <StateBlock
          key={capabilityId}
          capabilityId={capabilityId}
          view={getState(ownerCitizenId, capabilityId)}
          now={now}
        />
      ))}
    </Tile>
  );
};

interface StateBlockProps {
  readonly capabilityId: StateCapabilityId;
  readonly view: CurrentStateView<StateCapabilityId>;
  /** The time of SAM */
  readonly now: Date;
}

const StateBlock = ({ capabilityId, view, now }: StateBlockProps) => {
  return (
    <section className="flex flex-col gap-2 border-t border-white/10 pt-4 first-of-type:border-t-0 first-of-type:pt-0">
      <h3 className="flex flex-wrap items-baseline gap-x-3 font-bold">
        {CAPABILITY_LABELS[capabilityId]}
        <span className="font-mono text-sm font-normal text-neutral-500">
          {capabilityId}
        </span>
      </h3>

      <StateBlockContent view={view} now={now} />
    </section>
  );
};

interface StateBlockContentProps {
  readonly view: CurrentStateView<StateCapabilityId>;
  readonly now: Date;
}

const StateBlockContent = ({ view, now }: StateBlockContentProps) => {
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

      return (
        <>
          <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
            <MetaItem label="Beobachtet">
              {formatTimeWithSeconds(new Date(state.observed_at))}
            </MetaItem>
            <MetaItem label="Empfangen">
              <RelativeDate
                date={view.receivedAt}
                now={now}
                variant={RelativeDateVariant.Age}
              />
            </MetaItem>
            <MetaItem label="Environment">
              {state.game_environment ?? "Unbekannt"}
            </MetaItem>
            <MetaItem label="Build">{state.game_build ?? "Unbekannt"}</MetaItem>
            {view.status === CurrentStateStatus.Stale && (
              <MetaItem label="Status">
                <span className="text-yellow-500">Veraltet</span>
              </MetaItem>
            )}
          </dl>

          <StateValueTable
            capabilityId={state.capability_id}
            value={state.value}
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
