import { prisma } from "@sam-monorepo/database";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  PLAYER_VITALS_CAPABILITY,
  SHIP_STATUS_CAPABILITY,
  WALLET_BALANCE_CAPABILITY,
  type ShipStatusValue,
  type StateValuesContent,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  getTimeAfterNow,
  getTimeBeforeNow,
  GRPC_ANNOUNCEMENT,
  PLAYER_VITALS_VALUE,
  SHIP_STATUS_VALUE,
  TURRET_SHIP_STATUS_VALUE,
  WALLET_BALANCE_VALUE,
} from "../../../test/remoteControlProgram.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  IgnoredStateValueReason,
  publishStateValues,
  type PublishStateValuesInput,
} from "./publishStateValues.js";
import { StateUploadMemory } from "./stateUploadMemory.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

/** The game environment of the gRPC connector of LIVE 4.10.3 */
const LIVE_CONTEXT = { game_environment: "LIVE", game_build: null } as const;

type StateValueOfContent = StateValuesContent["values"][number];

beforeEach(async () => {
  await truncateAllTables();
});

const createOwner = () =>
  createCitizenActor("owner", ["login;manage", "remoteControlProgram;use"]);

const playerVitals = (
  observedAt: Date,
  heartRate = PLAYER_VITALS_VALUE.heart_rate,
): StateValueOfContent => ({
  capability_id: CapabilityId.PlayerVitals,
  capability_version: PLAYER_VITALS_CAPABILITY.version,
  value: { ...PLAYER_VITALS_VALUE, heart_rate: heartRate },
  observed_at: observedAt.toISOString(),
  ...LIVE_CONTEXT,
});

const createInput = (
  values: StateValueOfContent[],
  {
    runtimeId = RUNTIME_ID,
    announcement = GRPC_ANNOUNCEMENT,
  }: {
    readonly runtimeId?: string;
    readonly announcement?: PublishStateValuesInput["announcement"];
  } = {},
): PublishStateValuesInput => ({
  runtime_id: runtimeId,
  announcement,
  content: {
    connector_id: ConnectorId.Grpc,
    connector_version: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
    values,
  },
});

const findCurrentStates = () =>
  prisma.remoteControlProgramCurrentState.findMany({
    orderBy: [{ capabilityId: "asc" }, { runtimeId: "asc" }],
    select: {
      ownerId: true,
      capabilityId: true,
      connectorId: true,
      runtimeId: true,
      connectorVersion: true,
      capabilityVersion: true,
      value: true,
      gameEnvironment: true,
      gameBuild: true,
      observedAt: true,
      receivedAt: true,
      historyRecordedAt: true,
    },
  });

const countHistoryRows = async () => ({
  playerVitals: await prisma.remoteControlProgramPlayerVitalsHistory.count(),
  shipStatus: await prisma.remoteControlProgramShipStatusHistory.count(),
  walletBalance: await prisma.remoteControlProgramWalletBalanceHistory.count(),
});

