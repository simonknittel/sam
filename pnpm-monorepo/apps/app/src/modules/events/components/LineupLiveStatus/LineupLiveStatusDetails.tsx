"use client";

import {
  RelativeDate,
  RelativeDateVariant,
} from "@/modules/common/components/RelativeDate";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  CapabilityId,
  PlayerVitals,
  StatValue,
  VehicleStatus,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useFormatter } from "next-intl";
import type { ReactNode } from "react";
import {
  getCountermeasureSeverities,
  getShipValueSeverities,
  getVitalSeverities,
  HEART_RATE_DECIMALS,
  LifeState,
  LiveStatusSeverity,
  RADIATION_DECIMALS,
  STAT_DECIMALS,
  TEMPERATURE_DECIMALS,
  type PlayerStatusParts,
  type StatusWithoutValue,
} from "../../utils/lineupLiveStatus";
import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "./liveStatusSeverityClassNames";
import {
  formatLocomotion,
  formatMasterMode,
  LIFE_STATE_TEXTS,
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
  readonly playerStatus: CurrentStateView<CapabilityId.PlayerStatus>;
  /** See `getPlayerStatusParts()` */
  readonly parts: PlayerStatusParts;
  readonly now: Date;
}

/**
 * The values of the popover of the lineup status in the groups "Person" and
 * "Schiff". A downed or dead player has the row "Zustand" first. Without a
 * value, a group shows the reason. The values with limits have the color of
 * their severity. While a group has values, the footer shows the game
 * environment and the age of the state.
 */
export const LineupLiveStatusDetails = ({
  playerStatus,
  parts: { vitals, vehicle, lifeState },
  now,
}: Props) => {
  const shownLifeState =
    lifeState === null || lifeState === LifeState.Alive ? null : lifeState;

  return (
    // The groups show next to each other when the popover has the space, for example not on a phone
    <div className="@container w-[34rem] max-w-[calc(100vw-4rem)]">
      <div className="grid gap-4 @lg:grid-cols-2 @lg:gap-6">
        <StateGroup heading="Person" status={vitals.status}>
          {shownLifeState && (
            <ValueList>
              <ValueRow
                field={LiveStatusField.LifeState}
                severity={
                  playerStatus.status === CurrentStateStatus.Current
                    ? LiveStatusSeverity.High
                    : undefined
                }
              >
                {LIFE_STATE_TEXTS[shownLifeState]}
              </ValueRow>
            </ValueList>
          )}
          {vitals.value ? (
            <PersonValues
              vitals={vitals.value}
              isStale={vitals.status === CurrentStateStatus.Stale}
            />
          ) : (
            <ReasonText>{STATUS_WITHOUT_VALUE_TEXTS[vitals.status]}</ReasonText>
          )}
        </StateGroup>

        <StateGroup heading="Schiff" status={vehicle.status}>
          {vehicle.value ? (
            <ShipValues
              vehicle={vehicle.value}
              isStale={vehicle.status === CurrentStateStatus.Stale}
            />
          ) : (
            <ReasonText>{getShipReason(vehicle.status)}</ReasonText>
          )}
        </StateGroup>
      </div>

      {playerStatus.state &&
        (vitals.value || vehicle.value || shownLifeState) && (
          <StateFooter view={playerStatus} now={now} />
        )}
    </div>
  );
};

/** Why the group "Schiff" has no values */
const getShipReason = (status: StatusWithoutValue) => {
  switch (status) {
    case CurrentStateStatus.Loading:
    case CurrentStateStatus.Unavailable:
      return STATUS_WITHOUT_VALUE_TEXTS[status];

    // The lineup does not tell a missing grant from a missing value or a missing vehicle
    case CurrentStateStatus.NotShared:
    case CurrentStateStatus.NoValue:
      return NO_VEHICLE_TEXT;

    default:
      throw new Error(`Unknown state status: ${status satisfies never}`);
  }
};

interface StateGroupProps {
  readonly heading: string;
  readonly status: CurrentStateStatus;
  readonly children: ReactNode;
}

const StateGroup = ({ heading, status, children }: StateGroupProps) => {
  return (
    <section
      className={clsx("flex flex-col gap-1", {
        // The values of a stale state are grey, like the icons
        "text-neutral-500": status === CurrentStateStatus.Stale,
      })}
    >
      <h4 className="font-mono text-xs text-white/40 uppercase">{heading}</h4>
      {children}
    </section>
  );
};

interface StateFooterProps {
  readonly view: Extract<
    CurrentStateView<CapabilityId.PlayerStatus>,
    { readonly receivedAt: Date }
  >;
  readonly now: Date;
}

