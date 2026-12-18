import { CapabilityId } from "@sam-monorepo/domain";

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
  [CapabilityId.Location]: "Standort",
  [CapabilityId.GameSession]: "Spielsitzung",
  [CapabilityId.GameActions]: "Aktionen im Spiel",
};

/** The German name of the log file connector */
export const LOG_FILE_CONNECTOR_LABEL = "Game Logs";

export const formatCapabilityLabels = (
  capabilityIds: readonly CapabilityId[],
) =>
  capabilityIds
    .map((capabilityId) => CAPABILITY_LABELS[capabilityId])
    .join(", ");
