import { GameLocomotion, GameVehicleType } from "@sam-monorepo/domain";

/** The accessible name of the popover and of its trigger */
export const FRIEND_LIST_TITLE = "Freundesliste";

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
