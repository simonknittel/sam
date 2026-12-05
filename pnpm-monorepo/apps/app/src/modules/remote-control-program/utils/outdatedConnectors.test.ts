import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  type AnnounceContent,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { hasOutdatedActiveConnector } from "./outdatedConnectors";
import { getSharedCapabilityIds } from "./sharedCapabilities";

const GRPC_VERSION = CONNECTOR_CATALOG[ConnectorId.Grpc].version;

/** The gRPC connector of the current version announces no capabilities */
const createAnnouncement = (isOn: boolean): AnnounceContent => ({
  connectors: [
    { id: ConnectorId.Grpc, version: GRPC_VERSION, capabilities: [] },
  ],
  local_access_layer: {
    capability_rules: [
      {
        capability_id: CapabilityId.PlayerStatus,
        is_on: isOn,
        is_filtered: false,
      },
    ],
  },
});

/** An older release announces its capabilities, also the deprecated ones */
const createOlderAnnouncement = (isOn: boolean): AnnounceContent => ({
  connectors: [
    {
      id: ConnectorId.Grpc,
      version: GRPC_VERSION - 1,
      capabilities: [{ id: CapabilityId.PlayerVitals, version: 2 }],
    },
  ],
  local_access_layer: {
    capability_rules: [
      {
        capability_id: CapabilityId.PlayerVitals,
        is_on: isOn,
        is_filtered: false,
      },
    ],
  },
});

test("one rule of the gRPC connector shares all of its capabilities of the catalog", () => {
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
