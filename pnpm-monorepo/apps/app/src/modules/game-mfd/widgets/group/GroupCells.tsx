"use client";

import {
  DashboardGroupCellKind,
  GaugeDisplay,
  type DashboardGroupCell,
  type GaugeFieldId,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudBar } from "../../components/hud/HudBar";
import { HudRing } from "../../components/hud/HudRing";
import { HudSvgNumber } from "../../components/hud/HudSvgNumber";
import { ActionKey } from "../../controls/ActionKey";
import { GaugeLamp } from "../../gauges/GaugeLamp";
import { GaugeNumber } from "../../gauges/GaugeNumber";
import { GAUGE_PRESENTATIONS } from "../../gauges/gaugePresentations";
import { GaugeText } from "../../gauges/GaugeText";
import { useNumberGauge } from "../../gauges/useGauge";
import { GAME_ACTION_PRESENTATIONS } from "../../utils/gameActionPresentations";

/** The name of a cell for the head of the rows and the columns */
export const getGroupCellLabel = (cell: DashboardGroupCell) => {
  const { kind } = cell;
  switch (kind) {
    case DashboardGroupCellKind.Gauge:
      return GAUGE_PRESENTATIONS[cell.field_id].label;
    case DashboardGroupCellKind.Action:
      return GAME_ACTION_PRESENTATIONS[cell.action_name].label;
    default:
      throw new Error(`Unknown kind of a cell: ${kind satisfies never}`);
  }
};

interface Props {
  readonly cell: DashboardGroupCell;
  readonly className?: string;
}

/**
 * One value or one key of a citizen, in the size of its place. It needs the
 * runtime of the citizen around it.
 */
export const GroupCell = ({ cell, className }: Props) => (
  <div
    className={clsx(
      "@container flex min-h-0 min-w-0 items-center justify-center",
      className,
    )}
  >
    <GroupCellContent cell={cell} />
  </div>
);

const GroupCellContent = ({ cell }: Pick<Props, "cell">) => {
  const { kind } = cell;
  switch (kind) {
    case DashboardGroupCellKind.Gauge:
      return <GroupGauge fieldId={cell.field_id} display={cell.display} />;
    case DashboardGroupCellKind.Action:
      return (
        <div className="flex size-full p-0.5">
          <ActionKey
            actionName={cell.action_name}
            holdMilliseconds={cell.hold_milliseconds}
            iconClassName="size-6"
          >
            {null}
          </ActionKey>
        </div>
      );
    default:
      throw new Error(`Unknown kind of a cell: ${kind satisfies never}`);
  }
};

interface GroupGaugeProps {
  readonly fieldId: GaugeFieldId;
  readonly display: GaugeDisplay;
}

const GroupGauge = ({ fieldId, display }: GroupGaugeProps) => {
  switch (display) {
    case GaugeDisplay.Number:
      return <GaugeNumber fieldId={fieldId} isFitted className="text-xl" />;
    case GaugeDisplay.Bar:
      return <GroupBar fieldId={fieldId} />;
    case GaugeDisplay.Ring:
      return <GroupRing fieldId={fieldId} />;
    case GaugeDisplay.Lamp:
      return <GaugeLamp fieldId={fieldId} className="max-w-full text-xs" />;
    case GaugeDisplay.Text:
      return <GaugeText fieldId={fieldId} className="px-1 text-center" />;
    default:
      throw new Error(`Unknown display: ${display satisfies never}`);
  }
};

interface GroupGaugeFieldProps {
  readonly fieldId: GaugeFieldId;
}

const GroupBar = ({ fieldId }: GroupGaugeFieldProps) => {
  const { percent, tone } = useNumberGauge(fieldId);

  return (
    <div className="flex w-full min-w-0 items-center gap-1.5 px-1">
      <GaugeNumber
        fieldId={fieldId}
        hasUnit={false}
        className="w-[2.6em] shrink-0 text-right text-base"
      />
      <HudBar percent={percent} tone={tone} className="h-1.5 min-w-0 flex-1" />
    </div>
  );
};

const GroupRing = ({ fieldId }: GroupGaugeFieldProps) => {
  const { value, percent, tone, presentation } = useNumberGauge(fieldId);

  return (
    <svg
      viewBox="0 0 200 200"
      className="size-full max-h-full"
      role="img"
      aria-label={presentation.label}
    >
      <HudRing radius={86} strokeWidth={22} percent={percent} tone={tone} />
      <HudSvgNumber
        value={value}
        fractionDigits={presentation.fractionDigits}
        tone={tone}
        x={100}
        y={122}
        fontSize={66}
      />
    </svg>
  );
};
