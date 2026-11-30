import { prisma } from "@sam-monorepo/database";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  PLAYER_VITALS_CAPABILITY,
  SHIP_STATUS_CAPABILITY,
  StateReadAccess,
  type StateValue,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test, vi } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  createClearedCitizen,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  getTimeBeforeNow,
  HOUR_MILLISECONDS,
  PLAYER_VITALS_VALUE,
  SHIP_STATUS_VALUE,
  toCitizenGrantee,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  readCurrentStates,
  readCurrentStatesInputSchema,
} from "./readCurrentStates.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

/** The permissions of a viewer of the lineup status and of an owner */
const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

beforeEach(async () => {
  await truncateAllTables();
});

/** A current state without the use case of the upload */
const createCurrentStateRow = (
  ownerId: string,
  stateValue: StateValue,
  observedAt: Date,
  runtimeId = RUNTIME_ID,
) =>
  prisma.remoteControlProgramCurrentState.create({
    data: {
      ownerId,
      capabilityId: stateValue.capability_id,
      connectorId: ConnectorId.Grpc,
      runtimeId,
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilityVersion: stateValue.capability_version,
      value: stateValue.value,
      gameEnvironment: "LIVE",
      gameBuild: null,
      observedAt,
      receivedAt: observedAt,
    },
  });

const playerVitals = (heartRate: number): StateValue => ({
  capability_id: CapabilityId.PlayerVitals,
  capability_version: PLAYER_VITALS_CAPABILITY.version,
  value: { ...PLAYER_VITALS_VALUE, heart_rate: heartRate },
});

const SHIP_STATUS: StateValue = {
  capability_id: CapabilityId.ShipStatus,
  capability_version: SHIP_STATUS_CAPABILITY.version,
  value: SHIP_STATUS_VALUE,
};

const read = (
  viewer: Actor,
  ownerCitizenIds: string[],
  capabilityIds: CapabilityId[] = [
    CapabilityId.PlayerVitals,
    CapabilityId.ShipStatus,
  ],
  context = createTestApplicationContext().context,
) =>
  readCurrentStates(
    context,
    viewer,
    readCurrentStatesInputSchema.parse({
      owner_citizen_ids: ownerCitizenIds,
      capability_ids: capabilityIds,
    }),
  );

/** The capability, the access and the heart rate or the class name of each entry */
const summarize = ({ states }: Awaited<ReturnType<typeof read>>) =>
  states.map(({ ownerId, capabilityId, access, state }) => ({
    ownerId,
    capabilityId,
    access,
    value: state?.value ?? null,
  }));

