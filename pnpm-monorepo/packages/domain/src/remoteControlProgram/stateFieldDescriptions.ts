import type { StateCapabilityId } from "./catalog.js";
import { GAME_TELEMETRY_DESCRIPTIONS } from "./gameTelemetryProto/descriptions.js";
import { GRPC_FRAME_FIELD_SOURCES_V4 } from "./grpcFrameMappingV4FieldSources.js";
import { getStateFieldDefinitionPath } from "./stateFields.js";

/**
 * The field sources of the newest mapping. The descriptions also run in the
 * browser, thus they do not import the registry with the decoders. A test
 * compares them with the registry.
 */
export const NEWEST_FIELD_SOURCES = GRPC_FRAME_FIELD_SOURCES_V4;

const LIST_INDEX_PATTERN = /\[\d{1,3}\]/g;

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

  const sources = NEWEST_FIELD_SOURCES[capabilityId][definitionPath] ?? [];
  const descriptions = sources
    .map(getRawFieldDescription)
    .filter((description) => description !== null);
  return descriptions.length > 0 ? descriptions.join("\n\n") : null;
};
