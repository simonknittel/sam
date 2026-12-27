import { describe, expect, test } from "vitest";
import { CapabilityId } from "./catalog.js";
import { GAME_ACTION_NAMES } from "./gameActions.js";
import {
  canRequestGameAction,
  findGrantValidityProblem,
  getEffectiveReadAccess,
  getEffectiveRequestAccess,
  getGrantValidityOfPreset,
  getVisibleTimeRanges,
  GranteeKind,
  GrantOperation,
  GrantValidityPreset,
  GrantValidityProblem,
  isInVisibleTimeRanges,
  ReadAccessRefusal,
  type ReadAccessInput,
  type RequestAccessInput,
  type ShareGrantSource,
} from "./grantAccess.js";

const NOW = new Date("2026-11-23T20:00:00.000Z");
const ONE_HOUR_AGO = new Date("2026-11-23T19:00:00.000Z");
/** The start of the live window */
const EIGHT_HOURS_AGO = new Date("2026-11-23T12:00:00.000Z");
const YESTERDAY = new Date("2026-11-22T20:00:00.000Z");
const IN_ONE_HOUR = new Date("2026-11-23T21:00:00.000Z");
const IN_TWO_HOURS = new Date("2026-11-23T22:00:00.000Z");

const createGrant = (
  overrides: Partial<ShareGrantSource> = {},
): ShareGrantSource => ({
  id: "grant",
  ownerId: "owner",
  granteeKind: GranteeKind.citizen,
  granteeCitizenId: "viewer",
  granteeEventId: null,
  granteeRoles: [],
  excludedCitizens: [],
  capabilityIds: [CapabilityId.LogEntries],
  operations: [GrantOperation.Read],
  actionNames: [],
  startsAt: ONE_HOUR_AGO,
  endsAt: IN_ONE_HOUR,
  revokedAt: null,
  ...overrides,
});

/** Valid from its creation, without an end */
const createHistoryGrant = (
  overrides: Partial<ShareGrantSource> = {},
): ShareGrantSource =>
  createGrant({
    operations: [GrantOperation.ReadHistory],
    startsAt: ONE_HOUR_AGO,
    endsAt: null,
    ...overrides,
  });

const createInput = (
  overrides: Partial<ReadAccessInput> = {},
): ReadAccessInput => ({
  isProgramTurnedOff: false,
  viewer: {
    citizenId: "viewer",
    roleIds: new Set(["pilot"]),
    eventIds: new Set(["operation"]),
    hasRemoteControlProgramUse: true,
  },
  ownerCitizenId: "owner",
  capabilityId: CapabilityId.LogEntries,
  grants: [createGrant()],
  now: NOW,
  ...overrides,
});

const viewer = createInput().viewer;

