"use client";

import {
  RelativeDate,
  RelativeDateVariant,
} from "@/modules/common/components/RelativeDate";
import { formatClock } from "@/modules/game-mfd/gauges/formatGaugeNumber";
import { formatShard } from "@/modules/log-analyzer/utils/formatShard";
import {
  CurrentStateStatus,
  getNewestView,
  type CurrentStateViewWithValue,
  type PresenceStateViews,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  PlayerVitals,
  StateCapabilityId,
  StatValue,
  VehicleStatus,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useFormatter } from "next-intl";
import type { ReactNode } from "react";
import {
  getCountermeasureSeverities,
  getLineupStatus,
  getShipValueSeverities,
  getVitalSeverities,
  LifeState,
  LiveStatusSeverity,
  RADIATION_DECIMALS,
  STAT_DECIMALS,
  TEMPERATURE_DECIMALS,
  type LineupStatus,
  type StatusWithoutValue,
} from "../../utils/liveStatus";
import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "./liveStatusSeverityClassNames";
import {
  formatCrewRole,
  formatLocomotion,
  formatMasterMode,
  formatSessionState,
  LIFE_STATE_TEXTS,
  LIVE_STATUS_FIELD_LABELS,
  LiveStatusField,
  NO_VEHICLE_TEXT,
  STATUS_WITHOUT_VALUE_TEXTS,
  VALUE_SEVERITY_TEXTS,
} from "./liveStatusTexts";

/** For a value that the game does not give, for example the hull of some vehicles */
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
  readonly views: PresenceStateViews;
  readonly now: Date;
}

/**
 * The values of the popover of the lineup status, for the leader of a squad
 * or a squadron and for the organizer of the event: where the citizen is,
 * whether they can fight, and what they miss. The Game Telemetry Inspector
 * shows all other values.
 *
 * The group "Einsatz" shows only values that exist. Without a value, the
 * groups "Person" and "Schiff" show the reason. A downed or dead player has
 * the row "Zustand" first. The values with limits have the color of their
 * severity. The footer shows the game environment and the age of the newest
 * state.
 */