test("stores the current states and the first history rows with their context", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();
  const observedAt = getTimeBeforeNow(1_000);

  const output = await publishStateValues(
    context,
    owner,
    createInput([
      playerVitals(observedAt),
      {
        capability_id: CapabilityId.ShipStatus,
        capability_version: SHIP_STATUS_CAPABILITY.version,
        value: SHIP_STATUS_VALUE,
        // A time of the observation in the future becomes the time of the arrival
        observed_at: getTimeAfterNow(60_000).toISOString(),
        ...LIVE_CONTEXT,
      },
      {
        capability_id: CapabilityId.WalletBalance,
        capability_version: WALLET_BALANCE_CAPABILITY.version,
        value: WALLET_BALANCE_VALUE,
        observed_at: observedAt.toISOString(),
        game_environment: null,
        game_build: "13220821",
      },
    ]),
  );

  const ownerId = owner.citizen!.id;
  const rowContext = {
    ownerId,
    connectorId: ConnectorId.Grpc,
    runtimeId: RUNTIME_ID,
    connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
    receivedAt: TEST_NOW,
    historyRecordedAt: TEST_NOW,
  };
  expect(await findCurrentStates()).toEqual([
    {
      ...rowContext,
      capabilityId: CapabilityId.PlayerVitals,
      capabilityVersion: PLAYER_VITALS_CAPABILITY.version,
      value: PLAYER_VITALS_VALUE,
      gameEnvironment: "LIVE",
      gameBuild: null,
      observedAt,
    },
    {
      ...rowContext,
      capabilityId: CapabilityId.ShipStatus,
      capabilityVersion: SHIP_STATUS_CAPABILITY.version,
      value: SHIP_STATUS_VALUE,
      gameEnvironment: "LIVE",
      gameBuild: null,
      observedAt: TEST_NOW,
    },
    {
      ...rowContext,
      capabilityId: CapabilityId.WalletBalance,
      capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
      value: WALLET_BALANCE_VALUE,
      gameEnvironment: null,
      gameBuild: "13220821",
      observedAt,
    },
  ]);

  const historyContext = {
    ownerId,
    runtimeId: RUNTIME_ID,
    connectorId: ConnectorId.Grpc,
    connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
    receivedAt: TEST_NOW,
  };
  expect(
    await prisma.remoteControlProgramPlayerVitalsHistory.findMany({
      omit: { id: true },
    }),
  ).toEqual([
    {
      ...historyContext,
      capabilityVersion: PLAYER_VITALS_CAPABILITY.version,
      gameEnvironment: "LIVE",
      gameBuild: null,
      observedAt,
      healthCurrent: 99.85,
      healthMaximum: 100,
      oxygenCurrent: 1,
      oxygenMaximum: 1,
      hungerCurrent: 100,
      hungerMaximum: 100,
      thirstCurrent: 73.69,
      thirstMaximum: 100,
      bodyTemperature: 36.5,
      heartRate: 72,
      gravity: 1,
      pressure: 1,
      locomotion: 3,
      crewRole: 1,
      seatName: "AEGS_Tiburon_SeatDashboard_Pilot_942389233278",
      outsideTemperature: 21,
      hasBreathableAir: true,
    },
  ]);
  expect(
    await prisma.remoteControlProgramShipStatusHistory.findMany({
      omit: { id: true },
    }),
  ).toEqual([
    {
      ...historyContext,
      capabilityVersion: SHIP_STATUS_CAPABILITY.version,
      gameEnvironment: "LIVE",
      gameBuild: null,
      observedAt: TEST_NOW,
      vehicleName: "AEGS_Tiburon_942389233209",
      vehicleClassName: "AEGS_Tiburon",
      vehicleSpeed: 975,
      vehicleHydrogenFuel: 0.94,
      vehicleBoostCapacity: 0.5,
      vehicleGLoad: 1.2,
      vehicleAltitudeAboveGround: null,
      vehicleCountermeasureDecoys: 38,
      vehicleCountermeasureNoise: 18,
      vehiclePowerMain: true,
      vehiclePowerThrusters: true,
      vehiclePowerWeapons: true,
      vehiclePowerShields: false,
      vehicleHasLightsOn: false,
      vehicleIsDecoupled: true,
      vehicleMasterModeLamp: 1,
    },
  ]);
  expect(
    await prisma.remoteControlProgramWalletBalanceHistory.findMany({
      select: { capabilityVersion: true, observedAt: true, balance: true },
    }),
  ).toEqual([
    {
      capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
      observedAt,
      balance: 3_000_000_000n,
    },
  ]);

  const currentStateContext = {
    owner_id: ownerId,
    connector_id: ConnectorId.Grpc,
    received_at: TEST_NOW.toISOString(),
  };
  expect(output).toEqual({
    result: AcknowledgementResult.Accepted,
    states: [
      {
        ...currentStateContext,
        capability_id: CapabilityId.PlayerVitals,
        capability_version: PLAYER_VITALS_CAPABILITY.version,
        value: PLAYER_VITALS_VALUE,
        observed_at: observedAt.toISOString(),
        ...LIVE_CONTEXT,
      },
      {
        ...currentStateContext,
        capability_id: CapabilityId.ShipStatus,
        capability_version: SHIP_STATUS_CAPABILITY.version,
        value: SHIP_STATUS_VALUE,
        observed_at: TEST_NOW.toISOString(),
        ...LIVE_CONTEXT,
      },
      {
        ...currentStateContext,
        capability_id: CapabilityId.WalletBalance,
        capability_version: WALLET_BALANCE_CAPABILITY.version,
        value: WALLET_BALANCE_VALUE,
        observed_at: observedAt.toISOString(),
        game_environment: null,
        game_build: "13220821",
      },
    ],
    historyCapabilityIds: [
      CapabilityId.PlayerVitals,
      CapabilityId.ShipStatus,
      CapabilityId.WalletBalance,
    ],
    ignoredValues: [],
  });
});

