import {
  CapabilityId,
  FieldHistoryRange,
  GAME_ACTION_NAMES,
  GrantOperation,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  createCitizenActor,
  createFieldHistoryPeriod,
  createHistoryGrantRow,
  createShareGrantRow,
  getTimeBeforeNow,
  MINUTE_MILLISECONDS,
  ONE_HOUR_AGO,
  toCitizenGrantee,
} from "../../test/remoteControlProgram.js";
import type { Actor } from "../actor.js";
import { ForbiddenError } from "../errors.js";
import { RemoteControlProgramErrorMessage } from "../remoteControlProgram/index.js";
import { listGameTelemetryInspectorOwners } from "./listGameTelemetryInspectorOwners.js";
import {
  readGameTelemetryFieldHistory,
  readGameTelemetryFieldHistoryInputSchema,
} from "./readGameTelemetryFieldHistory.js";
import { watchGameTelemetryInspectorStatesInputSchema } from "./watchGameTelemetryInspectorStates.js";

/** The Inspector has no permission of its own */
const INSPECTOR_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

beforeEach(async () => {
  await truncateAllTables();
});

test("lists the owners who share a state live or give actions to the viewer, with these actions", async () => {
  const viewer = await createCitizenActor("viewer", INSPECTOR_PERMISSIONS);
  const [statesOwner, actionsOwner, bothOwner, historyOwner, logEntriesOwner] =
    (
      await Promise.all(
        [
          "statesOwner",
          "actionsOwner",
          "bothOwner",
          "historyOwner",
          "logEntriesOwner",
        ].map((handle) => createCitizenActor(handle, INSPECTOR_PERMISSIONS)),
      )
    ).map((owner) => owner.citizen!.id);
  const viewerGrantee = toCitizenGrantee(viewer.citizen!.id);
  const validity = { startsAt: ONE_HOUR_AGO };

  await createShareGrantRow(statesOwner!, viewerGrantee, validity, [
    CapabilityId.Location,
    CapabilityId.PlayerStatus,
  ]);
  await createShareGrantRow(
    actionsOwner!,
    viewerGrantee,
    validity,
    [CapabilityId.GameActions],
    GrantOperation.Request,
    ["v_eject", "v_lights_on"],
  );
  await createShareGrantRow(bothOwner!, viewerGrantee, validity, [
    CapabilityId.GameSession,
  ]);
  await createShareGrantRow(
    bothOwner!,
    viewerGrantee,
    validity,
    [CapabilityId.GameActions],
    GrantOperation.Request,
  );
  // The Inspector shows only live data
  await createHistoryGrantRow(historyOwner!, viewerGrantee, validity, [
    CapabilityId.PlayerStatus,
  ]);
  // Not a state of the Game Telemetry
  await createShareGrantRow(logEntriesOwner!, viewerGrantee);
  const { context } = createTestApplicationContext();

  await expect(
    listGameTelemetryInspectorOwners(context, viewer),
  ).resolves.toEqual({
    viewer: { id: viewer.citizen!.id, handle: "viewer" },
    owners: [
      {
        citizen: { id: actionsOwner, handle: "actionsOwner" },
        liveCapabilityIds: [],
        // In the order of the game
        actionNames: ["v_lights_on", "v_eject"],
      },
      {
        citizen: { id: bothOwner, handle: "bothOwner" },
        liveCapabilityIds: [CapabilityId.GameSession],
        actionNames: GAME_ACTION_NAMES,
      },
      {
        citizen: { id: statesOwner, handle: "statesOwner" },
        // In the order of the catalog
        liveCapabilityIds: [CapabilityId.PlayerStatus, CapabilityId.Location],
        actionNames: [],
      },
    ],
    hasMoreOwners: false,
  });

  await expect(
    listGameTelemetryInspectorOwners(
      context,
      createTestActor({
        userId: viewer.userId,
        citizen: viewer.citizen,
        permissionStrings: ["login;manage"],
      }),
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
});

test("watches the states of one citizen at a time", () => {
  const input = {
    consumer_id: crypto.randomUUID(),
    capability_ids: [CapabilityId.PlayerStatus, CapabilityId.GameSession],
    renew_lease: true,
  };

  expect(
    watchGameTelemetryInspectorStatesInputSchema.safeParse({
      ...input,
      owner_citizen_ids: ["citizen1"],
    }).success,
  ).toBe(true);
  expect(
    watchGameTelemetryInspectorStatesInputSchema.safeParse({
      ...input,
      owner_citizen_ids: ["citizen1", "citizen2"],
    }).success,
  ).toBe(false);
});

test("gives the steps of a number for a graph and the newest changes of the other fields, in the range and the grants of the viewer", async () => {
  const [owner, liveViewer, stranger] = await Promise.all(
    ["owner", "liveViewer", "stranger"].map((handle) =>
      createCitizenActor(handle, INSPECTOR_PERMISSIONS),
    ),
  );
  const ownerId = owner!.citizen!.id;
  await createShareGrantRow(
    ownerId,
    toCitizenGrantee(liveViewer!.citizen!.id),
    { startsAt: getTimeBeforeNow(30 * MINUTE_MILLISECONDS) },
    [CapabilityId.PlayerStatus],
  );
  const minutesAgo = (minutes: number) =>
    getTimeBeforeNow(minutes * MINUTE_MILLISECONDS);
  const capabilityId = CapabilityId.PlayerStatus;
  await createFieldHistoryPeriod(
    ownerId,
    [
      [minutesAgo(600), 100],
      [minutesAgo(50), 80],
      [minutesAgo(10), 90],
    ],
    {
      capabilityId,
      fieldPath: "vitals.health.current",
      endedAt: minutesAgo(5),
    },
  );
  await createFieldHistoryPeriod(
    ownerId,
    [
      [minutesAgo(40), "Cargo run"],
      [minutesAgo(20), null],
    ],
    { capabilityId, fieldPath: "tracked_contract.title", endedAt: TEST_NOW },
  );
  const read = (
    viewer: Actor,
    fieldPath: string,
    range = FieldHistoryRange.EightHours,
  ) =>
    readGameTelemetryFieldHistory(
      createTestApplicationContext().context,
      viewer,
      readGameTelemetryFieldHistoryInputSchema.parse({
        field: {
          owner_citizen_id: ownerId,
          capability_id: capabilityId,
          field_path: fieldPath,
          game_environment: "LIVE",
        },
        range,
      }),
    );

  // The test data has two periods at the same time, each with one field
  await expect(read(owner!, "tracked_contract.title")).resolves.toEqual({
    range: FieldHistoryRange.EightHours,
    ranges: Object.values(FieldHistoryRange),
    start: minutesAgo(480),
    end: TEST_NOW,
    steps: [
      { time: minutesAgo(40), value: "Cargo run", isContinued: false },
      { time: minutesAgo(20), value: null, isContinued: false },
    ],
    isIncomplete: false,
  });
  const health = await read(
    owner!,
    "vitals.health.current",
    FieldHistoryRange.OneDay,
  );
  expect(health.start).toEqual(minutesAgo(24 * 60));
  expect(health.steps).toEqual(
    expect.arrayContaining([
      { time: minutesAgo(600), value: 100, isContinued: false },
      { time: minutesAgo(50), value: 80, isContinued: false },
      { time: minutesAgo(10), value: 90, isContinued: false },
    ]),
  );

  // The value at the start of the grant, without the time of its change
  const liveHealth = await read(liveViewer!, "vitals.health.current");
  expect(liveHealth.steps[0]).toEqual({
    time: minutesAgo(30),
    value: 80,
    isContinued: true,
  });
  // The viewer has no data in this range
  await expect(
    read(liveViewer!, "tracked_contract.title", FieldHistoryRange.SevenDays),
  ).resolves.toMatchObject({
    range: FieldHistoryRange.EightHours,
    ranges: [FieldHistoryRange.OneHour, FieldHistoryRange.EightHours],
    start: minutesAgo(480),
    steps: [
      { time: minutesAgo(30), value: "Cargo run", isContinued: true },
      { time: minutesAgo(20), value: null },
    ],
  });

  await expect(read(stranger!, "vitals.health.current")).resolves.toMatchObject(
    { steps: [] },
  );
});

test("refuses a field without a history", () => {
  for (const [capabilityId, fieldPath] of [
    [CapabilityId.GameSession, "debug.universe_time"],
    [CapabilityId.PlayerStatus, "vehicle"],
    [CapabilityId.PlayerStatus, "balance"],
  ] as const)
    expect(
      readGameTelemetryFieldHistoryInputSchema.safeParse({
        field: {
          owner_citizen_id: "citizen1",
          capability_id: capabilityId,
          field_path: fieldPath,
        },
        range: FieldHistoryRange.OneHour,
      }).success,
      fieldPath,
    ).toBe(false);
});
