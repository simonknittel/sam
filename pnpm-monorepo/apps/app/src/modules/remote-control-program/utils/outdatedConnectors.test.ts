import {
  CONNECTOR_CATALOG,
  ConnectorId,
  type AnnounceContent,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { hasOutdatedActiveConnector } from "./outdatedConnectors";
import { getSharedCapabilityIds } from "./sharedCapabilities";

const GRPC_VERSION = CONNECTOR_CATALOG[ConnectorId.Grpc].version;

/**
 * The gRPC connector announces no capabilities. Its switch is a rule of the
 * connector.
 */
const createAnnouncement = (
  isOn: boolean,
  version = GRPC_VERSION,
): AnnounceContent => ({
  connectors: [{ id: ConnectorId.Grpc, version, capabilities: [] }],
  local_access_layer: {
    capability_rules: [],
    connector_rules: [{ connector_id: ConnectorId.Grpc, is_on: isOn }],
    action_rules: [],
  },
});

const createOlderAnnouncement = (isOn: boolean) =>
  createAnnouncement(isOn, GRPC_VERSION - 1);

test("the rule of the gRPC connector shares all of its capabilities of the catalog", () => {
  expect(getSharedCapabilityIds(createAnnouncement(true))).toEqual(
    new Set(CONNECTOR_CATALOG[ConnectorId.Grpc].capabilityIds),
  );
  expect(getSharedCapabilityIds(createAnnouncement(false))).toEqual(new Set());
});

describe("hasOutdatedActiveConnector", () => {
  test("finds an older version of a connector whose data leaves the machine", () => {
    expect(hasOutdatedActiveConnector(createOlderAnnouncement(true))).toBe(
      true,
    );
    expect(hasOutdatedActiveConnector(createAnnouncement(true))).toBe(false);
  });

  test("ignores an older version of a connector whose data stays on the machine", () => {
    expect(hasOutdatedActiveConnector(createOlderAnnouncement(false))).toBe(
      false,
    );
  });
});
