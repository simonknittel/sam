import type { Locator, Page } from "@playwright/test";
import {
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  findGrpcFrameMapping,
  GameDeploymentState,
  GameEventType,
  GameLocomotion,
  GameMasterMode,
  GameQuantumTravelState,
  GameSessionState,
  GameVehicleType,
  PLAYER_STATUS_CAPABILITY,
  type GameSessionValue,
  type LifeEvent,
  type LocationValue,
  type PlayerVitals,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import { randomUUID } from "node:crypto";
import { createCurrentStates as createOtherCurrentStates } from "../fixtures/current-states";
import {
  createAppEvent,
  createCitizen,
  createShareGrant,
  futureEvent,
  LINEUP_PERMISSIONS,
  type TestCitizen,
} from "../fixtures/factories";
import { hoverUntilVisible } from "../fixtures/interactions";
import {
  openShareGrantForm,
  openSharingPopover,
  REMOTE_CONTROL_PROGRAM_PERMISSION,
  sharingPopoverSection,
  SharingPopoverSection,
  submitShareGrantForm,
} from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";

/**
 * The column "Live-Status" of the lineup of an event (see "Lineup status" of
 * docs/architecture/remote-control-program/README.md). The current states come from the
 * database: the relay service writes them for a `grpc_frame_block` upload of the
 * desktop companion, which the tests do not run. The frames of the shared
 * test data do not have the values of these tests.
 */

type PrismaClient = Parameters<typeof createCitizen>[0];

const ONE_HOUR_MS = 60 * 60 * 1000;

/** A grenade took the health below 25 */
const WOUNDED_VITALS: PlayerVitals = {
  health: { current: 20, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 15, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: 153.3,
  gravity: 1,
  pressure: 1,
  intoxication_level: 0,
  locomotion: GameLocomotion.Seated,
  crew_role: 1,
  seat_name: "RSI_Apollo_SCItem_SeatDashboard_Pilot_100000000002",
  outside_temperature: 21,
  has_breathable_air: true,
  ambient_radiation_rate: 0,
  player_name: "TestPilot",
  operator_mode: null,
  crime_stat: 0,
};

/** The pilot has used up the decoys */
const FLYING_SHIP: VehicleStatus = {
  name: "RSI Apollo Medivac",
  class_name: "RSI_Apollo_Medivac",
  manufacturer: "Roberts Space Industries",
  type: GameVehicleType.Spaceship,
  speed: 212,
  vertical_speed: 0,
  heading: 90,
  hydrogen_fuel: 0.94,
  quantum_fuel: 0.4,
  boost: { is_engaged: false, output: 0, reserves: 0.5, is_critical: false },
  g_load: 1.2,
  g_load_peak: 2.4,
  altitude_above_ground: null,
  altitude_above_sea_level: null,
  atmospheric_density: 0,
  countermeasures: { decoys: 0, noise: 24 },
  power: {
    main: true,
    thrusters: true,
    weapons: true,
    shields: false,
    coolers: true,
    life_support: true,
    gravity_generators: true,
    sensors: true,
  },
  has_lights_on: true,
  is_landed: false,
  landing_gear: GameDeploymentState.Retracted,
  vtol: null,
  transformation: null,
  doors: null,
  annunciators: null,
  master_mode: { mode: GameMasterMode.Scm, is_spooled: true },
  shields: { total: 0, faces: [0] },
  hull_health: 1,
  flight_settings: {
    coupled: { is_enabled: true, is_active: true },
    esp: { is_enabled: true, is_active: true },
    gravity_compensation: { is_enabled: true, is_active: true },
    g_safe: { is_enabled: true, is_active: true },
    cruise_control: { is_enabled: false, is_active: false },
    speed_limiter: { is_enabled: true, is_active: true },
    proximity_assist: { is_enabled: false, is_active: false },
    landing_proximity_assist: { is_enabled: true, is_active: false },
    stability_assist: { is_enabled: true, is_active: true },
    ifcs_core: { is_enabled: true, is_active: true },
    wind_compensation: { is_enabled: true, is_active: true },
    command_behaviour: { is_enabled: true, is_active: true },
    has_spacebrake_boost: true,
    has_g_safe_off_while_boosting: true,
    has_advanced_hud_scm: true,
    has_advanced_hud_nav: false,
    has_advanced_hud_labels: false,
    has_course_prediction: true,
    has_light_amplification: false,
  },
  quantum_travel: {
    state: GameQuantumTravelState.Idle,
    spool: 0,
    calibration: 0,
    destination: null,
    time_to_arrival_seconds: null,
    distance_meters: null,
  },
};

/** Dead during an EVA: the player sits in no vehicle */
const DEAD_ON_EVA_VITALS: PlayerVitals = {
  ...WOUNDED_VITALS,
  health: { current: 0, maximum: 100 },
  thirst: { current: 100, maximum: 100 },
  heart_rate: 0,
  locomotion: GameLocomotion.Eva,
  crew_role: 0,
  seat_name: null,
  outside_temperature: -273.15,
  has_breathable_air: false,
};

const NO_VEHICLE = null;

/** The game sends the death only as an event: a health of 0 alone is not a death */
const DEATH: LifeEvent = {
  type: GameEventType.ActorDead,
  occurred_at: "2026-12-18T18:00:00.000Z",
};

/** The game version of the frames, with a mapping */
const GAME_VERSION = "5.0.202.10025";

const LOCATION: LocationValue = {
  locations: [
    { id: "NyxSolarSystem", name: "Nyx System" },
    { id: "NyxStar", name: "Nyx" },
    { id: "Nyx_Levski", name: "Levski" },
  ],
  jurisdiction: { id: "PeoplesAlliance", name: "People's Alliance" },
  is_armistice_zone: true,
};

const createGameSession = (state: GameSessionState): GameSessionValue => ({
  state,
  game_mode: "SC_Default",
  debug: {
    frames_per_second: 60,
    frame_time_milliseconds: 16,
    video_memory_used: 10_000,
    video_memory_budget: 24_000,
    ping_milliseconds: 30,
    server_frames_per_second: 20,
    universe_time: 32_000_000_000_000,
    shard: "pub_euw1b_10000000_100",
  },
});

/** The current state as the relay service writes it for a `grpc_frame_block` upload */
const createCurrentStates = (
  prisma: PrismaClient,
  owner: TestCitizen,
  vitals: PlayerVitals | null = WOUNDED_VITALS,
  vehicle: VehicleStatus | null = FLYING_SHIP,
  lastLifeEvent: LifeEvent | null = null,
) => {
  const now = new Date();

  return prisma.remoteControlProgramCurrentState.create({
    data: {
      ownerId: owner.entity.id,
      connectorId: ConnectorId.Grpc,
      runtimeId: randomUUID(),
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      mappingVersion: findGrpcFrameMapping(GAME_VERSION)!.version,
      gameEnvironment: "LIVE",
      observedAt: now,
      receivedAt: now,
      capabilityId: CapabilityId.PlayerStatus,
      capabilityVersion: PLAYER_STATUS_CAPABILITY.version,
      value: {
        vitals,
        vehicle,
        weapons: null,
        tracked_contract: null,
        last_life_event: lastLifeEvent,
      },
    },
  });
};

const STATE_CAPABILITY_IDS = [
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
  CapabilityId.GameSession,
] as const;

/**
 * The trigger of the popover of the live status in the row of the position.
 * Its name starts with the text of the person icon.
 */
const liveStatusTrigger = (page: Page, positionName: string) =>
  page
    .locator(".\\@container")
    .filter({ has: page.getByText(positionName, { exact: true }) })
    .getByRole("button", { name: /^(Vitalwerte|Tot)/ });

/** The icons are decorative: the name of the trigger tells their colors */
const liveStatusIcons = (trigger: Locator) => trigger.locator("svg");

/** The value of the label in the popover. A colored value has a text for screen readers. */
const liveStatusValue = (popover: Locator, label: string) =>
  popover
    .getByRole("term")
    .filter({ hasText: new RegExp(`^${label}$`) })
    .locator("xpath=following-sibling::dd[1]");

/** Not the organizer: the position names of a manager are inputs */
const createLiveStatusEvent = async (prisma: PrismaClient) => {
  const organizer = await createCitizen(prisma, {
    handle: "live-status-organizer",
  });
  const viewer = await createCitizen(prisma, {
    handle: "live-status-viewer",
    permissionStrings: [
      ...LINEUP_PERMISSIONS,
      REMOTE_CONTROL_PROGRAM_PERMISSION,
    ],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Live-Status",
    createdById: organizer.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });

  return { viewer, event };
};

const shareStates = (
  prisma: PrismaClient,
  owner: TestCitizen,
  grantee: TestCitizen,
) =>
  createShareGrant(prisma, {
    ownerId: owner.entity.id,
    granteeCitizenId: grantee.entity.id,
    startsAt: new Date(Date.now() - ONE_HOUR_MS),
    capabilityIds: STATE_CAPABILITY_IDS,
  });

test("the lineup of an event shows the live status of each citizen that the viewer can read", async ({
  page,
  prisma,
  signIn,
}) => {
  const { viewer, event } = await createLiveStatusEvent(prisma);
  const pilot = await createCitizen(prisma, { handle: "live-status-pilot" });
  const gunner = await createCitizen(prisma, { handle: "live-status-gunner" });
  const scout = await createCitizen(prisma, { handle: "live-status-scout" });
  const engineer = await createCitizen(prisma, {
    handle: "live-status-engineer",
  });
  for (const owner of [pilot, scout, engineer])
    await shareStates(prisma, owner, viewer);

  await prisma.eventPosition.createMany({
    data: [
      {
        eventId: event.id,
        name: "Pilot",
        citizenId: pilot.entity.id,
        order: 0,
      },
      {
        eventId: event.id,
        name: "Gunner",
        citizenId: gunner.entity.id,
        order: 1,
      },
      {
        eventId: event.id,
        name: "Scout",
        citizenId: scout.entity.id,
        order: 2,
      },
      { eventId: event.id, name: "Escort", order: 3 },
      {
        eventId: event.id,
        name: "Engineer",
        citizenId: engineer.entity.id,
        order: 4,
      },
    ],
  });

  // The gunner shares nothing, thus the value of the gunner stays hidden
  await createCurrentStates(prisma, pilot);
  await createOtherCurrentStates(prisma, pilot, {
    [CapabilityId.Location]: LOCATION,
  });
  await createCurrentStates(prisma, gunner);
  await createOtherCurrentStates(prisma, gunner, {
    [CapabilityId.Location]: LOCATION,
  });
  // The values of the universe are not correct in the main menu
  await createCurrentStates(prisma, scout);
  await createOtherCurrentStates(prisma, scout, {
    [CapabilityId.Location]: LOCATION,
    [CapabilityId.GameSession]: createGameSession(GameSessionState.FrontEnd),
  });
  await createCurrentStates(
    prisma,
    engineer,
    DEAD_ON_EVA_VITALS,
    NO_VEHICLE,
    DEATH,
  );

  await signIn(viewer.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  // A stale value would be grey: the values are new. The thirst makes the
  // person icon only yellow, thus the health makes it orange.
  const pilotStatus = liveStatusTrigger(page, "Pilot");
  await expect(pilotStatus).toHaveAccessibleName(
    "Vitalwerte kritisch, im Schiff: RSI Apollo Medivac, Schiff auffällig, Standort: Levski",
  );
  await expect(liveStatusIcons(pilotStatus)).toHaveCount(2);
  // The ship icon shows only with a vehicle. The lineup does not tell a
  // missing grant from a missing value.
  for (const [positionName, accessibleName] of [
    ["Gunner", "Vitalwerte: Keine Live-Daten"],
    ["Scout", "Vitalwerte: Keine Live-Daten, Spiel: Hauptmenü"],
  ] as const) {
    const status = liveStatusTrigger(page, positionName);
    await expect(status).toHaveAccessibleName(accessibleName);
    await expect(liveStatusIcons(status)).toHaveCount(1);
  }
  await expect(liveStatusTrigger(page, "Escort")).toHaveCount(0);

  // The death gives a red skull, and no vehicle gives no ship icon
  const engineerStatus = liveStatusTrigger(page, "Engineer");
  await expect(engineerStatus).toHaveAccessibleName("Tot");
  await expect(liveStatusIcons(engineerStatus)).toHaveCount(1);
  await expect(liveStatusIcons(engineerStatus)).toHaveClass(/text-red-500/);
});

test("the popover of the live status shows the vitals and the ship values", async ({
  page,
  prisma,
  signIn,
}) => {
  const { viewer, event } = await createLiveStatusEvent(prisma);
  const pilot = await createCitizen(prisma, { handle: "live-status-pilot" });
  const engineer = await createCitizen(prisma, {
    handle: "live-status-engineer",
  });
  for (const owner of [pilot, engineer])
    await shareStates(prisma, owner, viewer);
  await prisma.eventPosition.createMany({
    data: [
      {
        eventId: event.id,
        name: "Pilot",
        citizenId: pilot.entity.id,
        order: 0,
      },
      {
        eventId: event.id,
        name: "Engineer",
        citizenId: engineer.entity.id,
        order: 1,
      },
    ],
  });
  await createCurrentStates(prisma, pilot);
  await createOtherCurrentStates(prisma, pilot, {
    [CapabilityId.Location]: LOCATION,
    [CapabilityId.GameSession]: createGameSession(GameSessionState.InGame),
  });
  await createCurrentStates(
    prisma,
    engineer,
    DEAD_ON_EVA_VITALS,
    NO_VEHICLE,
    DEATH,
  );

  await signIn(viewer.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  const popover = page.getByRole("dialog", {
    name: "Live-Status von live-status-pilot",
  });
  await hoverUntilVisible(liveStatusTrigger(page, "Pilot"), popover);
  // Each value with limits has its own limits for its color
  for (const [label, text, colorClassName] of [
    ["Gesundheit", "20 / 100 (kritisch)", "text-orange-500"],
    ["Durst", "15 / 100 (kritisch)", "text-orange-500"],
    ["Hunger", "100 / 100 (in Ordnung)", "text-green-500"],
    ["Decoys", "0 (sehr kritisch)", "text-red-500"],
    ["Noise", "24 (in Ordnung)", "text-green-500"],
    ["Hydrogen", "94 % (in Ordnung)", "text-green-500"],
    ["Quantum Fuel", "40 % (auffällig)", "text-yellow-500"],
    ["Hull", "100 % (in Ordnung)", "text-green-500"],
    // Shields without power make the ship icon at most yellow
    ["Schilde", "aus (auffällig)", "text-yellow-500"],
  ] as const) {
    const value = liveStatusValue(popover, label);
    await expect(value).toHaveText(text);
    await expect(value).toHaveClass(new RegExp(colorClassName));
  }
  for (const [label, text] of [
    ["Standort", "Levski, Nyx, Nyx System"],
    ["Armistice Zone", "Ja"],
    ["Shard", "EU 100"],
    ["Server-FPS", "20"],
    ["Fortbewegung", "Sitzt"],
    ["Rolle", "Pilot"],
    ["Modell", "RSI Apollo Medivac"],
    ["Waffen", "an"],
    ["Mode", "SCM"],
  ] as const)
    await expect(liveStatusValue(popover, label)).toHaveText(text);
  // The footer has the game environment and the age of the newest state
  await expect(popover.locator("footer")).toContainText(
    /^(LIVE|PTU)vor \d+ Sekunde\(n\)$/,
  );

  // Without a vehicle, the group "Schiff" of the popover tells why
  const engineerPopover = page.getByRole("dialog", {
    name: "Live-Status von live-status-engineer",
  });
  await hoverUntilVisible(liveStatusTrigger(page, "Engineer"), engineerPopover);
  await expect(liveStatusValue(engineerPopover, "Zustand")).toHaveText(
    "Tot (sehr kritisch)",
  );
  await expect(liveStatusValue(engineerPopover, "Gesundheit")).toHaveText(
    "0 / 100 (sehr kritisch)",
  );
  await expect(engineerPopover).toContainText("FortbewegungEVA");
  await expect(engineerPopover).toContainText(
    "SchiffKeine Live-Daten, oder in keinem Sitz",
  );
});

test("the owner shares the vitals and the ship status in the sharing popover, and the lineup then shows them", async ({
  page,
  prisma,
  signIn,
  openSignedInBrowser,
}) => {
  const organizer = await createCitizen(prisma, { handle: "share-organizer" });
  const viewerHandle = "share-viewer";
  const viewer = await createCitizen(prisma, {
    handle: viewerHandle,
    permissionStrings: [
      ...LINEUP_PERMISSIONS,
      REMOTE_CONTROL_PROGRAM_PERMISSION,
    ],
  });
  // The citizen picker of the grant needs `citizen;read`
  const pilot = await createCitizen(prisma, {
    handle: "share-pilot",
    permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION, "citizen;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Freigabe",
    createdById: organizer.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });
  await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Pilot", citizenId: pilot.entity.id },
  });

  await signIn(pilot.user);
  await page.goto("/app");
  await openSharingPopover(page);
  const form = await openShareGrantForm(page, viewerHandle);
  // The form preselects only the capabilities with a normal sensitivity
  for (const [name, isChecked] of [
    ["Game Logs", false],
    ["Spieler- und Schiffsstatus", true],
    ["Kontostand", false],
    ["Standort", false],
    ["Spielsitzung", true],
  ] as const)
    await expect(form.getByRole("checkbox", { name })).toBeChecked({
      checked: isChecked,
    });
  await submitShareGrantForm(page, form, viewerHandle);
  await expect(
    sharingPopoverSection(page, SharingPopoverSection.Grants),
  ).toContainText("Spieler- und Schiffsstatus");
  expect(
    await prisma.shareGrant.findFirstOrThrow({
      where: { ownerId: pilot.entity.id },
      select: { capabilityIds: true },
    }),
  ).toEqual({
    capabilityIds: [CapabilityId.PlayerStatus, CapabilityId.GameSession],
  });

  // A grant gives only the values that the owner observed after its start
  await createCurrentStates(prisma, pilot);

  const viewerPage = await openSignedInBrowser(viewer.user);
  await viewerPage.goto(`/app/events/${event.id}/lineup`);
  await expect(liveStatusTrigger(viewerPage, "Pilot")).toHaveAccessibleName(
    "Vitalwerte kritisch, im Schiff: RSI Apollo Medivac, Schiff auffällig",
  );
});

test("a wrong clock of the browser does not make the values stale", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, { handle: "clock-organizer" });
  const pilot = await createCitizen(prisma, {
    handle: "clock-pilot",
    permissionStrings: [
      ...LINEUP_PERMISSIONS,
      REMOTE_CONTROL_PROGRAM_PERMISSION,
    ],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Uhrzeit",
    createdById: organizer.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });
  await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Pilot", citizenId: pilot.entity.id },
  });
  // The own values need no grant
  await createCurrentStates(prisma, pilot);

  // The clock of the browser is 10 minutes ahead, and it continues to run
  await page.clock.install({ time: Date.now() + 10 * 60 * 1000 });
  await signIn(pilot.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  const pilotStatus = liveStatusTrigger(page, "Pilot");
  await expect(pilotStatus).toHaveAccessibleName(
    "Vitalwerte kritisch, im Schiff: RSI Apollo Medivac, Schiff auffällig",
  );
  const popover = page.getByRole("dialog", {
    name: "Live-Status von clock-pilot",
  });
  await hoverUntilVisible(pilotStatus, popover);
  await expect(popover.locator("footer")).toContainText(
    /^LIVEvor \d+ Sekunde\(n\)$/,
  );
});

test("the lineup shows no live status without the permission of the Remote Control Program", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, { handle: "lineup-organizer" });
  const viewer = await createCitizen(prisma, {
    handle: "lineup-viewer",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const pilot = await createCitizen(prisma, { handle: "lineup-pilot" });
  const event = await createAppEvent(prisma, {
    name: "Operation ohne Live-Status",
    createdById: organizer.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });
  await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Pilot", citizenId: pilot.entity.id },
  });

  await signIn(viewer.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  await expect(
    page.getByRole("heading", { name: "Erforderliches Schiff" }),
  ).toBeAttached();
  await expect(page.getByRole("heading", { name: "Live-Status" })).toHaveCount(
    0,
  );
});
