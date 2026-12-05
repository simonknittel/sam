import { CONNECTOR_CATALOG, type AnnounceContent } from "@sam-monorepo/domain";

export type AnnouncedConnector = AnnounceContent["connectors"][number];

/**
 * The capabilities of the connector in the catalog and in the announcement.
 * The gRPC connector announces no capabilities: the relay derives them from
 * its frames. A connector of an older release can announce deprecated
 * capabilities.
 */
export const getSuppliedCapabilityIds = (connector: AnnouncedConnector) =>
  new Set([
    ...CONNECTOR_CATALOG[connector.id].capabilityIds,
    ...connector.capabilities.map((capability) => capability.id),
  ]);

/**
 * The capabilities that leave the machine of a runtime: a connector of the
 * runtime supplies them, and the local access layer of the runtime lets them
 * leave the machine
 */
export const getSharedCapabilityIds = (announcement: AnnounceContent) => {
  const suppliedCapabilityIds = new Set(
    announcement.connectors.flatMap((connector) => [
      ...getSuppliedCapabilityIds(connector),
    ]),
  );

  return new Set(
    announcement.local_access_layer.capability_rules
      .filter(
        (rule) => rule.is_on && suppliedCapabilityIds.has(rule.capability_id),
      )
      .map((rule) => rule.capability_id),
  );
};
