import type { Page } from "@playwright/test";
import { AccessGrantLevel } from "@sam-monorepo/database/client";
import {
  createCurrentStates,
  getGrpcFrameStates,
} from "../fixtures/current-states";
import { createCitizen } from "../fixtures/factories";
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

test("the owner adds a widget to a dashboard, changes its place, size and color, and sees it with live data after the save", async ({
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
          { type: "ship_data", x: 1, y: 1, width: 5, accent_color: "amber" },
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
