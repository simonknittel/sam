import {
  GameMasterMode,
  GameQuantumTravelState,
  type VehicleStatus,
} from "@sam-monorepo/domain";

export type QuantumTravel = NonNullable<VehicleStatus["quantum_travel"]>;

/** The time and the distance at the start of the travel */
export interface QuantumTripStart {
  readonly seconds: number | null;
  readonly meters: number | null;
}

/** The last parts of the travel time, like in StarDeck */
const APPROACH_RATIO = 0.25;
const ARRIVAL_RATIO = 0.1;

const getTravelPhase = (
  { time_to_arrival_seconds: secondsLeft }: QuantumTravel,
  start: QuantumTripStart | null,
) => {
  if (secondsLeft === null || !start?.seconds) return "IN FLIGHT";

  const ratioLeft = secondsLeft / start.seconds;
  if (ratioLeft <= ARRIVAL_RATIO) return "ARRIVING";
  return ratioLeft <= APPROACH_RATIO ? "APPROACHING" : "IN FLIGHT";
};

/** The words of the phase, for example "SPOOLING". Null: unknown. */
export const getQuantumPhase = (
  travel: QuantumTravel,
  masterMode: VehicleStatus["master_mode"],
  start: QuantumTripStart | null,
): string | null => {
  const state: GameQuantumTravelState = travel.state;

  switch (state) {
    case GameQuantumTravelState.Off:
      // The drive needs the NAV mode
      return masterMode?.mode === GameMasterMode.Navigation ? "OFF" : "STANDBY";
    case GameQuantumTravelState.Idle:
      if (travel.spool < 1) return "SPOOLING";
      if (travel.calibration >= 1) return "READY";
      return travel.calibration > 0 ? "CALIBRATING" : "SPOOLED";
    case GameQuantumTravelState.Aligning:
      return "ALIGNING";
    case GameQuantumTravelState.Traveling:
      return getTravelPhase(travel, start);
    case GameQuantumTravelState.Cooldown:
      return "COOLDOWN";
    default:
      return null;
  }
};

/** In percent. Null without a distance. */
export const getTripProgress = (
  { distance_meters }: QuantumTravel,
  start: QuantumTripStart | null,
) =>
  distance_meters === null || !start?.meters
    ? null
    : (1 - distance_meters / start.meters) * 100;