/** The database of the tests, which counts the reads of the current states */
const createReadCountingDatabase = () => {
  const counter = { readCount: 0 };
  const countingPrisma = prisma.$extends({
    query: {
      remoteControlProgramCurrentState: {
        findMany: ({ args, query }) => {
          counter.readCount += 1;
          return query(args);
        },
      },
    },
  }) as unknown as typeof prisma;

  return { counter, countingPrisma };
};

test.each([
  {
    memoryKind: "without a memory",
    createMemory: () => null,
    // Each upload reads the current states
    expectedReadCount: 8,
  },
  {
    memoryKind: "with the memory of the relay service",
    createMemory: () => new StateUploadMemory(),
    // The first upload of each runtime after each start of the relay service and after each close of its connection
    expectedReadCount: 4,
  },
])(
  "replaces the current state at each upload, and writes a history row of an owner and a connector only after the history interval, $memoryKind",
  async ({ createMemory, expectedReadCount }) => {
    const owner = await createOwner();
    const { counter, countingPrisma } = createReadCountingDatabase();
    let memory = createMemory();
    const publishAt = (
      secondsAfterNow: number,
      input: PublishStateValuesInput,
    ) =>
      publishStateValues(
        createTestApplicationContext({
          now: getTimeAfterNow(secondsAfterNow * 1_000),
          prisma: countingPrisma,
          stateUploadMemory: memory,
        }).context,
        owner,
        input,
      );
    const valueAt = (secondsAfterNow: number, heartRate: number) =>
      playerVitals(getTimeAfterNow(secondsAfterNow * 1_000), heartRate);

    await publishAt(0, createInput([valueAt(0, 70)]));
    const second = await publishAt(10, createInput([valueAt(10, 80)]));
    expect(second).toMatchObject({ historyCapabilityIds: [] });
    expect(await findCurrentStates()).toMatchObject([
      {
        value: { heart_rate: 80 },
        observedAt: getTimeAfterNow(10_000),
        receivedAt: getTimeAfterNow(10_000),
        historyRecordedAt: TEST_NOW,
      },
    ]);

    // The interval of the history passed: 30 seconds
    const third = await publishAt(30, createInput([valueAt(30, 90)]));
    expect(third).toMatchObject({
      historyCapabilityIds: [CapabilityId.PlayerVitals],
    });

    // A resend after a lost `ack` has the same observation, thus it does not change the time of the arrival
    expect(await publishAt(32, createInput([valueAt(30, 90)]))).toEqual({
      result: AcknowledgementResult.Accepted,
      states: [],
      historyCapabilityIds: [],
      ignoredValues: [
        {
          capabilityId: CapabilityId.PlayerVitals,
          reason: IgnoredStateValueReason.Outdated,
        },
      ],
    });
    // The keep-alive of an unchanged value has a new observation
    expect(await publishAt(34, createInput([valueAt(34, 90)]))).toMatchObject({
      states: [{ value: { heart_rate: 90 } }],
      ignoredValues: [],
    });

    // A restart of the relay service empties the memory
    memory = createMemory();

    // A second runtime of the owner with the same connector: the interval applies to both runtimes
    const otherRuntime = await publishAt(
      45,
      createInput([valueAt(45, 100)], { runtimeId: OTHER_RUNTIME_ID }),
    );
    expect(otherRuntime).toMatchObject({ historyCapabilityIds: [] });

    // A late value of the first runtime with an older observation changes nothing, also after the close of its connection
    const lateOutput = {
      result: AcknowledgementResult.Accepted,
      states: [],
      historyCapabilityIds: [],
      ignoredValues: [
        {
          capabilityId: CapabilityId.PlayerVitals,
          reason: IgnoredStateValueReason.Outdated,
        },
      ],
    };
    expect(await publishAt(50, createInput([valueAt(25, 75)]))).toEqual(
      lateOutput,
    );
    memory?.forgetRuntime(owner.citizen!.id, RUNTIME_ID);
    expect(await publishAt(55, createInput([valueAt(26, 76)]))).toEqual(
      lateOutput,
    );
    expect(counter.readCount).toBe(expectedReadCount);

    expect(await findCurrentStates()).toMatchObject([
      {
        runtimeId: RUNTIME_ID,
        value: { heart_rate: 90 },
        observedAt: getTimeAfterNow(34_000),
        receivedAt: getTimeAfterNow(34_000),
        historyRecordedAt: getTimeAfterNow(30_000),
      },
      {
        runtimeId: OTHER_RUNTIME_ID,
        value: { heart_rate: 100 },
        historyRecordedAt: null,
      },
    ]);
    expect(
      await prisma.remoteControlProgramPlayerVitalsHistory.findMany({
        orderBy: { observedAt: "asc" },
        select: { runtimeId: true, heartRate: true },
      }),
    ).toEqual([
      { runtimeId: RUNTIME_ID, heartRate: 70 },
      { runtimeId: RUNTIME_ID, heartRate: 90 },
    ]);
  },
);

