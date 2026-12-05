import {
  CAPABILITY_CATALOG,
  CONNECTOR_CATALOG,
  isCatalogCapabilityId,
  type AnnounceContent,
} from "@sam-monorepo/domain";
import {
  getSharedCapabilityIds,
  getSuppliedCapabilityIds,
  type AnnouncedConnector,
} from "./sharedCapabilities";

/**
 * The relay service refuses the uploads of an older version. A deprecated
 * capability has no version in the catalog: only a connector of an older
 * version announces it.
 */
const isOutdated = (connector: AnnouncedConnector) =>
  connector.version < CONNECTOR_CATALOG[connector.id].version ||
  connector.capabilities.some(
    (capability) =>
      isCatalogCapabilityId(capability.id) &&
      capability.version < CAPABILITY_CATALOG[capability.id].version,
  );

/**
 * A connector of an older version is active: at least one of its
 * capabilities leaves the machine. Thus SAM does not get all data of the
 * runtime until the owner updates it.
 */
export const hasOutdatedActiveConnector = (announcement: AnnounceContent) => {
  const sharedCapabilityIds = getSharedCapabilityIds(announcement);

  return announcement.connectors.some(
    (connector) =>
      isOutdated(connector) &&
      [...getSuppliedCapabilityIds(connector)].some((capabilityId) =>
        sharedCapabilityIds.has(capabilityId),
      ),
  );
};
