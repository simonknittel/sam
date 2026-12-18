import {
  CapabilityId,
  GAME_ACTION_NAMES,
  GrantOperation,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  createCitizenActor,
  createHistoryGrantRow,
  createShareGrantRow,
  ONE_HOUR_AGO,
  toCitizenGrantee,
} from "../../test/remoteControlProgram.js";
import { ForbiddenError } from "../errors.js";
import { RemoteControlProgramErrorMessage } from "../remoteControlProgram/index.js";
import { listGameTelemetryInspectorOwners } from "./listGameTelemetryInspectorOwners.js";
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