test("stores a ship status without countermeasures and without a vehicle in the history", async () => {
  const owner = await createOwner();
  const shipStatusAt = (
    secondsAfterNow: number,
    value: ShipStatusValue,
  ): StateValueOfContent => ({
    capability_id: CapabilityId.ShipStatus,
    capability_version: SHIP_STATUS_CAPABILITY.version,
    value,
    observed_at: getTimeAfterNow(secondsAfterNow * 1_000).toISOString(),
    ...LIVE_CONTEXT,
  });

  // The history interval passes between the two uploads
  for (const [secondsAfterNow, value] of [
    [0, TURRET_SHIP_STATUS_VALUE],
    [30, { vehicle: null }],
  ] as const)
    await publishStateValues(
      createTestApplicationContext({
        now: getTimeAfterNow(secondsAfterNow * 1_000),
      }).context,
      owner,
      createInput([shipStatusAt(secondsAfterNow, value)]),
    );

  expect(await findCurrentStates()).toMatchObject([
    { capabilityId: CapabilityId.ShipStatus, value: { vehicle: null } },
  ]);
  const vehicleColumns = {
    vehicleName: true,
    vehicleClassName: true,
    vehicleAltitudeAboveGround: true,
    vehicleCountermeasureDecoys: true,
    vehicleCountermeasureNoise: true,
    vehiclePowerMain: true,
    vehiclePowerThrusters: true,
    vehiclePowerWeapons: true,
    vehiclePowerShields: true,
    vehicleHasLightsOn: true,
    vehicleIsDecoupled: true,
    vehicleMasterModeLamp: true,
  } as const;
  expect(
    await prisma.remoteControlProgramShipStatusHistory.findMany({
      orderBy: { observedAt: "asc" },
      select: vehicleColumns,
    }),
  ).toEqual([
    {
      vehicleName: "AEGS_Tiburon_942389233209",
      vehicleClassName: "AEGS_Tiburon",
      vehicleAltitudeAboveGround: 8.45,
      vehicleCountermeasureDecoys: null,
      vehicleCountermeasureNoise: null,
      vehiclePowerMain: true,
      vehiclePowerThrusters: false,
      vehiclePowerWeapons: true,
      vehiclePowerShields: true,
      vehicleHasLightsOn: true,
      vehicleIsDecoupled: false,
      vehicleMasterModeLamp: 2,
    },
    Object.fromEntries(Object.keys(vehicleColumns).map((key) => [key, null])),
  ]);
});

