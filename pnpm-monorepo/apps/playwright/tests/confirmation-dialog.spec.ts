import type { Page } from "@playwright/test";
import {
  assignRole,
  createAppEvent,
  createCitizen,
  createRole,
  EventVisibility,
  futureEvent,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  DELETED_TEXT,
  fillUntilValue,
  modal,
  openFormSection,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

/**
 * These tests examine the dialog itself; the specs of the features examine what
 * their confirmations do.
 */

const rootOverflow = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).overflow);

test("a confirmation dialog focuses Abbrechen and locks the page scroll, Escape closes it, and its confirm button deletes the citizen", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "dialog-admin",
    permissionStrings: ["citizen;read", "citizen;delete"],
  });
  const target = await createCitizen(prisma, { handle: "dialog-ziel" });

  await signIn(admin.user);
  await page.goto(`/app/spynet/citizen/${target.entity.id}`);
  await waitForAppShellHydration(page);

  const trigger = page.getByRole("button", { name: "Löschen" });
  const dialog = page.getByRole("alertdialog");

  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveAccessibleName("Citizen löschen?");
  await expect(dialog).toHaveAccessibleDescription(
    /Willst du den Citizen dialog-ziel löschen\?/,
  );
  await expect(dialog.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  expect(await rootOverflow(page)).toBe("hidden");

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await rootOverflow(page)).not.toBe("hidden");

  await trigger.click();
  await dialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect
    .poll(async () => {
      const citizen = await prisma.citizen.findUniqueOrThrow({
        where: { id: target.entity.id },
      });
      return citizen.deletedAt !== null;
    })
    .toBe(true);
});

test("a confirmation dialog in a popover keeps the popover open", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "rollen-admin",
    permissionStrings: [
      "citizen;read",
      "otherRole;read;roleId=*",
      "otherRole;dismiss;roleId=*",
    ],
  });
  const member = await createCitizen(prisma, { handle: "rollen-mitglied" });
  const role = await createRole(prisma, { name: "Testrolle" });
  await assignRole(prisma, member.entity, role);

  await signIn(admin.user);
  await page.goto(`/app/spynet/citizen/${member.entity.id}/roles`);
  await waitForAppShellHydration(page);

  const popover = page.getByRole("dialog", { name: "Rollendetails" });
  await clickUntilVisible(
    page.getByRole("button").filter({ hasText: "Testrolle" }),
    popover,
  );

  const trigger = popover.getByRole("button", { name: "Entfernen" });
  const dialog = page.getByRole("alertdialog", { name: "Rolle entfernen?" });
  await trigger.click();
  await expect(dialog).toBeVisible();

  await page.mouse.move(5, 5);
  await expect(dialog).toBeVisible();
  await expect(popover).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(popover).toBeVisible();
  await expect(trigger).toBeFocused();

  for (const clickInDialog of [
    () => page.mouse.click(5, 5),
    () => dialog.getByRole("heading").click(),
  ]) {
    await trigger.click();
    await clickInDialog();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(popover).toBeVisible();
  }

  await trigger.click();
  await dialog.getByRole("button", { name: "Entfernen" }).click();
  await expect
    .poll(() =>
      prisma.roleAssignment.count({
        where: { citizenId: member.entity.id, roleId: role.id },
      }),
    )
    .toBe(0);
});

test("the browser validates the form in a modal before the confirmation dialog opens, and Escape closes only the dialog", async ({
  page,
  prisma,
  signIn,
}) => {
  const creator = await createCitizen(prisma, {
    handle: "geheim-ersteller",
    permissionStrings: ["event;read", "event;create"],
  });

  await signIn(creator.user);
  await page.goto("/app/events");
  await clickUntilVisible(
    page.getByRole("button", { name: "Event erstellen" }),
    page.getByRole("heading", { name: "Neues Event" }),
  );

  await fillUntilValue(page.getByLabel("Start"), "2027-06-01T20:00");
  await fillUntilValue(page.getByLabel("Ende"), "2027-06-01T22:00");
  // A restricted event that goes to Discord (the default) needs the
  // confirmation.
  await openFormSection(page, "Sichtbarkeit");
  await toggleLabel(page, /^Eingeschränkt$/).click();

  const title = page.getByLabel("Titel", { exact: true });
  const trigger = page.getByRole("button", { name: "Speichern" });
  const dialog = page.getByRole("alertdialog");
  await trigger.click();
  await expect(title).toBeFocused();
  expect(
    await title.evaluate(
      (input: HTMLInputElement) => input.validity.valueMissing,
    ),
  ).toBe(true);
  await expect(dialog).toHaveCount(0);

  await title.fill("Operation Escape");
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(modal(page, "Neues Event")).toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(title).toHaveValue("Operation Escape");
  expect(await prisma.event.count()).toBe(0);
});

test("Enter in a field of the Discord card asks for the confirmation of a restricted event", async ({
  page,
  prisma,
  signIn,
  discordMock,
}) => {
  const allowedRole = await createRole(prisma, { name: "eingeweihte" });
  const creator = await createCitizen(prisma, {
    handle: "enter-discord-orga",
    permissionStrings: ["event;read"],
  });
  await assignRole(prisma, creator.entity, allowedRole);
  const event = await createAppEvent(prisma, {
    name: "Operation Eingabetaste",
    createdById: creator.entity.id,
    visibility: EventVisibility.RESTRICTED,
    visibilityRoleIds: [allowedRole.id],
    ...futureEvent(),
  });

  await signIn(creator.user);
  await page.goto(`/app/events/${event.id}/settings`);
  await waitForAppShellHydration(page);

  const location = page.getByRole("textbox", { name: "Ort" });
  await location.fill("Hangar 3");
  await location.press("Enter");
  const dialog = page.getByRole("alertdialog");
  await expect(
    dialog.getByText("Auf Discord sehen es alle Mitglieder des Servers"),
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(location).toBeFocused();
  expect(discordMock.scheduledEvents.size).toBe(0);

  await location.press("Enter");
  await dialog
    .getByRole("button", { name: "Trotzdem veröffentlichen" })
    .click();
  await expect(
    page.getByText("Das Event wurde auf Discord veröffentlicht."),
  ).toBeVisible();
  expect(discordMock.scheduledEvents.size).toBe(1);
});
