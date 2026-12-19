"use client";

import type { GaugeFieldId } from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudLabel } from "../components/hud/HudLabel";
import { GaugeNumber } from "./GaugeNumber";
import { GAUGE_PRESENTATIONS } from "./gaugePresentations";

interface Props {
  readonly fieldId: GaugeFieldId;
  readonly hasSign?: boolean;
  readonly className?: string;
  readonly numberClassName?: string;
}

/** The number above its label */
export const GaugeReadout = ({
  fieldId,
  hasSign,
  className,
  numberClassName = "text-2xl",
}: Props) => (
  <div className={clsx("flex flex-col gap-1", className)}>
    <GaugeNumber
      fieldId={fieldId}
      hasSign={hasSign}
      className={numberClassName}
    />
    <HudLabel>{GAUGE_PRESENTATIONS[fieldId].label}</HudLabel>
  </div>
);
