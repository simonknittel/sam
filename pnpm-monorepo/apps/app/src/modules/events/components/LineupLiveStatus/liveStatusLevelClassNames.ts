import { LiveStatusLevel } from "../../utils/lineupLiveStatus";

/** The colors of the person icon, of the ship icon and of the values of the popover */
export const LIVE_STATUS_LEVEL_CLASS_NAMES: Readonly<
  Record<LiveStatusLevel, string>
> = {
  [LiveStatusLevel.Normal]: "text-green-500",
  [LiveStatusLevel.Impaired]: "text-yellow-500",
  [LiveStatusLevel.Critical]: "text-orange-500",
  [LiveStatusLevel.Dead]: "text-red-500",
};
