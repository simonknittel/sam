import type { StateCapabilityId } from "./catalog.js";
import { GAME_TELEMETRY_DESCRIPTIONS } from "./gameTelemetryDescriptions.js";
import { GRPC_FRAME_MAPPING_REGISTRY } from "./grpcFrameMappings.js";
import { getStateFieldDefinitionPath } from "./stateFields.js";

const LIST_INDEX_PATTERN = /\[\d{1,3}\]/g;

/** The newest mapping. An entry "none" does not remove the descriptions. */
const NEWEST_MAPPING =
  GRPC_FRAME_MAPPING_REGISTRY.findLast(({ mapping }) => mapping !== null)
    ?.mapping ?? null;

/**
 * The official description of a field of a raw frame (see `RawFrameField`),
 * for example `weapons.weapons[1].name`. Null for an unknown field.
 */
export const getRawFieldDescription = (officialName: string) => {
  const name = officialName.replaceAll(LIST_INDEX_PATTERN, "");
  return Object.hasOwn(GAME_TELEMETRY_DESCRIPTIONS, name)
    ? (GAME_TELEMETRY_DESCRIPTIONS[name] ?? null)
    : null;
};

/**
 * The official description of a field of a state, for example
 * `vehicle.speed`, from the sources of the newest mapping. Null for a value
 * that comes from SAM and for an unknown field.
 */
export const getStateFieldDescription = (
  capabilityId: StateCapabilityId,
  path: string,
) => {
  const definitionPath = getStateFieldDefinitionPath(capabilityId, path);
  if (definitionPath === undefined) return null;

  const sources =
    NEWEST_MAPPING?.fieldSources[capabilityId][definitionPath] ?? [];
  const descriptions = sources
    .map(getRawFieldDescription)
    .filter((description) => description !== null);
  return descriptions.length > 0 ? descriptions.join("\n\n") : null;
};