test("gives the owner the newest own value of all runtimes, and no value for a capability without a valid one", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  await createCurrentStateRow(
    ownerId,
    playerVitals(70),
    getTimeBeforeNow(2_000),
  );
  await createCurrentStateRow(
    ownerId,
    playerVitals(80),
    getTimeBeforeNow(1_000),
    OTHER_RUNTIME_ID,
  );
  // A stored value of the current version in an earlier form, which the catalog does not accept
  const outdatedValue = {
    vehicle: {
      class_name: "AEGS_Tiburon",
      speed: 975,
      hydrogen_fuel: 0.94,
      boost_capacity: 0.5,
      g_load: 1.2,
      altitude_above_ground: null,
    },
  };
  await prisma.remoteControlProgramCurrentState.create({
    data: {
      ownerId,
      capabilityId: CapabilityId.ShipStatus,
      connectorId: ConnectorId.Grpc,
      runtimeId: RUNTIME_ID,
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilityVersion: SHIP_STATUS_CAPABILITY.version,
      value: outdatedValue,
      observedAt: TEST_NOW,
      receivedAt: TEST_NOW,
    },
  });
  const warn = vi.fn();
  const { context } = createTestApplicationContext({
    log: { info: vi.fn(), warn, error: vi.fn() },
  });

  const snapshot = await read(owner, [ownerId], undefined, context);

  expect(snapshot.serverTime).toEqual(TEST_NOW);
  expect(snapshot.states).toEqual([
    {
      ownerId,
      capabilityId: CapabilityId.PlayerVitals,
      access: StateReadAccess.Granted,
      state: {
        capability_id: CapabilityId.PlayerVitals,
        capability_version: PLAYER_VITALS_CAPABILITY.version,
        value: { ...PLAYER_VITALS_VALUE, heart_rate: 80 },
        owner_id: ownerId,
        connector_id: ConnectorId.Grpc,
        observed_at: getTimeBeforeNow(1_000).toISOString(),
        received_at: getTimeBeforeNow(1_000).toISOString(),
        game_environment: "LIVE",
        game_build: null,
      },
    },
    {
      ownerId,
      capabilityId: CapabilityId.ShipStatus,
      access: StateReadAccess.Granted,
      state: null,
    },
  ]);
  // Only the paths of the problems, never the value
  expect(warn.mock.calls).toEqual([
    [
      "A stored current state does not match the catalog",
      {
        ownerCitizenId: ownerId,
        capabilityId: CapabilityId.ShipStatus,
        capabilityVersion: SHIP_STATUS_CAPABILITY.version,
        issuePaths: [
          "value.vehicle.name",
          "value.vehicle.countermeasures",
          "value.vehicle.power",
          "value.vehicle.has_lights_on",
          "value.vehicle.is_decoupled",
          "value.vehicle.master_mode_lamp",
        ],
      },
    ],
  ]);
});

test("skips a stored value of an older version of the capability without a warning, and warns about a newer version", async () => {
  const owner = await createCitizenActor("owner", STATE_PERMISSIONS);
  const ownerId = owner.citizen!.id;
  // Each value also matches the current schema: only the version differs.
  // Version 1 is from before the release of the current versions. A version
  // above the catalog is not expected, for example after the rollback of a
  // release.
  const newerVersion = PLAYER_VITALS_CAPABILITY.version + 1;
  for (const [capabilityId, capabilityVersion, value] of [
    [CapabilityId.PlayerVitals, newerVersion, PLAYER_VITALS_VALUE],
    [CapabilityId.ShipStatus, 1, { vehicle: null }],
  ] as const)
    await prisma.remoteControlProgramCurrentState.create({
      data: {
        ownerId,
        capabilityId,
        connectorId: ConnectorId.Grpc,
        runtimeId: RUNTIME_ID,
        connectorVersion: 1,
        capabilityVersion,
        value,
        observedAt: TEST_NOW,
        receivedAt: TEST_NOW,
      },
    });
  const warn = vi.fn();
  const { context } = createTestApplicationContext({
    log: { info: vi.fn(), warn, error: vi.fn() },
  });

  const snapshot = await read(owner, [ownerId], undefined, context);

  expect(snapshot.states).toEqual(
    [CapabilityId.PlayerVitals, CapabilityId.ShipStatus].map(
      (capabilityId) => ({
        ownerId,
        capabilityId,
        access: StateReadAccess.Granted,
        state: null,
      }),
    ),
  );
  expect(warn.mock.calls).toEqual([
    [
      "A stored current state does not match the catalog",
      {
        ownerCitizenId: ownerId,
        capabilityId: CapabilityId.PlayerVitals,
        capabilityVersion: newerVersion,
        issuePaths: ["capability_version"],
      },
    ],
  ]);
});

