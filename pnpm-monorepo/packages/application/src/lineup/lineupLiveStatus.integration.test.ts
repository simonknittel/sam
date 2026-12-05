import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  PLAYER_STATUS_CAPABILITY,
  StateReadAccess,
  WatchLeaseRenewal,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  createCitizenActor,
  createClearedCitizen,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  GRPC_FRAME_FIXTURES,
  PLAYER_STATUS_VALUE,
} from "../../test/remoteControlProgram.js";
import {
  watchLineupLiveStatus,
  watchLineupLiveStatusInputSchema,
} from "./lineupLiveStatus.js";

const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

beforeEach(async () => {
  await truncateAllTables();
});

const parseInput = (ownerCitizenIds: string[], capabilityIds: CapabilityId[]) =>
  watchLineupLiveStatusInputSchema.safeParse({
    consumer_id: crypto.randomUUID(),
    owner_citizen_ids: ownerCitizenIds,
    capability_ids: capabilityIds,
    renew_lease: false,
  });

test("the lineup status reads only player_status, with the grants of the owners", async () => {
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  const [sharingOwner, otherOwner] = await Promise.all(
    ["sharingOwner", "otherOwner"].map((handle) =>
      createClearedCitizen(handle, STATE_PERMISSIONS),
    ),
  );
  await createShareGrantRow(sharingOwner!.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  for (const owner of [sharingOwner!, otherOwner!])
    await prisma.remoteControlProgramCurrentState.create({
      data: {
        ownerId: owner.id,
        capabilityId: CapabilityId.PlayerStatus,
        connectorId: ConnectorId.Grpc,
        runtimeId: RUNTIME_ID,
        connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
        capabilityVersion: PLAYER_STATUS_CAPABILITY.version,
        mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
        value: PLAYER_STATUS_VALUE,
        gameEnvironment: "LIVE",
        observedAt: TEST_NOW,
        receivedAt: TEST_NOW,
      },
    });
  const ownerCitizenIds = [sharingOwner!.id, otherOwner!.id];

  // The deprecated states and the states of other consumers are not a part of the lineup status
  for (const capabilityId of [
    CapabilityId.PlayerVitals,
    CapabilityId.ShipStatus,
    CapabilityId.WalletBalance,
  ])
    expect(parseInput(ownerCitizenIds, [capabilityId]).success).toBe(false);

  const input = parseInput(ownerCitizenIds, [CapabilityId.PlayerStatus]);
  expect(input.success).toBe(true);
  const snapshot = await watchLineupLiveStatus(
    createTestApplicationContext().context,
    viewer,
    input.data!,
  );

  expect(snapshot).toMatchObject({
    renewal: { status: WatchLeaseRenewal.NotRequested },
    states: [
      {
        ownerId: sharingOwner!.id,
        capabilityId: CapabilityId.PlayerStatus,
        access: StateReadAccess.Granted,
        state: { value: PLAYER_STATUS_VALUE, game_environment: "LIVE" },
      },
      {
        ownerId: otherOwner!.id,
        capabilityId: CapabilityId.PlayerStatus,
        access: StateReadAccess.NotShared,
        state: null,
      },
    ],
  });
});
