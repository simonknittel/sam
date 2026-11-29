"use client";

import { RelativeDate } from "@/modules/common/components/RelativeDate";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  CapabilityId,
  PlayerVitalsValue,
  ShipStatusValue,
  StateCapabilityId,
  StatValue,
} from "@sam-monorepo/domain";
import { useFormatter } from "next-intl";
import type { ReactNode } from "react";
import {
  formatSeatName,
  formatVehicleClassName,
} from "../../utils/lineupLiveStatus";
import {
  formatLocomotion,
  STATUS_WITHOUT_VALUE_TEXTS,
  type StatusWithoutValue,
} from "./liveStatusTexts";

/** For a value that the game does not give, for example the altitude in space */
const NO_VALUE_TEXT = "–";

type Formatter = ReturnType<typeof useFormatter>;

const formatNumber = (
  format: Formatter,
  value: number,
  maximumFractionDigits: number,
) => format.number(value, { maximumFractionDigits });

const formatRatio = (format: Formatter, ratio: number) =>
  format.number(ratio, { style: "percent", maximumFractionDigits: 0 });

const formatStat = (format: Formatter, { current, maximum }: StatValue) =>
  `${formatNumber(format, current, 1)} / ${formatNumber(format, maximum, 1)}`;

/** The oxygen has the maximum 1, thus the ratio is easier to read */
const formatStatRatio = (format: Formatter, { current, maximum }: StatValue) =>
  maximum > 0 ? formatRatio(format, current / maximum) : NO_VALUE_TEXT;

interface Props {
  readonly vitals: CurrentStateView<CapabilityId.PlayerVitals>;
  readonly ship: CurrentStateView<CapabilityId.ShipStatus>;
  readonly now: Date;
}

/**
 * The values of the popover of the lineup status in the groups "Person" and
 * "Schiff", with the age and the game environment of each state. Without a
 * value, a group shows the reason. The group "Schiff" shows only while the
 * citizen sits in a powered ship.
 */
export const LineupLiveStatusDetails = ({ vitals, ship, now }: Props) => {
  // One reason for both states, for example without a grant
  if (
    vitals.state === null &&
    ship.state === null &&
    vitals.status === ship.status
  )
    return (
      <p className="text-neutral-400">
        {STATUS_WITHOUT_VALUE_TEXTS[vitals.status]}
      </p>
    );

  const vehicle = ship.state?.value.vehicle ?? null;

  return (
    <div className="flex flex-col gap-4">
      <StateGroup heading="Person" view={vitals} now={now}>
        {vitals.state && <PersonValues vitals={vitals.state.value} />}
      </StateGroup>

      {(ship.state === null || vehicle !== null) && (
        <StateGroup heading="Schiff" view={ship} now={now}>
          {vehicle && <ShipValues vehicle={vehicle} />}
        </StateGroup>
      )}
    </div>
  );
};

interface StateGroupProps {
  readonly heading: string;
  readonly view: CurrentStateView<StateCapabilityId>;
  readonly now: Date;
  readonly children: ReactNode;
}

const StateGroup = ({ heading, view, now, children }: StateGroupProps) => {
  return (
    <section className="flex flex-col gap-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h4 className="font-mono text-xs text-white/40 uppercase">{heading}</h4>

        {view.state && (
          <p className="text-xs text-neutral-500">
            {view.status === CurrentStateStatus.Stale && "Veraltet · "}
            <RelativeDate
              // A clock of the browser before the relay gives no age in the future
              date={
                new Date(Math.min(view.receivedAt.getTime(), now.getTime()))
              }
              now={now}
            />
            {" · "}
            {view.state.game_environment ?? "Unbekannte Umgebung"}
          </p>
        )}
      </div>

      {view.state === null ? (
        <StatusWithoutValueText status={view.status} />
      ) : (
        children
      )}
    </section>
  );
};

interface StatusWithoutValueTextProps {
  readonly status: StatusWithoutValue;
}

const StatusWithoutValueText = ({ status }: StatusWithoutValueTextProps) => (
  <p className="text-neutral-400">{STATUS_WITHOUT_VALUE_TEXTS[status]}</p>
);

interface ValueListProps {
  readonly children: ReactNode;
}

const ValueList = ({ children }: ValueListProps) => (
  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">{children}</dl>
);

interface ValueRowProps {
  readonly label: string;
  readonly children: ReactNode;
}

const ValueRow = ({ label, children }: ValueRowProps) => (
  <>
    <dt className="text-neutral-400">{label}</dt>
    <dd className="text-right break-words tabular-nums">{children}</dd>
  </>
);

interface PersonValuesProps {
  readonly vitals: PlayerVitalsValue;
}

const PersonValues = ({ vitals }: PersonValuesProps) => {
  const format = useFormatter();

  return (
    <ValueList>
      <ValueRow label="Gesundheit">
        {formatStat(format, vitals.health)}
      </ValueRow>
      <ValueRow label="Sauerstoff">
        {formatStatRatio(format, vitals.oxygen)}
      </ValueRow>
      <ValueRow label="Hunger">{formatStat(format, vitals.hunger)}</ValueRow>
      <ValueRow label="Durst">{formatStat(format, vitals.thirst)}</ValueRow>
      <ValueRow label="Körpertemperatur">
        {formatNumber(format, vitals.body_temperature, 1)} °C
      </ValueRow>
      <ValueRow label="Puls">
        {formatNumber(format, vitals.heart_rate, 0)} bpm
      </ValueRow>
      <ValueRow label="Schwerkraft">
        {formatNumber(format, vitals.gravity, 2)} g
      </ValueRow>
      {/* A ratio of the normal pressure */}
      <ValueRow label="Druck">{formatRatio(format, vitals.pressure)}</ValueRow>
      <ValueRow label="Fortbewegung">
        {formatLocomotion(vitals.locomotion)}
      </ValueRow>
      <ValueRow label="Sitz">
        {vitals.seat_name === null
          ? NO_VALUE_TEXT
          : formatSeatName(vitals.seat_name)}
      </ValueRow>
      <ValueRow label="Außentemperatur">
        {formatNumber(format, vitals.outside_temperature, 1)} °C
      </ValueRow>
      <ValueRow label="Atembare Luft">
        {vitals.has_breathable_air ? "Ja" : "Nein"}
      </ValueRow>
    </ValueList>
  );
};

interface ShipValuesProps {
  readonly vehicle: NonNullable<ShipStatusValue["vehicle"]>;
}

const ShipValues = ({ vehicle }: ShipValuesProps) => {
  const format = useFormatter();

  return (
    <ValueList>
      <ValueRow label="Modell">
        {formatVehicleClassName(vehicle.class_name)}
      </ValueRow>
      <ValueRow label="Geschwindigkeit">
        {formatNumber(format, vehicle.speed, 0)} m/s
      </ValueRow>
      <ValueRow label="Wasserstoff">
        {formatRatio(format, vehicle.hydrogen_fuel)}
      </ValueRow>
      <ValueRow label="Boost">
        {formatRatio(format, vehicle.boost_capacity)}
      </ValueRow>
      <ValueRow label="G-Kraft">
        {formatNumber(format, vehicle.g_load, 1)} g
      </ValueRow>
      <ValueRow label="Höhe über Grund">
        {vehicle.altitude_above_ground === null
          ? NO_VALUE_TEXT
          : `${formatNumber(format, vehicle.altitude_above_ground, 0)} m`}
      </ValueRow>
    </ValueList>
  );
};
