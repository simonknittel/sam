import { LiveStatusSeverity } from "@/modules/remote-control-program/utils/liveStatus";
import {
  CapabilityId,
  type GaugeFieldId,
  type StateValue,
} from "@sam-monorepo/domain";
import { HudTone } from "../utils/hudTones";
import { GAUGE_PRESENTATIONS } from "./gaugePresentations";

/** Most values have less colors than in the lineup: none for a good value, and orange and red are both red */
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

/** A rating has all colors of the lineup */
const getRatingTone = (severity: LiveStatusSeverity): HudTone => {
  switch (severity) {
    case LiveStatusSeverity.None:
      return HudTone.Safe;
    case LiveStatusSeverity.Low:
      return HudTone.Caution;
    case LiveStatusSeverity.Medium:
      return HudTone.Alert;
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
  const { getSeverity, isRating } = GAUGE_PRESENTATIONS[fieldId];
  const severity =
    state?.capability_id === CapabilityId.PlayerStatus
      ? (getSeverity?.(state.value) ?? null)
      : null;
  if (severity === null) return HudTone.Accent;

  return isRating ? getRatingTone(severity) : getSeverityTone(severity);
};