export const LineupLiveStatusDetails = ({ views, now }: Props) => {
  const status = getLineupStatus(views);
  const { vitals, vehicle, lifeState } = status;
  const newestView = getNewestView([
    views.playerStatus,
    views.location,
    views.gameSession,
  ]);
  const shownLifeState =
    lifeState === null || lifeState === LifeState.Alive ? null : lifeState;

  return (
    // The groups show next to each other when the popover has the space, for example not on a phone
    <div className="@container w-[34rem] max-w-[calc(100vw-4rem)]">
      <div className="grid gap-4 @lg:grid-cols-2 @lg:gap-6">
        {newestView && (
          <MissionGroup status={status} viewStatus={newestView.status} />
        )}

        <StateGroup heading="Person" status={vitals.status}>
          {shownLifeState && (
            <ValueList>
              <ValueRow
                field={LiveStatusField.LifeState}
                severity={
                  views.playerStatus.status === CurrentStateStatus.Current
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

      {newestView && <StateFooter view={newestView} now={now} />}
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
  readonly className?: string;
  readonly heading: string;
  readonly status: CurrentStateStatus;
  readonly children: ReactNode;
}

const StateGroup = ({
  className,
  heading,
  status,
  children,
}: StateGroupProps) => {
  return (
    <section
      className={clsx("flex flex-col gap-1", className, {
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
  readonly view: CurrentStateViewWithValue<StateCapabilityId>;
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

/** A name of the game interface as uploaded, for example `RSI Apollo Medivac` */
const GameName = ({ name }: GameNameProps) => (
  <span className="block truncate" title={name}>
    {name}
  </span>
);

interface MissionGroupProps {
  readonly status: LineupStatus;
  readonly viewStatus: CurrentStateStatus;
}

/** Where the citizen is and what they do. Nothing without a value. */
const MissionGroup = ({
  status: {
    location,
    contract,
    shard,
    serverFramesPerSecond,
    sessionStateOutsideOfUniverse,
  },
  viewStatus,
}: MissionGroupProps) => {
  if (
    !location.value &&
    !contract &&
    shard === null &&
    serverFramesPerSecond === null &&
    sessionStateOutsideOfUniverse === null
  )
    return null;

  return (
    <StateGroup
      heading="Einsatz"
      status={viewStatus}
      className="@lg:col-span-2"
    >
      <ValueList>
        {sessionStateOutsideOfUniverse !== null && (
          <ValueRow field={LiveStatusField.SessionState}>
            {formatSessionState(sessionStateOutsideOfUniverse)}
          </ValueRow>
        )}
        {location.value && (
          <ValueRow field={LiveStatusField.Location}>
            {/* The area is more important than the system, thus it comes first */}
            <GameName
              name={location.value.locations
                .map(({ name }) => name)
                .toReversed()
                .join(", ")}
            />
          </ValueRow>
        )}
        {location.value?.is_armistice_zone && (
          <ValueRow field={LiveStatusField.ArmisticeZone}>Ja</ValueRow>
        )}
        {shard !== null && (
          <ValueRow field={LiveStatusField.Shard}>
            {formatShard(shard) ?? shard}
          </ValueRow>
        )}
        {serverFramesPerSecond !== null && (
          <ValueRow field={LiveStatusField.ServerFramesPerSecond}>
            {Math.round(serverFramesPerSecond)}
          </ValueRow>
        )}
        {contract && (
          <ValueRow field={LiveStatusField.Contract}>
            {contract.title ? <GameName name={contract.title} /> : "Ohne Titel"}
          </ValueRow>
        )}
        {contract?.objective && (
          <ValueRow field={LiveStatusField.Objective}>
            <GameName name={contract.objective} />
          </ValueRow>
        )}
      </ValueList>
    </StateGroup>
  );
};

interface PersonValuesProps {
  readonly vitals: PlayerVitals;
  /** A stale value has no color, like the person icon */
  readonly isStale: boolean;
}

const PersonValues = ({ vitals, isStale }: PersonValuesProps) => {
  const format = useFormatter();
  const vitalSeverities = getVitalSeverities(vitals);
  const severities = isStale ? null : vitalSeverities;
  const crewRole = formatCrewRole(vitals.crew_role);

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
      {vitalSeverities.bodyTemperature !== LiveStatusSeverity.None && (
        <ValueRow
          field={LiveStatusField.BodyTemperature}
          severity={severities?.bodyTemperature}
        >
          {formatNumber(format, vitals.body_temperature, TEMPERATURE_DECIMALS)}{" "}
          °C
        </ValueRow>
      )}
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
      <ValueRow field={LiveStatusField.Locomotion}>
        {formatLocomotion(vitals.locomotion)}
      </ValueRow>
      {crewRole && (
        <ValueRow field={LiveStatusField.CrewRole}>{crewRole}</ValueRow>
      )}
      {vitals.crime_stat > 0 && (
        <ValueRow
          field={LiveStatusField.CrimeStat}
          severity={severities?.crimeStat}
        >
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
  const { countermeasures, quantum_travel } = vehicle;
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
      <ValueRow field={LiveStatusField.WeaponPower}>
        {formatPower(vehicle.power?.weapons)}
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
      <ValueRow
        field={LiveStatusField.QuantumFuel}
        severity={
          vehicle.quantum_fuel === null
            ? undefined
            : shipSeverities?.quantumFuel
        }
      >
        {vehicle.quantum_fuel === null
          ? NO_VALUE_TEXT
          : formatRatio(format, vehicle.quantum_fuel)}
      </ValueRow>
      <ValueRow field={LiveStatusField.MasterMode}>
        {vehicle.master_mode === null
          ? NO_VALUE_TEXT
          : formatMasterMode(vehicle.master_mode.mode)}
      </ValueRow>
      {quantum_travel?.destination && (
        <ValueRow field={LiveStatusField.QuantumTravel}>
          <GameName name={quantum_travel.destination.name} />
        </ValueRow>
      )}
      {typeof quantum_travel?.time_to_arrival_seconds === "number" && (
        <ValueRow field={LiveStatusField.TimeToArrival}>
          in {formatClock(quantum_travel.time_to_arrival_seconds)}
        </ValueRow>
      )}
      {vehicle.is_landed && (
        <ValueRow field={LiveStatusField.Landed}>Ja</ValueRow>
      )}
    </ValueList>
  );
};