test("gives a viewer the values of a valid grant, and tells not_shared without a grant", async () => {
  const sharingOwner = await createClearedCitizen("sharing", STATE_PERMISSIONS);
  const otherOwner = await createClearedCitizen("other", STATE_PERMISSIONS);
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  // A grant to everyone for `player_vitals` only, since one hour ago
  await createShareGrantRow(
    sharingOwner.id,
    EVERYONE_GRANTEE,
    { startsAt: getTimeBeforeNow(HOUR_MILLISECONDS) },
    [CapabilityId.PlayerVitals],
  );
  // A grant for `ship_status` to a different citizen
  await createShareGrantRow(
    otherOwner.id,
    toCitizenGrantee(sharingOwner.id),
    { startsAt: getTimeBeforeNow(HOUR_MILLISECONDS) },
    [CapabilityId.ShipStatus],
  );
  await createCurrentStateRow(sharingOwner.id, playerVitals(70), TEST_NOW);
  await createCurrentStateRow(sharingOwner.id, SHIP_STATUS, TEST_NOW);
  await createCurrentStateRow(otherOwner.id, playerVitals(90), TEST_NOW);
  await createCurrentStateRow(otherOwner.id, SHIP_STATUS, TEST_NOW);

  expect(
    summarize(await read(viewer, [sharingOwner.id, otherOwner.id])),
  ).toEqual([
    {
      ownerId: sharingOwner.id,
      capabilityId: CapabilityId.PlayerVitals,
      access: StateReadAccess.Granted,
      value: playerVitals(70).value,
    },
    {
      ownerId: sharingOwner.id,
      capabilityId: CapabilityId.ShipStatus,
      access: StateReadAccess.NotShared,
      value: null,
    },
    {
      ownerId: otherOwner.id,
      capabilityId: CapabilityId.PlayerVitals,
      access: StateReadAccess.NotShared,
      value: null,
    },
    {
      ownerId: otherOwner.id,
      capabilityId: CapabilityId.ShipStatus,
      access: StateReadAccess.NotShared,
      value: null,
    },
  ]);

  // A grant gives no value from before its start (decision 8)
  await prisma.remoteControlProgramCurrentState.updateMany({
    where: { ownerId: sharingOwner.id },
    data: { observedAt: getTimeBeforeNow(2 * HOUR_MILLISECONDS) },
  });
  expect(
    summarize(
      await read(viewer, [sharingOwner.id], [CapabilityId.PlayerVitals]),
    ),
  ).toEqual([
    {
      ownerId: sharingOwner.id,
      capabilityId: CapabilityId.PlayerVitals,
      access: StateReadAccess.Granted,
      value: null,
    },
  ]);

  // Admin mode replaces the permission, but not a grant
  const admin = await createClearedCitizen("admin", ["login;manage"]);
  expect(
    summarize(
      await read(
        createTestActor({
          userId: admin.userId!,
          citizen: admin,
          adminMode: true,
        }),
        [otherOwner.id],
        [CapabilityId.PlayerVitals],
      ),
    ),
  ).toEqual([
    {
      ownerId: otherOwner.id,
      capabilityId: CapabilityId.PlayerVitals,
      access: StateReadAccess.NotShared,
      value: null,
    },
  ]);
});

test("gives no data without the permission, to an admin who assumes the viewer, and when the switch is off", async () => {
  const owner = await createClearedCitizen("owner", STATE_PERMISSIONS);
  await createShareGrantRow(owner.id, EVERYONE_GRANTEE, undefined, [
    CapabilityId.PlayerVitals,
  ]);
  const viewer = await createCitizenActor("viewer", STATE_PERMISSIONS);
  const createViewerActor = (
    options: Omit<Parameters<typeof createTestActor>[0], "userId" | "citizen">,
  ) =>
    createTestActor({
      userId: viewer.userId,
      citizen: viewer.citizen,
      ...options,
    });

  await expect(
    read(createViewerActor({ permissionStrings: ["login;manage"] }), [
      owner.id,
    ]),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
  await expect(
    read(
      createViewerActor({
        permissionStrings: STATE_PERMISSIONS,
        assumedByAdminId: "admin-user",
      }),
      [owner.id],
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.AssumedUser),
  );
  await expect(
    read(
      viewer,
      [owner.id],
      [CapabilityId.PlayerVitals],
      createTestApplicationContext({
        isRemoteControlProgramTurnedOff: async () => true,
      }).context,
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff),
  );
});
