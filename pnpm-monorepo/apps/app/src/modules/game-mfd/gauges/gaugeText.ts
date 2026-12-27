import {
  GAUGE_FIELDS,
  GaugeFieldKind,
  type GaugeFieldId,
  type GaugeValue,
} from "@sam-monorepo/domain";
import { GAUGE_PRESENTATIONS } from "./gaugePresentations";

/**
 * The text of a value of the kind "text", "code" or "time". Null: the game
 * does not give the value, or it is unknown.
 */
export const getGaugeText = (
  fieldId: GaugeFieldId,
  value: GaugeValue,
  now: Date,
): string | null => {
  const { formatText, codeTexts, formatTime } = GAUGE_PRESENTATIONS[fieldId];

  switch (GAUGE_FIELDS[fieldId].kind) {
    case GaugeFieldKind.Text:
      if (typeof value !== "string") return null;
      return formatText ? formatText(value) : value;
    case GaugeFieldKind.Code:
      return typeof value === "number" ? (codeTexts?.get(value) ?? null) : null;
    case GaugeFieldKind.Time:
      return typeof value === "number"
        ? (formatTime?.(value, now.getTime()) ?? null)
        : null;
    default:
      return null;
  }
};
