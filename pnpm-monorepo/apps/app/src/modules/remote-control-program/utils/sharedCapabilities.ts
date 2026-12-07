import { CONNECTOR_CATALOG, type AnnounceContent } from "@sam-monorepo/domain";

export type AnnouncedConnector = AnnounceContent["connectors"][number];

/**
 * The capabilities of the connector in the catalog and in the announcement.
 * The gRPC connector announces no capabilities: the relay derives them from
 * its frames.
 */
export const getSuppliedCapabilityIds = (connector: AnnouncedConnector) =>
  new Set([
    ...CONNECTOR_CATALOG[connector.id].capabilityIds,
    ...connector.capabilities.map((capability) => capability.id),
  ]);

/**
 * The capabilities that leave the machine of a runtime: a connector of the
 * runtime supplies them, and the local access layer of the runtime lets them
 * leave the machine. A rule of a connector lets all of its capabilities of
 * the catalog leave the machine.
 */
export const getSharedCapabilityIds = (announcement: AnnounceContent) => {
  const { capability_rules, connector_rules } = announcement.local_access_layer;
  const suppliedCapabilityIds = new Set(
    announcement.connectors.flatMap((connector) => [
      ...getSuppliedCapabilityIds(connector),
    ]),
  );
  const announcedConnectorIds = new Set(
    announcement.connectors.map((connector) => connector.id),
  );

  return new Set([
    ...capability_rules
      .filter(
        (rule) => rule.is_on && suppliedCapabilityIds.has(rule.capability_id),
      )
      .map((rule) => rule.capability_id),
    ...connector_rules
      .filter(
        (rule) => rule.is_on && announcedConnectorIds.has(rule.connector_id),
      )
      .flatMap((rule) => CONNECTOR_CATALOG[rule.connector_id].capabilityIds),
  ]);
};
