import type { Page } from "@playwright/test";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
} from "@sam-monorepo/database/client";
import {
  CapabilityId,
  DASHBOARD_DOCUMENT_VERSION,
  DashboardAccentColor,
  DashboardGroupCellKind,
  DashboardGroupLayout,
  DashboardGroupSource,
  DashboardSpacing,
  DashboardWidgetType,
  GaugeDisplay,
  GaugeFieldId,
  GrantOperation,
} from "@sam-monorepo/domain";
import { randomUUID } from "node:crypto";
import {
  createCurrentStates,
  getGrpcFrameStates,
} from "../fixtures/current-states";
import {
  createCitizen,
  createShareGrant,
  ONE_HOUR_MS,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  modal,
  NOT_FOUND_TEXT,
  SAVED_TEXT,
  sectionByHeading,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { REMOTE_CONTROL_PROGRAM_PERMISSION } from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";

const LIST_PATH = "/app/game-mfd/dashboards";
/** The id of a dashboard is a cuid */
const DASHBOARD_URL = /\/app\/game-mfd\/[a-z0-9]{20,}$/;

type PrismaClient = Parameters<typeof createCitizen>[0];

const createPlayer = (prisma: PrismaClient, handle: string) =>
  createCitizen(prisma, {
    handle,
    permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
  });

const createFromTemplate = async (page: Page, templateName: string) => {
  await page.goto(LIST_PATH);
  await waitForAppShellHydration(page);
  const form = sectionByHeading(page, "Dein erstes Dashboard");
  await form.getByRole("radio", { name: templateName }).check({ force: true });
  await expect(form.getByLabel("Name", { exact: true })).toHaveValue(
    templateName,
  );
  await form.getByRole("button", { name: "Anlegen" }).click();

  await expect(
    page.getByRole("heading", { name: templateName, exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(DASHBOARD_URL);
};

const PILOT_STATES = getGrpcFrameStates(
  "Seated as the pilot of a powered RSI Apollo",
);
/** On foot with a health of 12.5 of 100 */
const DOWNED_STATES = getGrpcFrameStates("Downed on foot in Levski");
/** The game gives the name "RSI Apollo Medivac" */
const shipName = (page: Page) =>
  page.getByText("Apollo Medivac", { exact: true });

test("a citizen creates a dashboard from a template and shares it, and a second citizen sees the own game data in it and duplicates it", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createPlayer(prisma, "mfd-owner");
  const viewer = await createPlayer(prisma, "mfd-viewer");
  await createCurrentStates(prisma, owner, PILOT_STATES);
  await createCurrentStates(prisma, viewer, DOWNED_STATES);

  await signIn(owner.user);
  await createFromTemplate(page, "Pilot");
  const dashboardUrl = page.url();
  await expect(shipName(page)).toBeVisible();

  await page.getByRole("link", { name: "Bearbeiten" }).click();
  const shareLink = page.getByRole("link", { name: "Teilen", exact: true });
  await clickUntilVisible(
    page.getByText("Einstellungen", { exact: true }),
    shareLink,
  );
  await shareLink.click();
  await toggleLabel(sectionByHeading(page, "Teilen"), "Nein").click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await switchUser(viewer.user);
  await page.goto(LIST_PATH);
  await sectionByHeading(page, "Mit dir geteilt")
    .getByRole("link", { name: "Pilot" })
    .click();
  await expect(page).toHaveURL(dashboardUrl);

  // The template has a page for the player on foot, with the vitals
  await page
    .getByRole("navigation", { name: "Pages" })
    .getByRole("button", { name: "On foot" })
    .click();
  await expect(page.getByText("13%", { exact: true })).toBeVisible();
  await expect(shipName(page)).toBeHidden();
  await expect(page.getByRole("link", { name: "Bearbeiten" })).toBeHidden();

  const duplicateDialog = modal(page, "Dashboard duplizieren");
  await clickUntilVisible(
    page.getByRole("button", { name: "Duplizieren" }),
    duplicateDialog,
  );
  await duplicateDialog.getByRole("button", { name: "Duplizieren" }).click();
  await expect(
    page.getByRole("heading", { name: "Pilot (Kopie)" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Bearbeiten" })).toBeVisible();
  // The copy belongs to the viewer, and the share of the original stays there
  await expect
    .poll(() =>
      prisma.accessGrant.findMany({
        where: { gameMfdDashboard: { name: "Pilot (Kopie)" } },
        select: { level: true, granteeCitizenId: true },
      }),
    )
    .toEqual([
      { level: AccessGrantLevel.owner, granteeCitizenId: viewer.entity.id },
    ]);

  await page.goto(`${dashboardUrl}/sharing`);
  await expect(
    page.getByText(NOT_FOUND_TEXT).filter({ visible: true }),
  ).toBeVisible();
});

test("the owner adds a widget to a dashboard, changes its place, size, color and label, and sees it with live data after the save", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createPlayer(prisma, "mfd-owner");
  await createCurrentStates(prisma, owner, PILOT_STATES);
  await signIn(owner.user);
  await createFromTemplate(page, "Leeres Dashboard");
  const dashboardUrl = page.url();
  await expect(shipName(page)).toBeHidden();

  await page.getByRole("link", { name: "Bearbeiten" }).click();
  const widget = page.getByRole("button", { name: "SHIP", exact: true });
  await clickUntilVisible(
    page.getByRole("button", { name: "SHIP hinzufügen" }),
    widget,
  );
  await expect(widget).toHaveAttribute("aria-pressed", "true");
  const firstBox = await widget.boundingBox();

  await widget.press("ArrowRight");
  await widget.press("ArrowDown");
  await widget.press("Shift+ArrowRight");
  await expect
    .poll(async () => (await widget.boundingBox())?.width)
    .toBeGreaterThan(firstBox!.width);
  await page.getByRole("radio", { name: "Amber" }).check({ force: true });
  // One key after the other: the space is at the end of the text for a moment
  const labelInput = page.getByLabel("Eigene Beschriftung");
  await labelInput.pressSequentially("Mein Schiff");
  await expect(labelInput).toHaveValue("Mein Schiff");
  await page.getByRole("button", { name: "Speichern" }).click();

  await expect(shipName(page)).toBeVisible();
  await expect(page).toHaveURL(
    (url) => url.origin + url.pathname === dashboardUrl,
  );
  const { document } = await prisma.gameMfdDashboard.findFirstOrThrow();
  expect(document).toMatchObject({
    pages: [
      {
        widgets: [
          {
            type: "ship_data",
            x: 1,
            y: 1,
            width: 5,
            accent_color: "amber",
            label: "Mein Schiff",
          },
        ],
      },
    ],
  });
});

test("the app opens the last dashboard, and the list when the dashboard is no longer shared", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createPlayer(prisma, "mfd-owner");
  const viewer = await createPlayer(prisma, "mfd-viewer");
  await signIn(owner.user);
  await createFromTemplate(page, "Leeres Dashboard");
  const dashboardUrl = page.url();

  await page.goto("/app/game-mfd");
  await expect(page).toHaveURL(dashboardUrl);

  // The same browser, thus the same last dashboard
  await switchUser(viewer.user);
  await page.goto("/app/game-mfd");
  await expect(
    page.getByRole("heading", { name: "Dein erstes Dashboard" }),
  ).toBeVisible();
  await expect(page).toHaveURL(LIST_PATH);
});

test("the page stops watching the live data when the browser leaves it", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createPlayer(prisma, "mfd-owner");
  const countWatchLeases = () =>
    prisma.remoteControlProgramWatchLease.count({
      where: { viewerId: owner.entity.id },
    });
  await signIn(owner.user);
  await createFromTemplate(page, "Pilot");
  await expect.poll(countWatchLeases).toBeGreaterThan(0);

  // Without its end, a lease stays for two minutes
  await page.goto("about:blank");
  await expect.poll(countWatchLeases).toBe(0);
});

test("a short press of a risky action does nothing, and a long press sends it", async ({
  page,
  prisma,
  signIn,
}) => {
  const pilot = await createPlayer(prisma, "mfd-pilot");
  await signIn(pilot.user);
  await createFromTemplate(page, "Kampf");

  const ejectKey = page.getByRole("button", { name: "Eject, press and hold" });
  await ejectKey.click();

  await ejectKey.hover();
  await page.mouse.down();
  const findRequests = () =>
    prisma.remoteControlProgramActionRequest.findMany({
      where: { ownerId: pilot.entity.id },
      select: { actionName: true, requesterId: true },
    });
  // The app also records a request that reached no game
  await expect.poll(findRequests).not.toEqual([]);
  await page.mouse.up();

  // With a request of the short press, there are two
  expect(await findRequests()).toEqual([
    { actionName: "v_eject", requesterId: pilot.entity.id },
  ]);
});

type TestCitizen = Awaited<ReturnType<typeof createPlayer>>;

/** A dashboard of the owner with one page and one widget, without the editor */
const createDashboard = async (
  prisma: PrismaClient,
  owner: TestCitizen,
  widget: object,
) => {
  const { id } = await prisma.gameMfdDashboard.create({
    data: {
      name: "Staffel",
      spacing: DashboardSpacing.Small,
      document: {
        version: DASHBOARD_DOCUMENT_VERSION,
        pages: [
          {
            id: randomUUID(),
            name: "Staffel",
            columns: 12,
            rows: 8,
            situations: [],
            widgets: [widget],
          },
        ],
      },
      createdById: owner.entity.id,
      accessGrants: {
        create: {
          granteeKind: AccessGrantGranteeKind.citizen,
          granteeCitizenId: owner.entity.id,
          level: AccessGrantLevel.owner,
        },
      },
    },
  });

  return id;
};

/** The place of one citizen in a group widget */
const groupEntry = (page: Page, handle: string) =>
  page.getByRole("group", { name: handle, exact: true });

test("a group widget shows a citizen who shares and NO ACCESS for one who does not, and its ALL keys send only to the first", async ({
  page,
  prisma,
  signIn,
}) => {
  const leader = await createPlayer(prisma, "mfd-group-leader");
  const wingman = await createPlayer(prisma, "mfd-group-wingman");
  const stranger = await createPlayer(prisma, "mfd-group-stranger");
  const startsAt = new Date(Date.now() - ONE_HOUR_MS);
  await createShareGrant(prisma, {
    ownerId: wingman.entity.id,
    granteeCitizenId: leader.entity.id,
    startsAt,
    capabilityIds: [
      CapabilityId.PlayerStatus,
      CapabilityId.Location,
      CapabilityId.GameSession,
    ],
  });
  await createShareGrant(prisma, {
    ownerId: wingman.entity.id,
    granteeCitizenId: leader.entity.id,
    startsAt,
    capabilityIds: [CapabilityId.GameActions],
    operation: GrantOperation.Request,
    actionNames: ["v_lights", "v_eject"],
  });
  // The stranger plays too, but shares nothing with the leader
  await createCurrentStates(prisma, wingman, PILOT_STATES);
  await createCurrentStates(prisma, stranger, PILOT_STATES);
  const dashboardId = await createDashboard(prisma, leader, {
    id: randomUUID(),
    type: DashboardWidgetType.Group,
    x: 0,
    y: 0,
    width: 12,
    height: 8,
    label: null,
    accent_color: DashboardAccentColor.Ion,
    source: DashboardGroupSource.Selection,
    citizen_ids: [wingman.entity.id, stranger.entity.id],
    includes_viewer: false,
    layout: DashboardGroupLayout.Rows,
    cells: [
      {
        kind: DashboardGroupCellKind.Gauge,
        field_id: GaugeFieldId.ShipName,
        display: GaugeDisplay.Text,
      },
      {
        kind: DashboardGroupCellKind.Gauge,
        field_id: GaugeFieldId.Location,
        display: GaugeDisplay.Text,
      },
      {
        kind: DashboardGroupCellKind.Gauge,
        field_id: GaugeFieldId.CrewRole,
        display: GaugeDisplay.Text,
      },
      {
        kind: DashboardGroupCellKind.Gauge,
        field_id: GaugeFieldId.Hull,
        display: GaugeDisplay.Number,
      },
      {
        kind: DashboardGroupCellKind.Action,
        action_name: "v_lights",
        hold_milliseconds: null,
      },
      {
        kind: DashboardGroupCellKind.Action,
        action_name: "v_eject",
        hold_milliseconds: null,
      },
    ],
    has_all_keys: true,
  });
  await signIn(leader.user);
  await page.goto(`/app/game-mfd/${dashboardId}`);

  await expect(groupEntry(page, "mfd-group-wingman")).toContainText(
    "Apollo Medivac",
  );
  await expect(groupEntry(page, "mfd-group-wingman")).toContainText("Levski");
  await expect(groupEntry(page, "mfd-group-wingman")).toContainText("PILOT");
  // The hull of the pilot is 100 %
  await expect(groupEntry(page, "mfd-group-wingman")).toContainText("100");
  await expect(groupEntry(page, "mfd-group-stranger")).toContainText(
    "NO ACCESS",
  );

  // The leader has no game data, and the banner for it covers the group
  const banner = page
    .getByRole("status")
    .filter({ hasText: "Es kommen noch keine Daten aus dem Spiel an." });
  await banner.getByRole("button", { name: "Schließen" }).click();
  await expect(banner).toBeHidden();

  const findRequests = () =>
    prisma.remoteControlProgramActionRequest.findMany({
      where: { requesterId: leader.entity.id },
      orderBy: { createdAt: "asc" },
      select: { ownerId: true, actionName: true },
    });
  // The lights of the pilot are off, and the grant names only the toggle.
  // A press in the 500 ms after the end of the banner does nothing.
  const lightsKey = page.getByRole("button", { name: "LIGHTS for all" });
  await expect(async () => {
    await lightsKey.click();
    await expect
      .poll(findRequests, { timeout: 2_000 })
      .toEqual([{ ownerId: wingman.entity.id, actionName: "v_lights" }]);
  }).toPass();

  // A destructive ALL key needs the long press too
  const ejectKey = page.getByRole("button", {
    name: "EJECT 1/2, press and hold",
  });
  await ejectKey.click();
  await ejectKey.hover();
  await page.mouse.down();
  await expect.poll(findRequests).toHaveLength(2);
  await page.mouse.up();

  // With a request of the short press, there are three
  expect(await findRequests()).toEqual([
    { ownerId: wingman.entity.id, actionName: "v_lights" },
    { ownerId: wingman.entity.id, actionName: "v_eject" },
  ]);
});