test("moves an old observation into the stale time, and accepts the message", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();
  const playerVitalsInSeat = (seatName: string): StateValueOfContent => ({
    capability_id: CapabilityId.PlayerVitals,
    capability_version: PLAYER_VITALS_CAPABILITY.version,
    value: { ...PLAYER_VITALS_VALUE, seat_name: seatName },
    observed_at: TEST_NOW.toISOString(),
    ...LIVE_CONTEXT,
  });

  await expect(
    publishStateValues(
      context,
      owner,
      createInput([
        playerVitalsInSeat(
          "AEGS_Tiburon_SCItem_Remote_Turret_Seat_942389233220",
        ),
      ]),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    historyCapabilityIds: [CapabilityId.PlayerVitals],
    ignoredValues: [],
  });

  // The clock of the machine is later than the stale time
  await expect(
    publishStateValues(
      context,
      owner,
      createInput([
        {
          capability_id: CapabilityId.WalletBalance,
          capability_version: WALLET_BALANCE_CAPABILITY.version,
          value: WALLET_BALANCE_VALUE,
          observed_at: getTimeBeforeNow(
            WALLET_BALANCE_CAPABILITY.staleAfterMilliseconds + 1,
          ).toISOString(),
          ...LIVE_CONTEXT,
        },
      ]),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    historyCapabilityIds: [CapabilityId.WalletBalance],
    ignoredValues: [],
  });

  expect(await findCurrentStates()).toMatchObject([
    {
      capabilityId: CapabilityId.PlayerVitals,
      value: {
        seat_name: "AEGS_Tiburon_SCItem_Remote_Turret_Seat_942389233220",
      },
    },
    {
      capabilityId: CapabilityId.WalletBalance,
      observedAt: getTimeBeforeNow(
        WALLET_BALANCE_CAPABILITY.staleAfterMilliseconds,
      ),
      receivedAt: TEST_NOW,
    },
  ]);
  expect(await countHistoryRows()).toEqual({
    playerVitals: 1,
    shipStatus: 0,
    walletBalance: 1,
  });

  // A late resend of a value older than the stale time stays older than the
  // newer value of the runtime
  await expect(
    publishStateValues(
      context,
      owner,
      createInput([
        {
          ...playerVitalsInSeat(
            "AEGS_Tiburon_SeatDashboard_Pilot_942389233278",
          ),
          observed_at: getTimeBeforeNow(
            PLAYER_VITALS_CAPABILITY.staleAfterMilliseconds + 10_000,
          ).toISOString(),
        },
      ]),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    ignoredValues: [
      {
        capabilityId: CapabilityId.PlayerVitals,
        reason: IgnoredStateValueReason.Outdated,
      },
    ],
  });
  expect(await findCurrentStates()).toMatchObject([
    {
      capabilityId: CapabilityId.PlayerVitals,
      value: {
        seat_name: "AEGS_Tiburon_SCItem_Remote_Turret_Seat_942389233220",
      },
    },
    { capabilityId: CapabilityId.WalletBalance },
  ]);
});

