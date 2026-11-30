"use client";

import { RelativeDate } from "@/modules/common/components/RelativeDate";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  CapabilityId,
  PlayerVitalsValue,
  StateCapabilityId,
  StatValue,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useFormatter } from "next-intl";
import type { ReactNode } from "react";
import {
  getCountermeasureSeverities,
  getVitalSeverities,
  HEART_RATE_DECIMALS,
  STAT_DECIMALS,
  type LiveStatusSeverity,
  type ShipVehicle,
} from "../../utils/lineupLiveStatus";
import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "./liveStatusSeverityClassNames";
import {
  formatLocomotion,
  formatMasterMode,
  LIVE_STATUS_FIELD_LABELS,
  LiveStatusField,
  NO_VEHICLE_TEXT,
  STATUS_WITHOUT_VALUE_TEXTS,
  VALUE_SEVERITY_TEXTS,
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
  `${formatNumber(format, current, STAT_DECIMALS)} / ${formatNumber(format, maximum, STAT_DECIMALS)}`;

/** The oxygen has the maximum 1, thus the ratio is easier to read */
const formatStatRatio = (format: Formatter, { current, maximum }: StatValue) =>
  maximum > 0 ? formatRatio(format, current / maximum) : NO_VALUE_TEXT;

interface Props {
  readonly vitals: CurrentStateView<CapabilityId.PlayerVitals>;
  readonly ship: CurrentStateView<CapabilityId.ShipStatus>;
  readonly now: Date;
}

/** A state with a value, for the footer */
type ViewWithValue = Extract<
  CurrentStateView<StateCapabilityId>,
  { readonly receivedAt: Date }
>;

/**
 * The values of the popover of the lineup status in the groups "Person" and
 * "Schiff". Without a value, a group shows the reason. The values with
 * limits have the color of their severity. The footer shows the game
 * environment and the age of the oldest state of the groups with values.
 */
export const LineupLiveStatusDetails = ({ vitals, ship, now }: Props) => {
  const vehicle = ship.state?.value.vehicle ?? null;
  const viewsWithValues: ViewWithValue[] = [
    ...(vitals.state === null ? [] : [vitals]),
    ...(ship.state === null || vehicle === null ? [] : [ship]),
  ];

  return (
    // The groups show next to each other when the popover has the space, for example not on a phone
    <div className="@container w-[34rem] max-w-[calc(100vw-4rem)]">
      <div className="grid gap-4 @lg:grid-cols-2 @lg:gap-6">
        <StateGroup heading="Person" view={vitals}>
          {vitals.state ? (
            <PersonValues
              vitals={vitals.state.value}
              isStale={vitals.status === CurrentStateStatus.Stale}
            />
          ) : (
            <ReasonText>{STATUS_WITHOUT_VALUE_TEXTS[vitals.status]}</ReasonText>
          )}
        </StateGroup>

        <StateGroup heading="Schiff" view={ship}>
          {vehicle ? (
            <ShipValues
              vehicle={vehicle}
              isStale={ship.status === CurrentStateStatus.Stale}
            />
          ) : (
            <ReasonText>{getShipReason(ship)}</ReasonText>
          )}
        </StateGroup>
      </div>

      {viewsWithValues.length > 0 && (
        <StatesFooter views={viewsWithValues} now={now} />
      )}
    </div>
  );
};

/** Why the group "Schiff" has no values */
const getShipReason = (ship: CurrentStateView<CapabilityId.ShipStatus>) => {
  switch (ship.status) {
    case CurrentStateStatus.Loading:
    case CurrentStateStatus.Unavailable:
      return STATUS_WITHOUT_VALUE_TEXTS[ship.status];

    // The lineup does not tell a missing grant from a missing value or a missing vehicle
    case CurrentStateStatus.NotShared:
    case CurrentStateStatus.NoValue:
    case CurrentStateStatus.Stale:
    case CurrentStateStatus.Current:
      return NO_VEHICLE_TEXT;

    default:
      throw new Error(`Unknown state status: ${ship satisfies never}`);
  }
};

interface StateGroupProps {
  readonly heading: string;
  readonly view: CurrentStateView<StateCapabilityId>;
  readonly children: ReactNode;
}

const StateGroup = ({ heading, view, children }: StateGroupProps) => {
  return (
    <section
      className={clsx("flex flex-col gap-1", {
        // The values of a stale state are grey, like the icons
        "text-neutral-500": view.status === CurrentStateStatus.Stale,
      })}
    >
      <h4 className="font-mono text-xs text-white/40 uppercase">{heading}</h4>
      {children}
    </section>
  );
};

interface StatesFooterProps {
  /** At least one state */
  readonly views: readonly ViewWithValue[];
  readonly now: Date;
}

/** The offset of the clock is an estimate: an arrival after `now` gives the age 0 */
const getAgeStart = (receivedAt: Date, now: Date) =>
  receivedAt < now ? receivedAt : now;

/** The game environment once, and the age of the oldest state */
const StatesFooter = ({ views, now }: StatesFooterProps) => {
  const environments = [
    ...new Set(
      views.map(({ state }) => state.game_environment ?? "Unbekannte Umgebung"),
    ),
  ];
  const oldest = views.reduce((older, view) =>
    view.receivedAt < older.receivedAt ? view : older,
  );

  return (
    <footer className="mt-4 flex flex-wrap justify-between gap-x-3 border-t border-white/10 pt-2 text-xs text-neutral-500">
      <p>{environments.join(" · ")}</p>

      <p>
        {oldest.status === CurrentStateStatus.Stale && "Veraltet · "}
        <RelativeDate date={getAgeStart(oldest.receivedAt, now)} now={now} />
      </p>
    </footer>
  );
};

interface ReasonTextProps {
  readonly children: string;
}

/** Why a group has no values */
const ReasonText = ({ children }: ReasonTextProps) => (
  <p className="text-neutral-400">{children}</p>
);

interface ValueListProps {
  readonly children: ReactNode;
}

/** The second column can shrink below its content, thus a long name truncates */
const ValueList = ({ children }: ValueListProps) => (
  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5">
    {children}
  </dl>
);

interface ValueRowProps {
  readonly field: LiveStatusField;
  /** The color of a value with limits. Undefined: a value without a color. */
  readonly severity?: LiveStatusSeverity;
  readonly children: ReactNode;
}

const ValueRow = ({ field, severity, children }: ValueRowProps) => {
  const { label, icon: Icon } = LIVE_STATUS_FIELD_LABELS[field];

  return (
    <>
      <dt className="flex items-center gap-1.5 text-neutral-400">
        {/* Muted like the headings of the lineup: the label and the value stay the focus */}
        <Icon aria-hidden className="size-3 flex-none text-white/40" />
        {label}
      </dt>
      <dd
        className={clsx(
          "text-right break-words tabular-nums",
          severity && LIVE_STATUS_SEVERITY_CLASS_NAMES[severity],
        )}
      >
        {children}
        {/* The color is not the only sign of the severity */}
        {severity && (
          <span className="sr-only"> ({VALUE_SEVERITY_TEXTS[severity]})</span>
        )}
      </dd>
    </>
  );
};

interface GameNameProps {
  readonly name: string;
}

/** A name of the game interface as uploaded, for example `AEGS_Tiburon` */
const GameName = ({ name }: GameNameProps) => (
  <span className="block truncate" title={name}>
    {name}
  </span>
);

interface PersonValuesProps {
  readonly vitals: PlayerVitalsValue;
  /** A stale value has no color, like the person icon */
  readonly isStale: boolean;
}

const PersonValues = ({ vitals, isStale }: PersonValuesProps) => {
  const format = useFormatter();
  const severities = isStale ? null : getVitalSeverities(vitals);

  return (
    <ValueList>
      <ValueRow field={LiveStatusField.Health} severity={severities?.health}>
        {formatStat(format, vitals.health)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Oxygen} severity={severities?.oxygen}>
        {formatStatRatio(format, vitals.oxygen)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Hunger} severity={severities?.hunger}>
        {formatStat(format, vitals.hunger)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Thirst} severity={severities?.thirst}>
        {formatStat(format, vitals.thirst)}
      </ValueRow>
      <ValueRow
        field={LiveStatusField.BodyTemperature}
        severity={severities?.bodyTemperature}
      >
        {formatNumber(format, vitals.body_temperature, 1)} °C
      </ValueRow>
      <ValueRow
        field={LiveStatusField.HeartRate}
        severity={severities?.heartRate}
      >
        {formatNumber(format, vitals.heart_rate, HEART_RATE_DECIMALS)} bpm
      </ValueRow>
      <ValueRow field={LiveStatusField.Gravity}>
        {formatNumber(format, vitals.gravity, 2)} g
      </ValueRow>
      {/* A ratio of the normal pressure */}
      <ValueRow field={LiveStatusField.Pressure}>
        {formatRatio(format, vitals.pressure)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Locomotion}>
        {formatLocomotion(vitals.locomotion)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Seat}>
        {vitals.seat_name === null ? (
          NO_VALUE_TEXT
        ) : (
          <GameName name={vitals.seat_name} />
        )}
      </ValueRow>
      <ValueRow field={LiveStatusField.OutsideTemperature}>
        {formatNumber(format, vitals.outside_temperature, 1)} °C
      </ValueRow>
      <ValueRow field={LiveStatusField.BreathableAir}>
        {vitals.has_breathable_air ? "Ja" : "Nein"}
      </ValueRow>
    </ValueList>
  );
};

interface ShipValuesProps {
  readonly vehicle: ShipVehicle;
  /** A stale value has no color, like the ship icon */
  readonly isStale: boolean;
}

const formatOnOff = (isOn: boolean) => (isOn ? "an" : "aus");

const ShipValues = ({ vehicle, isStale }: ShipValuesProps) => {
  const format = useFormatter();
  const { countermeasures } = vehicle;
  const countermeasureSeverities =
    countermeasures === null || isStale
      ? null
      : getCountermeasureSeverities(countermeasures);

  return (
    <ValueList>
      <ValueRow field={LiveStatusField.VehicleClass}>
        <GameName name={vehicle.class_name} />
      </ValueRow>
      <ValueRow field={LiveStatusField.Speed}>
        {formatNumber(format, vehicle.speed, 0)} m/s
      </ValueRow>
      <ValueRow field={LiveStatusField.HydrogenFuel}>
        {formatRatio(format, vehicle.hydrogen_fuel)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Boost}>
        {formatRatio(format, vehicle.boost_capacity)}
      </ValueRow>
      <ValueRow field={LiveStatusField.GLoad}>
        {formatNumber(format, vehicle.g_load, 1)} g
      </ValueRow>
      <ValueRow field={LiveStatusField.AltitudeAboveGround}>
        {vehicle.altitude_above_ground === null
          ? NO_VALUE_TEXT
          : `${formatNumber(format, vehicle.altitude_above_ground, 0)} m`}
      </ValueRow>
      {/* A seat without countermeasures, for example a turret, gives no count */}
      {countermeasures && (
        <>
          <ValueRow
            field={LiveStatusField.Decoys}
            severity={countermeasureSeverities?.decoys}
          >
            {formatNumber(format, countermeasures.decoys, 0)}
          </ValueRow>
          <ValueRow
            field={LiveStatusField.Noise}
            severity={countermeasureSeverities?.noise}
          >
            {formatNumber(format, countermeasures.noise, 0)}
          </ValueRow>
        </>
      )}
      <ValueRow field={LiveStatusField.MainPower}>
        {formatOnOff(vehicle.power.main)}
      </ValueRow>
      <ValueRow field={LiveStatusField.ThrusterPower}>
        {formatOnOff(vehicle.power.thrusters)}
      </ValueRow>
      <ValueRow field={LiveStatusField.WeaponPower}>
        {formatOnOff(vehicle.power.weapons)}
      </ValueRow>
      <ValueRow field={LiveStatusField.ShieldPower}>
        {formatOnOff(vehicle.power.shields)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Lights}>
        {formatOnOff(vehicle.has_lights_on)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Decoupled}>
        {vehicle.is_decoupled ? "ja" : "nein"}
      </ValueRow>
      <ValueRow field={LiveStatusField.MasterMode}>
        {formatMasterMode(vehicle.master_mode_lamp)}
      </ValueRow>
    </ValueList>
  );
};
