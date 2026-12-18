import { ConsumerProblem } from "@/modules/remote-control-program/consumer/consumerProblem";
import { SESSION_EXPIRED_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import {
  GameLocomotion,
  GameSessionState,
  GameVehicleType,
} from "@sam-monorepo/domain";

/** The accessible name of the popover and of its trigger */
export const FRIEND_LIST_TITLE = "Freundesliste";

/** Also for Arena Commander, thus not "Im Universum" */
const SESSION_STATE_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameSessionState.FrontEnd, "Hauptmenü"],
  [GameSessionState.Loading, "Lädt"],
  [GameSessionState.InGame, "Im Spiel"],
]);

/** "Online" without a shared session state, and for an unknown value of the game */
export const formatSessionState = (sessionState: number | null) =>
  (sessionState === null ? null : SESSION_STATE_TEXTS.get(sessionState)) ??
  "Online";

const LOCOMOTION_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameLocomotion.OnFoot, "Zu Fuß"],
  [GameLocomotion.Eva, "EVA"],
  [GameLocomotion.Seated, "Sitzt"],
]);

/** Null for an unknown value of the game */
export const formatLocomotion = (locomotion: number) =>
  LOCOMOTION_TEXTS.get(locomotion) ?? null;

const VEHICLE_TYPE_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameVehicleType.Spaceship, "Schiff"],
]);

export const formatVehicleType = (vehicleType: number) =>
  VEHICLE_TYPE_TEXTS.get(vehicleType) ?? "Fahrzeug";

export const formatServerFramesPerSecond = (framesPerSecond: number) =>
  `${Math.round(framesPerSecond)} Server-FPS`;

/**
 * Null: the list still gets new values. With too many open consumers, it
 * reads them at a short interval.
 */
export const PROBLEM_TEXTS: Readonly<Record<ConsumerProblem, string | null>> = {
  [ConsumerProblem.RequestFailed]:
    "Die Live-Daten konnten nicht geladen werden. Es wird gleich erneut versucht.",
  [ConsumerProblem.TooManyConsumers]: null,
  [ConsumerProblem.Forbidden]: "Du kannst die Live-Daten gerade nicht sehen.",
  [ConsumerProblem.SessionExpired]: SESSION_EXPIRED_TEXT,
};