/** The game environment and the age of the state */
const StateFooter = ({ view, now }: StateFooterProps) => {
  return (
    <footer className="mt-4 flex flex-wrap justify-between gap-x-3 border-t border-white/10 pt-2 text-xs text-neutral-500">
      <p>{view.state.game_environment ?? "Unbekannte Umgebung"}</p>

      <p>
        {view.status === CurrentStateStatus.Stale && "Veraltet · "}
        <RelativeDate
          date={view.receivedAt}
          now={now}
          variant={RelativeDateVariant.Age}
        />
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

/**
 * A name of the game interface as uploaded, for example `RSI Apollo Medivac`
 * or `RSI_Apollo_SCItem_SeatDashboard_Pilot_100000000002`
 */
const GameName = ({ name }: GameNameProps) => (
  <span className="block truncate" title={name}>
    {name}
  </span>
);

interface PersonValuesProps {
  readonly vitals: PlayerVitals;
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
        {formatNumber(format, vitals.body_temperature, TEMPERATURE_DECIMALS)} °C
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
      <ValueRow
        field={LiveStatusField.OutsideTemperature}
        severity={severities?.outsideTemperature}
      >
        {formatNumber(format, vitals.outside_temperature, TEMPERATURE_DECIMALS)}{" "}
        °C
      </ValueRow>
      {vitals.ambient_radiation_rate > 0 && (
        <ValueRow
          field={LiveStatusField.Radiation}
          severity={severities?.radiation}
        >
          {formatNumber(
            format,
            vitals.ambient_radiation_rate,
            RADIATION_DECIMALS,
          )}
        </ValueRow>
      )}
      <ValueRow
        field={LiveStatusField.BreathableAir}
        severity={severities?.breathableAir}
      >
        {vitals.has_breathable_air ? "Ja" : "Nein"}
      </ValueRow>
      {vitals.crime_stat > 0 && (
        <ValueRow field={LiveStatusField.CrimeStat}>
          {formatNumber(format, vitals.crime_stat, 0)}
        </ValueRow>
      )}
    </ValueList>
  );
};

interface ShipValuesProps {
  readonly vehicle: VehicleStatus;
  /** A stale value has no color, like the ship icon */
  readonly isStale: boolean;
}

const formatOnOff = (isOn: boolean) => (isOn ? "an" : "aus");

/** Undefined: the game gives no power state of the vehicle */
const formatPower = (isOn: boolean | undefined) =>
  isOn === undefined ? NO_VALUE_TEXT : formatOnOff(isOn);

/** The strength of the shields while they have power, else "aus" */
const formatShields = (
  format: Formatter,
  { shields, power }: VehicleStatus,
) => {
  if (shields === null) return NO_VALUE_TEXT;
  return power?.shields === false
    ? formatOnOff(false)
    : formatRatio(format, shields.total);
};

const ShipValues = ({ vehicle, isStale }: ShipValuesProps) => {
  const format = useFormatter();
  const { countermeasures } = vehicle;
  const countermeasureSeverities =
    countermeasures === null || isStale
      ? null
      : getCountermeasureSeverities(countermeasures);
  const shipSeverities = isStale ? null : getShipValueSeverities(vehicle);

  return (
    <ValueList>
      <ValueRow field={LiveStatusField.VehicleName}>
        <GameName name={vehicle.name} />
      </ValueRow>
      <ValueRow field={LiveStatusField.Speed}>
        {formatNumber(format, vehicle.speed, 0)} m/s
      </ValueRow>
      <ValueRow
        field={LiveStatusField.HydrogenFuel}
        severity={
          vehicle.hydrogen_fuel === null
            ? undefined
            : shipSeverities?.hydrogenFuel
        }
      >
        {vehicle.hydrogen_fuel === null
          ? NO_VALUE_TEXT
          : formatRatio(format, vehicle.hydrogen_fuel)}
      </ValueRow>
      {/* Null without a quantum drive */}
      {vehicle.quantum_fuel !== null && (
        <ValueRow
          field={LiveStatusField.QuantumFuel}
          severity={shipSeverities?.quantumFuel}
        >
          {formatRatio(format, vehicle.quantum_fuel)}
        </ValueRow>
      )}
      <ValueRow field={LiveStatusField.Boost}>
        {formatRatio(format, vehicle.boost.reserves)}
      </ValueRow>
      <ValueRow field={LiveStatusField.GLoad}>
        {vehicle.g_load === null
          ? NO_VALUE_TEXT
          : `${formatNumber(format, vehicle.g_load, 1)} g`}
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
        {formatPower(vehicle.power?.main)}
      </ValueRow>
      <ValueRow field={LiveStatusField.ThrusterPower}>
        {formatPower(vehicle.power?.thrusters)}
      </ValueRow>
      <ValueRow field={LiveStatusField.WeaponPower}>
        {formatPower(vehicle.power?.weapons)}
      </ValueRow>
      <ValueRow
        field={LiveStatusField.HullHealth}
        severity={shipSeverities?.hullHealth}
      >
        {vehicle.hull_health === null
          ? NO_VALUE_TEXT
          : formatRatio(format, vehicle.hull_health)}
      </ValueRow>
      <ValueRow
        field={LiveStatusField.ShieldPower}
        severity={shipSeverities?.shields}
      >
        {formatShields(format, vehicle)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Lights}>
        {formatOnOff(vehicle.has_lights_on)}
      </ValueRow>
      <ValueRow field={LiveStatusField.Decoupled}>
        {vehicle.flight_settings.coupled.is_enabled ? "nein" : "ja"}
      </ValueRow>
      <ValueRow field={LiveStatusField.MasterMode}>
        {vehicle.master_mode === null
          ? NO_VALUE_TEXT
          : formatMasterMode(vehicle.master_mode.mode)}
      </ValueRow>
    </ValueList>
  );
};
