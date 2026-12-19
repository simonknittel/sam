import type { Page } from "@playwright/test";
import {
  CAPABILITY_CATALOG,
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  createCitizen,
  createShareGrant,
  type TestCitizen,
} from "../fixtures/factories";
import { clickUntilVisible, hoverUntilVisible } from "../fixtures/interactions";
import {
  friendListTrigger,
  REMOTE_CONTROL_PROGRAM_PERMISSION,
} from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";
import { monorepoRoot } from "../setup/stack";

/**
 * The friend list of the shell (see "Friend list" of
 * docs/architecture/remote-control-program/README.md). The current states come from the
 * database: the relay service writes them for a `grpc_frames` upload of the
 * desktop companion, which the tests do not run.
 */

type PrismaClient = Parameters<typeof createCitizen>[0];

const MINUTE_MS = 60 * 1000;

const FRIEND_LIST_CAPABILITY_IDS = [
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
  CapabilityId.GameSession,
] as const;

/** The shared test data: frames of the game with the values of their states */
const GRPC_FRAME_FIXTURES = JSON.parse(
  readFileSync(
    path.join(
      monorepoRoot,
      "..",
      "remote-control-program-fixtures",
      "grpc-frames",
      "cases-5.0.json",
    ),
    { encoding: "utf8" },
  ),
) as {
  readonly mapping_version: number;
  readonly cases: readonly {
    readonly description: string;
    readonly expected: Partial<Record<StateCapabilityId, object>>;
  }[];
};

/** The states of the first frame whose description starts with the text */
const getStates = (descriptionStart: string) => {
  const frameCase = GRPC_FRAME_FIXTURES.cases.find(({ description }) =>
    description.startsWith(descriptionStart),
  );
  if (!frameCase) throw new Error(`No gRPC frame case: ${descriptionStart}`);

  return frameCase.expected;
};

const PILOT_STATES = getStates("Seated as the pilot of a powered RSI Apollo");
/** On the shard of `PILOT_STATES`, with a different value of the server */
const QUANTUM_TRAVEL_STATES = getStates(
  "Seated in NAV mode during a quantum jump",
);
const ON_FOOT_STATES = getStates("On foot in Levski without the debug info");

const createCurrentStates = (
  prisma: PrismaClient,
  owner: TestCitizen,
  states: Partial<Record<StateCapabilityId, object>>,
  receivedAt = new Date(),
) =>
  prisma.remoteControlProgramCurrentState.createMany({
    data: FRIEND_LIST_CAPABILITY_IDS.flatMap((capabilityId) => {
      const value = states[capabilityId];
      return value
        ? [
            {
              ownerId: owner.entity.id,
              connectorId: ConnectorId.Grpc,
              runtimeId: randomUUID(),
              connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
              mappingVersion: GRPC_FRAME_FIXTURES.mapping_version,
              gameEnvironment: "PTU",
              observedAt: receivedAt,
              receivedAt,
              capabilityId,
              capabilityVersion: CAPABILITY_CATALOG[capabilityId].version,
              value,
            },
          ]
        : [];
    }),
  });

const friendListItem = (page: Page, handle: string) =>
  page
    .getByRole("dialog", { name: "Freundesliste" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: handle }) });