describe("getEffectiveReadAccess", () => {
  test("the owner sees all own entries without a grant", () => {
    expect(
      getEffectiveReadAccess(
        createInput({ ownerCitizenId: "viewer", grants: [] }),
      ),
    ).toEqual({
      isGranted: true,
      liveTimeRange: { start: null, end: null },
      hasHistory: true,
    });
  });

  test.each([
    [
      "the program is off",
      { isProgramTurnedOff: true },
      ReadAccessRefusal.ProgramTurnedOff,
    ],
    [
      "remoteControlProgram;use is missing",
      { viewer: { ...viewer, hasRemoteControlProgramUse: false } },
      ReadAccessRefusal.RemoteControlProgramPermissionMissing,
    ],
  ])("refuses the owner too when %s", (_, overrides, refusal) => {
    expect(
      getEffectiveReadAccess(
        createInput({ ...overrides, ownerCitizenId: "viewer" }),
      ),
    ).toEqual({ isGranted: false, refusal });
  });

  test.each([
    ["a citizen grant", createGrant()],
    [
      "a grant to one of the roles of the viewer",
      createGrant({
        granteeKind: GranteeKind.role,
        granteeCitizenId: null,
        granteeRoles: [{ roleId: "medic" }, { roleId: "pilot" }],
      }),
    ],
    [
      "a grant to everyone",
      createGrant({
        granteeKind: GranteeKind.everyone,
        granteeCitizenId: null,
      }),
    ],
    [
      "a grant to the members of an event of the viewer",
      createGrant({
        granteeKind: GranteeKind.event_participants,
        granteeCitizenId: null,
        granteeEventId: "operation",
      }),
    ],
  ])("%s shows the entries of its validity period", (_, grant) => {
    expect(getEffectiveReadAccess(createInput({ grants: [grant] }))).toEqual({
      isGranted: true,
      liveTimeRange: { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
      hasHistory: false,
    });
  });

  test.each([
    ["no grant", []],
    [
      "a grant to a different citizen",
      [createGrant({ granteeCitizenId: "x" })],
    ],
    [
      "a grant to roles of different citizens",
      [
        createGrant({
          granteeKind: GranteeKind.role,
          granteeCitizenId: null,
          granteeRoles: [{ roleId: "medic" }, { roleId: "officer" }],
        }),
      ],
    ],
    [
      "a grant whose roles were deleted",
      [createGrant({ granteeKind: GranteeKind.role, granteeCitizenId: null })],
    ],
    [
      "a grant to the members of a different event",
      [
        createGrant({
          granteeKind: GranteeKind.event_participants,
          granteeCitizenId: null,
          granteeEventId: "training",
        }),
      ],
    ],
    [
      "a history grant to the members of an event of the viewer",
      [
        createHistoryGrant({
          granteeKind: GranteeKind.event_participants,
          granteeCitizenId: null,
          granteeEventId: "operation",
        }),
      ],
    ],
    [
      "a live grant and a history grant that exclude the viewer",
      [
        createGrant({
          granteeKind: GranteeKind.role,
          granteeCitizenId: null,
          granteeRoles: [{ roleId: "pilot" }],
          excludedCitizens: [{ citizenId: "x" }, { citizenId: "viewer" }],
        }),
        createHistoryGrant({
          granteeKind: GranteeKind.everyone,
          granteeCitizenId: null,
          excludedCitizens: [{ citizenId: "viewer" }],
        }),
      ],
    ],
    ["a grant of a different owner", [createGrant({ ownerId: "other" })]],
    ["a revoked grant", [createGrant({ revokedAt: ONE_HOUR_AGO })]],
    ["an expired grant", [createGrant({ startsAt: YESTERDAY, endsAt: NOW })]],
    ["a grant that starts later", [createGrant({ startsAt: IN_ONE_HOUR })]],
    ["a grant of a different capability", [createGrant({ capabilityIds: [] })]],
    [
      "a grant for actions",
      [createGrant({ operations: [GrantOperation.Request] })],
    ],
  ])("refuses the access with %s", (_, grants) => {
    expect(getEffectiveReadAccess(createInput({ grants }))).toEqual({
      isGranted: false,
      refusal: ReadAccessRefusal.NoValidGrant,
    });
  });

  test("an exception applies only to its grant and to its citizen", () => {
    const everyoneExcept = (citizenId: string) =>
      createGrant({
        granteeKind: GranteeKind.everyone,
        granteeCitizenId: null,
        startsAt: YESTERDAY,
        excludedCitizens: [{ citizenId }],
      });

    // The range of the grant without the exception
    expect(
      getEffectiveReadAccess(
        createInput({ grants: [everyoneExcept("viewer"), createGrant()] }),
      ),
    ).toMatchObject({ liveTimeRange: { start: ONE_HOUR_AGO } });
    expect(
      getEffectiveReadAccess(createInput({ grants: [everyoneExcept("x")] })),
    ).toMatchObject({ liveTimeRange: { start: YESTERDAY } });
  });

  test("more live grants give one range from the earliest start to the latest end", () => {
    expect(
      getEffectiveReadAccess(
        createInput({
          grants: [
            createGrant({ startsAt: YESTERDAY, endsAt: IN_ONE_HOUR }),
            createGrant({
              granteeKind: GranteeKind.everyone,
              granteeCitizenId: null,
              startsAt: ONE_HOUR_AGO,
              endsAt: null,
            }),
          ],
        }),
      ),
    ).toEqual({
      isGranted: true,
      liveTimeRange: { start: YESTERDAY, end: null },
      hasHistory: false,
    });
  });

  test("a valid history grant gives the history", () => {
    expect(
      getEffectiveReadAccess(createInput({ grants: [createHistoryGrant()] })),
    ).toEqual({ isGranted: true, liveTimeRange: null, hasHistory: true });
    expect(
      getEffectiveReadAccess(
        createInput({
          grants: [createHistoryGrant({ revokedAt: ONE_HOUR_AGO })],
        }),
      ),
    ).toEqual({ isGranted: false, refusal: ReadAccessRefusal.NoValidGrant });
  });
});

/** A grant for actions on `game_actions` to the viewer, for two actions */
const createRequestGrant = (
  overrides: Partial<ShareGrantSource> = {},
): ShareGrantSource =>
  createGrant({
    capabilityIds: [CapabilityId.GameActions],
    operations: [GrantOperation.Request],
    actionNames: ["v_lights_on", "v_lights_off"],
    ...overrides,
  });

const createRequestInput = (
  overrides: Partial<RequestAccessInput> = {},
): RequestAccessInput => ({
  isProgramTurnedOff: false,
  viewer,
  ownerCitizenId: "owner",
  capabilityId: CapabilityId.GameActions,
  grants: [createRequestGrant()],
  now: NOW,
  ...overrides,
});

describe("getEffectiveRequestAccess", () => {
  test("the owner requests all own actions without a grant", () => {
    expect(
      getEffectiveRequestAccess(
        createRequestInput({ ownerCitizenId: "viewer", grants: [] }),
      ),
    ).toEqual({ isGranted: true, actionNames: GAME_ACTION_NAMES });
  });

  test.each([
    [
      "the program is off",
      { isProgramTurnedOff: true },
      ReadAccessRefusal.ProgramTurnedOff,
    ],
    [
      "remoteControlProgram;use is missing",
      { viewer: { ...viewer, hasRemoteControlProgramUse: false } },
      ReadAccessRefusal.RemoteControlProgramPermissionMissing,
    ],
  ])("refuses the owner too when %s", (_, overrides, refusal) => {
    expect(
      getEffectiveRequestAccess(
        createRequestInput({ ...overrides, ownerCitizenId: "viewer" }),
      ),
    ).toEqual({ isGranted: false, refusal });
  });

  test.each([
    ["a citizen grant", createRequestGrant()],
    [
      "a grant to one of the roles of the viewer",
      createRequestGrant({
        granteeKind: GranteeKind.role,
        granteeCitizenId: null,
        granteeRoles: [{ roleId: "pilot" }],
      }),
    ],
    [
      "a grant to everyone",
      createRequestGrant({
        granteeKind: GranteeKind.everyone,
        granteeCitizenId: null,
      }),
    ],
    [
      "a grant to the members of an event of the viewer",
      createRequestGrant({
        granteeKind: GranteeKind.event_participants,
        granteeCitizenId: null,
        granteeEventId: "operation",
      }),
    ],
    ["a grant without an end", createRequestGrant({ endsAt: null })],
  ])("%s gives its actions", (_, grant) => {
    expect(
      getEffectiveRequestAccess(createRequestInput({ grants: [grant] })),
    ).toEqual({
      isGranted: true,
      // In the order of the game
      actionNames: ["v_lights_off", "v_lights_on"],
    });
  });

  test("the valid grants together give their actions, each once, without the unknown names", () => {
    const access = getEffectiveRequestAccess(
      createRequestInput({
        grants: [
          createRequestGrant({ actionNames: ["v_lights_on", "v_eject"] }),
          createRequestGrant({
            granteeKind: GranteeKind.everyone,
            granteeCitizenId: null,
            actionNames: ["v_lights_on", "mobiglas", "removed_action"],
          }),
          // Not valid now
          createRequestGrant({
            actionNames: ["v_self_destruct"],
            revokedAt: ONE_HOUR_AGO,
          }),
        ],
      }),
    );

    expect(access).toEqual({
      isGranted: true,
      actionNames: ["v_lights_on", "mobiglas", "v_eject"],
    });
    expect(canRequestGameAction(access, "v_eject")).toBe(true);
    expect(canRequestGameAction(access, "v_self_destruct")).toBe(false);
  });

  test("the owner can request each own action, a refused viewer none", () => {
    const ownerAccess = getEffectiveRequestAccess(
      createRequestInput({ ownerCitizenId: "viewer", grants: [] }),
    );
    const refusedAccess = getEffectiveRequestAccess(
      createRequestInput({ grants: [] }),
    );

    expect(
      GAME_ACTION_NAMES.every((actionName) =>
        canRequestGameAction(ownerAccess, actionName),
      ),
    ).toBe(true);
    expect(canRequestGameAction(refusedAccess, "v_lights_on")).toBe(false);
  });

  test.each([
    ["no grant", []],
    [
      "a grant to a different citizen",
      [createRequestGrant({ granteeCitizenId: "x" })],
    ],
    [
      "a grant to the members of a different event",
      [
        createRequestGrant({
          granteeKind: GranteeKind.event_participants,
          granteeCitizenId: null,
          granteeEventId: "training",
        }),
      ],
    ],
    [
      "a grant of a different owner",
      [createRequestGrant({ ownerId: "other" })],
    ],
    ["a revoked grant", [createRequestGrant({ revokedAt: ONE_HOUR_AGO })]],
    [
      "an expired grant",
      [createRequestGrant({ startsAt: YESTERDAY, endsAt: NOW })],
    ],
    [
      "a grant that starts later",
      [createRequestGrant({ startsAt: IN_ONE_HOUR })],
    ],
    [
      "a grant of a different capability",
      [createRequestGrant({ capabilityIds: [CapabilityId.PlayerStatus] })],
    ],
    [
      "a live grant",
      [createGrant({ capabilityIds: [CapabilityId.GameActions] })],
    ],
    [
      "a history grant",
      [createHistoryGrant({ capabilityIds: [CapabilityId.GameActions] })],
    ],
    [
      "a grant whose actions the game does not have",
      [createRequestGrant({ actionNames: ["removed_action"] })],
    ],
  ])("refuses the request with %s", (_, grants) => {
    expect(getEffectiveRequestAccess(createRequestInput({ grants }))).toEqual({
      isGranted: false,
      refusal: ReadAccessRefusal.NoValidGrant,
    });
  });
});

describe("getVisibleTimeRanges", () => {
  test.each([
    [
      "a live grant inside the live window gives its period",
      {
        liveTimeRange: { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
        hasHistory: false,
      },
      [{ start: ONE_HOUR_AGO, end: IN_ONE_HOUR }],
    ],
    [
      "a live grant gives no data before the live window",
      { liveTimeRange: { start: YESTERDAY, end: null }, hasHistory: false },
      [{ start: EIGHT_HOURS_AGO, end: null }],
    ],
    [
      "a history grant gives all data before the live window, also from before the grant",
      { liveTimeRange: null, hasHistory: true },
      [{ start: null, end: EIGHT_HOURS_AGO }],
    ],
    [
      "both kinds join when the live grant reaches the live window",
      {
        liveTimeRange: { start: YESTERDAY, end: IN_ONE_HOUR },
        hasHistory: true,
      },
      [{ start: null, end: IN_ONE_HOUR }],
    ],
    [
      "both kinds keep the gap before a live grant inside the live window",
      {
        liveTimeRange: { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
        hasHistory: true,
      },
      [
        { start: null, end: EIGHT_HOURS_AGO },
        { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
      ],
    ],
    [
      "the owner gives all data",
      { liveTimeRange: { start: null, end: null }, hasHistory: true },
      [{ start: null, end: null }],
    ],
  ])("%s", (_, grants, ranges) => {
    expect(getVisibleTimeRanges(grants, NOW)).toEqual(ranges);
  });
});

describe("isInVisibleTimeRanges", () => {
  const ranges = [
    { start: null, end: EIGHT_HOURS_AGO },
    { start: ONE_HOUR_AGO, end: IN_ONE_HOUR },
  ];

  test.each([
    [YESTERDAY, true],
    [EIGHT_HOURS_AGO, false],
    [ONE_HOUR_AGO, true],
    [IN_ONE_HOUR, false],
  ])("%s is visible: %s", (time, isVisible) => {
    expect(isInVisibleTimeRanges(ranges, time)).toBe(isVisible);
  });
});

describe("grant validity", () => {
  test.each([
    [GrantValidityPreset.OneHour, IN_ONE_HOUR],
    [GrantValidityPreset.TwoHours, IN_TWO_HOURS],
    [GrantValidityPreset.NoEnd, null],
  ])("the preset %s starts now", (preset, endsAt) => {
    expect(getGrantValidityOfPreset(preset, NOW, null)).toEqual({
      startsAt: NOW,
      endsAt,
    });
  });

  test("the preset until the end of the event copies the end of the event", () => {
    expect(
      getGrantValidityOfPreset(GrantValidityPreset.EventEnd, NOW, {
        startTime: IN_ONE_HOUR,
        endTime: IN_TWO_HOURS,
      }),
    ).toEqual({ startsAt: NOW, endsAt: IN_TWO_HOURS });
    // Without an end, the event takes the default duration of 4 hours
    expect(
      getGrantValidityOfPreset(GrantValidityPreset.EventEnd, NOW, {
        startTime: ONE_HOUR_AGO,
        endTime: null,
      }),
    ).toEqual({ startsAt: NOW, endsAt: new Date("2026-11-23T23:00:00.000Z") });
  });

  test.each([
    [{ startsAt: EIGHT_HOURS_AGO, endsAt: IN_ONE_HOUR }, null],
    [{ startsAt: EIGHT_HOURS_AGO, endsAt: null }, null],
    [
      { startsAt: YESTERDAY, endsAt: null },
      GrantValidityProblem.StartBeforeLiveWindow,
    ],
    [{ startsAt: IN_ONE_HOUR, endsAt: IN_TWO_HOURS }, null],
    [
      { startsAt: IN_ONE_HOUR, endsAt: IN_ONE_HOUR },
      GrantValidityProblem.EndNotAfterStart,
    ],
    [
      { startsAt: ONE_HOUR_AGO, endsAt: NOW },
      GrantValidityProblem.EndNotInFuture,
    ],
    [
      { startsAt: new Date(Number.NaN), endsAt: null },
      GrantValidityProblem.TimeNotValid,
    ],
  ])("checks the custom validity %o", (validity, problem) => {
    expect(findGrantValidityProblem(validity, NOW)).toBe(problem);
  });
});
