import { CapabilityId, ConnectorId } from "@sam-monorepo/domain";

/**
 * The German names of the capabilities, also of the deprecated capabilities:
 * old audit events and revoked grants still name them
 */
export const CAPABILITY_LABELS: Readonly<Record<CapabilityId, string>> = {
  [CapabilityId.LogEntries]: "Game Logs",
  [CapabilityId.PlayerVitals]: "Vitalwerte",
  [CapabilityId.ShipStatus]: "Schiffsstatus",
  [CapabilityId.PlayerStatus]: "Spieler- und Schiffsstatus",
  [CapabilityId.WalletBalance]: "Kontostand",
};

/** The German names of the connectors of the catalog */
export const CONNECTOR_LABELS: Readonly<Record<ConnectorId, string>> = {
  [ConnectorId.LogFile]: "Game Logs",
  [ConnectorId.Grpc]: "Telemetry (gRPC)",
};

export const formatCapabilityLabels = (
  capabilityIds: readonly CapabilityId[],
) =>
  capabilityIds
    .map((capabilityId) => CAPABILITY_LABELS[capabilityId])
    .join(", ");
