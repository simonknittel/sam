import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import {
  GAUGE_FIELDS,
  readGaugeField,
  type GaugeFieldId,
} from "@sam-monorepo/domain";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { GAUGE_PRESENTATIONS } from "./gaugePresentations";
import { getGaugeTone } from "./gaugeTones";

/** One value of the game with its look. A stale value is still a value. */
export const useGauge = (fieldId: GaugeFieldId) => {
  const field = GAUGE_FIELDS[fieldId];
  const view = useDashboardRuntime().getState(field.capabilityId);
  const state =
    view.status === CurrentStateStatus.Current ||
    view.status === CurrentStateStatus.Stale
      ? view.state
      : null;

  return {
    field,
    presentation: GAUGE_PRESENTATIONS[fieldId],
    value: readGaugeField(fieldId, state),
    tone: getGaugeTone(fieldId, state),
  };
};

/** The value of a field of the kind "number" */
export const useNumberGauge = (fieldId: GaugeFieldId) => {
  const gauge = useGauge(fieldId);
  const value = typeof gauge.value === "number" ? gauge.value : null;
  const { maximum } = gauge.field;

  return {
    ...gauge,
    value,
    percent:
      value === null || maximum === null ? null : (value / maximum) * 100,
  };
};
