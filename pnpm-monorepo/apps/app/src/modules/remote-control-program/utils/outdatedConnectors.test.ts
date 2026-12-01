import {
  CAPABILITY_CATALOG,
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  type AnnounceContent,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { hasOutdatedActiveConnector } from "./outdatedConnectors";

const createAnnouncement = ({
  grpcVersionOffset,
  isPlayerVitalsOn,
}: {
  readonly grpcVersionOffset: number;
  readonly isPlayerVitalsOn: boolean;
}): AnnounceContent => ({
  connectors: [
    {
      id: ConnectorId.Grpc,
      version: CONNECTOR_CATALOG[ConnectorId.Grpc].version + grpcVersionOffset,
      capabilities: [
        {
          id: CapabilityId.PlayerVitals,
          version: CAPABILITY_CATALOG[CapabilityId.PlayerVitals].version,
        },
      ],
    },
  ],
  local_access_layer: {
    capability_rules: [
      {
        capability_id: CapabilityId.PlayerVitals,
        is_on: isPlayerVitalsOn,
        is_filtered: false,
      },
    ],
  },
});

describe("hasOutdatedActiveConnector", () => {
  test("finds an older version of a connector whose data leaves the machine", () => {
    expect(
      hasOutdatedActiveConnector(
        createAnnouncement({ grpcVersionOffset: -1, isPlayerVitalsOn: true }),
      ),
    ).toBe(true);
    expect(
      hasOutdatedActiveConnector(
        createAnnouncement({ grpcVersionOffset: 0, isPlayerVitalsOn: true }),
      ),
    ).toBe(false);
  });

  test("ignores an older version of a connector whose data stays on the machine", () => {
    expect(
      hasOutdatedActiveConnector(
        createAnnouncement({ grpcVersionOffset: -1, isPlayerVitalsOn: false }),
      ),
    ).toBe(false);
  });
});
