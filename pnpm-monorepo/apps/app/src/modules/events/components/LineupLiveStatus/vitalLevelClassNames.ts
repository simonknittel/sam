import { VitalLevel } from "../../utils/lineupLiveStatus";

/** The colors of the person icon and of the values of the popover */
export const VITAL_LEVEL_CLASS_NAMES: Readonly<Record<VitalLevel, string>> = {
  [VitalLevel.Normal]: "text-green-500",
  [VitalLevel.Impaired]: "text-yellow-500",
  [VitalLevel.Critical]: "text-orange-500",
  [VitalLevel.Dead]: "text-red-500",
};
