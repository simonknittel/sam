import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import { GameLocomotion } from "@sam-monorepo/domain";
import { PersonCondition } from "../../utils/lineupLiveStatus";

/** The statuses without a value, which the popover shows instead of the values */
export type StatusWithoutValue =
  | CurrentStateStatus.Loading
  | CurrentStateStatus.Unavailable
  | CurrentStateStatus.NotShared
  | CurrentStateStatus.NoValue;

export const STATUS_WITHOUT_VALUE_TEXTS: Readonly<
  Record<StatusWithoutValue, string>
> = {
  [CurrentStateStatus.Loading]: "Wird geladen …",
  [CurrentStateStatus.Unavailable]: "Nicht verfügbar",
  [CurrentStateStatus.NotShared]: "Nicht geteilt",
  [CurrentStateStatus.NoValue]: "Keine Live-Daten",
};

/** The texts for screen readers of the person icon */
export const PERSON_CONDITION_TEXTS: Readonly<Record<PersonCondition, string>> =
  {
    [PersonCondition.Normal]: "Vitalwerte in Ordnung",
    [PersonCondition.Impaired]: "Vitalwerte auffällig",
    [PersonCondition.Critical]: "Gesundheit kritisch",
  };

export const STALE_PERSON_TEXT = "Vitalwerte veraltet";

/**
 * The values of the game that the recordings show. The schema accepts each
 * value, thus an other value shows as a number.
 */
const LOCOMOTION_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameLocomotion.OnFoot, "Zu Fuß"],
  [GameLocomotion.Seated, "Sitzt"],
]);

export const formatLocomotion = (locomotion: number) =>
  LOCOMOTION_TEXTS.get(locomotion) ?? `Unbekannt (${locomotion})`;
