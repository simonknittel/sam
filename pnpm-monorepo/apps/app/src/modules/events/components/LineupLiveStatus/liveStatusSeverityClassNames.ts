import { LiveStatusSeverity } from "../../utils/lineupLiveStatus";

/** The colors of the person icon, of the ship icon and of the values of the popover */
export const LIVE_STATUS_SEVERITY_CLASS_NAMES: Readonly<
  Record<LiveStatusSeverity, string>
> = {
  [LiveStatusSeverity.None]: "text-green-500",
  [LiveStatusSeverity.Low]: "text-yellow-500",
  [LiveStatusSeverity.Medium]: "text-orange-500",
  [LiveStatusSeverity.High]: "text-red-500",
};
