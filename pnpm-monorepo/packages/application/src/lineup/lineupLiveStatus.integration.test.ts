import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  LOCATION_CAPABILITY,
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
  LOCATION_VALUE,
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

test("the lineup status reads only its own states, with the grants of the owners", async () => {
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  const [sharingOwner, otherOwner] = await Promise.all(
    ["sharingOwner", "otherOwner"].map((handle) =>
      createClearedCitizen(handle, STATE_PERMISSIONS),
    ),
  );
  await createShareGrantRow(sharingOwner!.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerStatus,
  ]);
  const states = [
    { capability: PLAYER_STATUS_CAPABILITY, value: PLAYER_STATUS_VALUE },
    { capability: LOCATION_CAPABILITY, value: LOCATION_VALUE },
  ];
  await prisma.remoteControlProgramCurrentState.createMany({
    data: [sharingOwner!, otherOwner!].flatMap((owner) =>
      states.map(({ capability, value }) => ({
        ownerId: owner.id,
        capabilityId: capability.id,
        connectorId: ConnectorId.Grpc,
        runtimeId: RUNTIME_ID,
        connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
        capabilityVersion: capability.version,
        mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
        value,
        gameEnvironment: "LIVE",
        observedAt: TEST_NOW,
        receivedAt: TEST_NOW,
      })),
    ),
  });
  const ownerCitizenIds = [sharingOwner!.id, otherOwner!.id];

  // The deprecated states and the states of other consumers are not a part of the lineup status
  for (const capabilityId of [
    CapabilityId.PlayerVitals,
    CapabilityId.ShipStatus,
    CapabilityId.WalletBalance,
  ])
    expect(parseInput(ownerCitizenIds, [capabilityId]).success).toBe(false);

  const input = parseInput(ownerCitizenIds, [
    CapabilityId.PlayerStatus,
    CapabilityId.Location,
  ]);
  expect(input.success).toBe(true);
  const snapshot = await watchLineupLiveStatus(
    createTestApplicationContext().context,
    viewer,
    input.data!,
  );

  expect(snapshot.renewal.status).toBe(WatchLeaseRenewal.NotRequested);
  // The owner shares the player status, but not the location
  expect(snapshot.states).toHaveLength(4);
  for (const state of snapshot.states)
    expect(state).toMatchObject(
      state.ownerId === sharingOwner!.id &&
        state.capabilityId === CapabilityId.PlayerStatus
        ? {
            access: StateReadAccess.Granted,
            state: { value: PLAYER_STATUS_VALUE, game_environment: "LIVE" },
          }
        : { access: StateReadAccess.NotShared, state: null },
    );
});
