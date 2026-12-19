/**
 * The Game Telemetry Inspector: a consumer of the states and of the actions
 * of the Game Telemetry of the Remote Control Program. It has no permission
 * of its own: the use cases of the Remote Control Program apply its switch,
 * its permission and the grants. It reads the newest raw frame, the action
 * log and requests the actions through the use cases of the Remote Control
 * Program directly.
 */
export {
  listGameTelemetryInspectorOwners,
  type GameTelemetryInspectorOwner,
  type GameTelemetryInspectorOwners,
} from "./listGameTelemetryInspectorOwners.js";
export {
  readGameTelemetryFieldHistory,
  readGameTelemetryFieldHistoryInputSchema,
  type GameTelemetryFieldHistory,
  type GameTelemetryFieldHistoryStep,
  type ReadGameTelemetryFieldHistoryInput,
} from "./readGameTelemetryFieldHistory.js";
export {
  watchGameTelemetryInspectorStates,
  watchGameTelemetryInspectorStatesInputSchema,
  type WatchGameTelemetryInspectorStatesInput,
} from "./watchGameTelemetryInspectorStates.js";