test("the friend list shows the viewer, who shares live data with them and what they do in the game", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "friends-viewer",
    permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION, "citizen;read"],
  });
  const [pilot, traveler, walker, absent, stranger] = await Promise.all(
    [
      "friends-pilot",
      "friends-traveler",
      "friends-walker",
      "friends-absent",
      "friends-stranger",
    ].map((handle) => createCitizen(prisma, { handle })),
  );
  for (const [owner, capabilityIds] of [
    [pilot!, FRIEND_LIST_CAPABILITY_IDS],
    [traveler!, FRIEND_LIST_CAPABILITY_IDS],
    // The walker does not share the location and the session
    [walker!, [CapabilityId.PlayerStatus]],
    [absent!, FRIEND_LIST_CAPABILITY_IDS],
  ] as const)
    await createShareGrant(prisma, {
      ownerId: owner.entity.id,
      granteeCitizenId: viewer.entity.id,
      startsAt: new Date(Date.now() - 60 * MINUTE_MS),
      capabilityIds,
    });

  // The viewer is on the shard of the pilot and needs no grant
  await createCurrentStates(prisma, viewer, PILOT_STATES);
  await createCurrentStates(prisma, pilot!, PILOT_STATES);
  await createCurrentStates(prisma, traveler!, QUANTUM_TRAVEL_STATES);
  await createCurrentStates(prisma, walker!, ON_FOOT_STATES);
  await createCurrentStates(prisma, stranger!, PILOT_STATES);
  await createCurrentStates(
    prisma,
    absent!,
    PILOT_STATES,
    new Date(Date.now() - 5 * MINUTE_MS),
  );

  await signIn(viewer.user);
  await page.goto("/app");

  // The badge does not count the viewer
  const trigger = friendListTrigger(page);
  await expect(trigger).toHaveAccessibleName("Freundesliste: 3 online");
  await expect(trigger).toHaveText("3");
  // The badge needs no watch lease: the trigger is on each page
  const countWatchLeases = () =>
    prisma.remoteControlProgramWatchLease.count({
      where: { viewerId: viewer.entity.id },
    });
  expect(await countWatchLeases()).toBe(0);

  const popover = page.getByRole("dialog", { name: "Freundesliste" });
  await hoverUntilVisible(trigger, popover);

  const pilotItem = friendListItem(page, "friends-pilot");
  await expect(pilotItem).toContainText("Im Spiel · PTU");
  for (const text of [
    "Standort: Levski Nyx, Nyx System",
    "Schiff: RSI Apollo Medivac",
    "Server: 13 Server-FPS",
  ])
    await expect(pilotItem.getByText(text)).toBeVisible();

  const shardGroup = popover.getByRole("region", { name: "USA 1 (3)" });
  await expect(shardGroup.getByRole("link").first()).toHaveText(
    "friends-viewer",
  );
  await expect(shardGroup).toContainText("friends-pilot");
  await expect(shardGroup).toContainText("friends-traveler");
  await expect(friendListItem(page, "friends-traveler")).toContainText(
    "Server: 14 Server-FPS",
  );
  await expect(
    popover.getByRole("region", { name: "Ohne Shard (1)" }),
  ).toContainText("friends-walker");

  expect(await countWatchLeases()).toBe(FRIEND_LIST_CAPABILITY_IDS.length);

  const walkerItem = friendListItem(page, "friends-walker");
  await expect(walkerItem).toContainText("Online · PTU");
  await expect(walkerItem).toContainText("Fortbewegung: Zu Fuß");
  await expect(walkerItem).toContainText("Contract: Example Delivery Contract");
  await expect(walkerItem).not.toContainText("Standort");

  const offlineSection = popover.getByRole("region", { name: "Offline (1)" });
  await expect(offlineSection).toContainText("friends-absent");
  await expect(offlineSection).toContainText("vor 5 Minuten");
  await expect(popover).not.toContainText("friends-stranger");

  // The link leaves the page, thus the popover closes
  await pilotItem.getByRole("link", { name: "friends-pilot" }).click();
  await expect(page).toHaveURL(`/app/spynet/citizen/${pilot!.entity.id}`);
  await expect(popover).toBeHidden();
  await expect.poll(countWatchLeases).toBe(0);
});

test("the friend list tells when nobody shares live data", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "friends-alone",
    permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
  });
  await signIn(viewer.user);
  await page.goto("/app");

  const trigger = friendListTrigger(page);
  const popover = page.getByRole("dialog", { name: "Freundesliste" });
  await hoverUntilVisible(trigger, popover);
  await expect(popover).toContainText(
    "Aktuell teilt niemand seine Live-Daten mit dir.",
  );
  await expect(
    popover.getByRole("region", { name: "Offline (1)" }),
  ).toContainText("friends-alone");
  await expect(trigger).toHaveAccessibleName("Freundesliste");
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the flyout opens the friend list", async ({ page, prisma, signIn }) => {
    const viewer = await createCitizen(prisma, {
      handle: "friends-mobile",
      permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION, "citizen;read"],
    });
    const pilot = await createCitizen(prisma, { handle: "friends-pilot" });
    await createShareGrant(prisma, {
      ownerId: pilot.entity.id,
      granteeCitizenId: viewer.entity.id,
      startsAt: new Date(Date.now() - 60 * MINUTE_MS),
      capabilityIds: FRIEND_LIST_CAPABILITY_IDS,
    });
    await createCurrentStates(prisma, pilot, PILOT_STATES);
    await signIn(viewer.user);
    await page.goto("/app/dashboard");

    const flyoutToggle = page.getByRole("button", { name: "Apps" });
    await clickUntilVisible(
      flyoutToggle,
      page.getByRole("button", { name: "Apps", expanded: true }),
    );
    const trigger = friendListTrigger(page);
    await expect(trigger).toHaveCount(1);
    await expect(trigger).toHaveAccessibleName("Freundesliste: 1 online");

    const popover = page.getByRole("dialog", { name: "Freundesliste" });
    await trigger.click();
    await expect(friendListItem(page, "friends-pilot")).toContainText(
      "Schiff: RSI Apollo Medivac",
    );
    await expect(
      popover.getByRole("region", { name: "Offline (1)" }),
    ).toContainText("friends-mobile");

    /** Escape closes only the popover */
    await page.keyboard.press("Escape");
    await expect(popover).toBeHidden();
    await expect(flyoutToggle).toHaveAttribute("aria-expanded", "true");

    /** The link leaves the page, thus the popover and the flyout close */
    await trigger.click();
    await friendListItem(page, "friends-pilot")
      .getByRole("link", { name: "friends-pilot" })
      .click();
    await expect(page).toHaveURL(`/app/spynet/citizen/${pilot.entity.id}`);
    await expect(popover).toBeHidden();
    await expect(flyoutToggle).toHaveAttribute("aria-expanded", "false");
  });
});
