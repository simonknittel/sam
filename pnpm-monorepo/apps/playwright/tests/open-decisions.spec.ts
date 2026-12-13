import type { Page } from "@playwright/test";
import {
  createAppEvent,
  createCitizen,
  futureEvent,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  sectionByHeading,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const appsPopover = (page: Page) =>
  page.getByRole("dialog", { name: "Apps", exact: true });

const openAppsPopover = (page: Page) =>
  clickUntilVisible(
    page.getByRole("button", { name: "Apps" }),
    appsPopover(page).getByText("Featured", { exact: true }),
  );

/** Not the dot of the Apps button: it also counts the unseen changelog entries */
const eventsAppDot = (page: Page) =>
  appsPopover(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: "Events", exact: true }) })
    .first()
    .locator("[data-unread-dot]");

test("an open participation request raises the dot of Events until the manager approves it", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "warte-manager",
    permissionStrings: ["event;read"],
  });
  const applicant = await createCitizen(prisma, {
    handle: "warte-pilot",
    permissionStrings: ["event;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Warteschlange",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  await prisma.event.update({
    where: { id: event.id },
    data: { applicationRequired: true },
  });
  await prisma.eventApplication.create({
    data: { eventId: event.id, citizenId: applicant.entity.id },
  });

  // The manager created the event, thus only the request raises the dot
  await signIn(manager.user);
  await page.goto("/app/dashboard");
  await waitForAppShellHydration(page);
  await openAppsPopover(page);
  await expect(eventsAppDot(page)).toBeVisible();

  await page.goto(`/app/events/${event.id}/participants`);
  await waitForAppShellHydration(page);
  await sectionByHeading(page, /^Teilnahmeanfragen/)
    .getByRole("row")
    .filter({ hasText: "warte-pilot" })
    .getByTitle("Teilnahmeanfrage annehmen")
    .click();
  await page
    .getByRole("alertdialog", { name: "Teilnahmeanfrage annehmen?" })
    .getByRole("button", { name: "Annehmen" })
    .click();
  await expect(page.getByText("Teilnahmeanfrage angenommen.")).toBeVisible();

  await page.goto("/app/dashboard");
  await waitForAppShellHydration(page);
  await openAppsPopover(page);
  await expect(eventsAppDot(page)).toHaveCount(0);
});
