import { LiveStatusSeverity } from "@/modules/events/utils/lineupLiveStatus";
import {
  CapabilityId,
  type GaugeFieldId,
  type StateValue,
} from "@sam-monorepo/domain";
import { HudTone } from "../utils/hudTones";
import { GAUGE_PRESENTATIONS } from "./gaugePresentations";

/** The HUD has one color less than the lineup: orange and red are both red */
export const getSeverityTone = (severity: LiveStatusSeverity): HudTone => {
  switch (severity) {
    case LiveStatusSeverity.None:
      return HudTone.Accent;
    case LiveStatusSeverity.Low:
      return HudTone.Caution;
    case LiveStatusSeverity.Medium:
    case LiveStatusSeverity.High:
      return HudTone.Warning;
    default:
      throw new Error(`Unknown severity: ${severity satisfies never}`);
  }
};

export const getGaugeTone = (
  fieldId: GaugeFieldId,
  state: StateValue | null,
): HudTone => {
  const severity =
    state?.capability_id === CapabilityId.PlayerStatus
      ? GAUGE_PRESENTATIONS[fieldId].getSeverity?.(state.value)
      : null;

  return getSeverityTone(severity ?? LiveStatusSeverity.None);
};
