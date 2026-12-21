/**
 * The enums of the Game Telemetry of Star Citizen, package
 * `sc.game.telemetry.v1`, with the names of SAM: the names of the values of
 * the official `.proto` files without their prefix in PascalCase, for example
 * `GameCrewRole.Pilot` for `ACTOR_CREW_ROLE_PILOT`. The test
 * `gameTelemetryProto.test.ts` compares them with the generated enums. The
 * game can send a value that a newer schema adds: the mappings keep the raw
 * numbers.
 */

/** `VehicleComponentDeploymentState`, for example of the landing gear */
export enum GameDeploymentState {
  Unspecified = 0,
  Retracted = 1,
  Deploying = 2,
  Deployed = 3,
  Retracting = 4,
}

/** `VehicleDoorState.DoorOpenState` */
export enum GameDoorOpenState {
  Unspecified = 0,
  Opened = 1,
  Closed = 2,
}

/** `VehicleDoorState.DoorLockState` */
export enum GameDoorLockState {
  Unspecified = 0,
  Unlocked = 1,
  Locked = 2,
}

/** `VehicleType` */
export enum GameVehicleType {
  Unspecified = 0,
  Spaceship = 1,
  Ground = 2,
  Gravlev = 3,
  Boat = 4,
}

/**
 * `VehicleMasterMode`. A vehicle with the master mode SMP sends
 * `Unspecified`.
 */
export enum GameMasterMode {
  Unspecified = 0,
  Navigation = 1,
  Scm = 2,
  Stealth = 3,
}

/** `VehicleAnnunciator.AnnunciatorState` */
export enum GameAnnunciatorState {
  Unspecified = 0,
  Nominal = 1,
  Off = 2,
  MinorFlashing = 3,
  MinorOn = 4,
  MajorFlashing = 5,
  MajorOn = 6,
}

/** `Countermeasures.CountermeasureType` */
export enum GameCountermeasureType {
  Unspecified = 0,
  Decoy = 1,
  Noise = 2,
}

/** `GameEvent.GameEventType` */
export enum GameEventType {
  Unspecified = 0,
  ActorSpawn = 1,
  ActorDead = 2,
  ActorEnterSeat = 3,
  ActorLeaveSeat = 4,
  ActorRespawn = 5,
  ActorDowned = 6,
}

/** `ActorLocomotionState` */
export enum GameLocomotion {
  Unspecified = 0,
  OnFoot = 1,
  Eva = 2,
  Seated = 3,
}

/** `ActorCrewRole` */
export enum GameCrewRole {
  Unspecified = 0,
  Pilot = 1,
  Gunner = 2,
  Crew = 3,
}

/** `ActorOperatorMode`. The value 10 is reserved. */
export enum GameOperatorMode {
  Unspecified = 0,
  Inactive = 1,
  Flight = 2,
  Combat = 3,
  Turret = 4,
  Missile = 5,
  Scanning = 6,
  Mining = 7,
  QuantumNavigation = 8,
  Refuel = 9,
  Salvage = 11,
}

/** `QuantumTravelState` */
export enum GameQuantumTravelState {
  Unspecified = 0,
  Off = 1,
  Idle = 2,
  Aligning = 3,
  Traveling = 4,
  Cooldown = 5,
}

/** `GameState` */
export enum GameSessionState {
  Unspecified = 0,
  /** The main menu, or no game session */
  FrontEnd = 1,
  Loading = 2,
  InGame = 3,
}