test("stores a name that ends in the digits of an entity id unchanged", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();
  const className = "AEGS_Tiburon_942389233209";

  await expect(
    publishStateValues(
      context,
      owner,
      createInput([
        {
          capability_id: CapabilityId.ShipStatus,
          capability_version: SHIP_STATUS_CAPABILITY.version,
          value: {
            vehicle: { ...SHIP_STATUS_VALUE.vehicle!, class_name: className },
          },
          observed_at: TEST_NOW.toISOString(),
          ...LIVE_CONTEXT,
        },
      ]),
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: [{ value: { vehicle: { class_name: className } } }],
    ignoredValues: [],
  });

  expect(await findCurrentStates()).toMatchObject([
    { value: { vehicle: { class_name: className } } },
  ]);
  expect(
    await prisma.remoteControlProgramShipStatusHistory.findMany({
      select: { vehicleClassName: true },
    }),
  ).toEqual([{ vehicleClassName: className }]);
});

test("refuses a content that the catalog does not accept and a value that the runtime did not announce", async () => {
  const owner = await createOwner();
  const { context } = createTestApplicationContext();
  const value = playerVitals(TEST_NOW);

  const refusals = [
    {
      // The schema refuses a health below 0
      input: createInput([
        {
          capability_id: CapabilityId.PlayerVitals,
          capability_version: PLAYER_VITALS_CAPABILITY.version,
          value: {
            ...PLAYER_VITALS_VALUE,
            health: { current: -1, maximum: 100 },
          },
          observed_at: TEST_NOW.toISOString(),
          ...LIVE_CONTEXT,
        },
      ]),
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      // The schema refuses the same capability twice
      input: createInput([value, value]),
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      // The released version 1 of `player_vitals`, as a desktop companion of
      // that release sends it: the relay accepts only the current version
      input: {
        ...createInput([value]),
        content: {
          connector_id: ConnectorId.Grpc,
          connector_version: 1,
          values: [
            { ...value, capability_version: 1 } as unknown as typeof value,
          ],
        },
      },
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      // The log file connector supplies no states
      input: {
        ...createInput([value]),
        content: {
          connector_id: ConnectorId.LogFile,
          connector_version: CONNECTOR_CATALOG[ConnectorId.LogFile].version,
          values: [value],
        },
      },
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      // A newer version of the connector than the catalog knows
      input: {
        ...createInput([value]),
        content: {
          connector_id: ConnectorId.Grpc,
          connector_version: CONNECTOR_CATALOG[ConnectorId.Grpc].version + 1,
          values: [value],
        },
      },
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      // No `announce` before the upload
      input: createInput([value], { announcement: null }),
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    },
    {
      // The runtime announced the connector without `player_vitals`
      input: createInput([value], {
        announcement: {
          ...GRPC_ANNOUNCEMENT,
          connectors: GRPC_ANNOUNCEMENT.connectors.map((connector) => ({
            ...connector,
            capabilities: connector.capabilities.filter(
              (capability) => capability.id !== CapabilityId.PlayerVitals,
            ),
          })),
        },
      }),
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    },
  ];

  for (const { input, errorCode } of refusals)
    expect(await publishStateValues(context, owner, input)).toEqual({
      result: AcknowledgementResult.Refused,
      errorCode,
    });

  expect(await findCurrentStates()).toEqual([]);
  expect(await countHistoryRows()).toEqual({
    playerVitals: 0,
    shipStatus: 0,
    walletBalance: 0,
  });
});

test("refuses the upload when the switch turned off the program, and without the permission", async () => {
  const owner = await createOwner();
  const input = createInput([playerVitals(TEST_NOW)]);

  await expect(
    publishStateValues(
      createTestApplicationContext({
        isRemoteControlProgramTurnedOff: async () => true,
      }).context,
      owner,
      input,
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff),
  );

  const withoutPermission = await createCitizenActor("other", ["login;manage"]);
  await expect(
    publishStateValues(
      createTestApplicationContext().context,
      withoutPermission,
      input,
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );

  expect(await findCurrentStates()).toEqual([]);
});
