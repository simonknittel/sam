import type { Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  getSettingFamilyKey,
  NotificationSettingType,
  SettingFamily,
} from "@sam-monorepo/domain";
import { createCitizen } from "../fixtures/factories";
import {
  clickUntilVisible,
  DELETED_TEXT,
  SAVED_TEXT,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import {
  holdServerActions,
  isServerActionRequest,
  recordServerActions,
} from "../fixtures/server-actions";
import { findSwitchedOffMembers } from "../fixtures/settings";
import { expect, test } from "../fixtures/test";

/** Located by the form field name (the setting key), so the cases stay written in ids. */
const browserCheckbox = (
  page: Page,
  notificationType: NotificationSettingType,
) =>
  page.locator(
    `input[name="${getSettingFamilyKey(SettingFamily.WebPushNotification, notificationType)}"]`,
  );

const browserCheckboxLabel = (
  page: Page,
  notificationType: NotificationSettingType,
) => toggleLabel(page, browserCheckbox(page, notificationType));

const NOTIFICATIONS_PAGE = "/app/account/notifications";

const disabledBrowserNotifications = (
  prisma: PrismaClient,
  citizenId: string,
) =>
  findSwitchedOffMembers(prisma, SettingFamily.WebPushNotification, {
    citizenId,
  });

test("browser notifications are enabled by default", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "notification-defaulter",
  });
  await signIn(citizen.user);

  await page.goto(NOTIFICATIONS_PAGE);
  await waitForAppShellHydration(page);

  await expect(
    browserCheckbox(page, NotificationSettingType.EventCreated),
  ).toBeChecked();
  await expect(
    browserCheckbox(page, NotificationSettingType.WikiPageReported),
  ).toBeChecked();

  await expect(
    page.getByRole("heading", { name: "Spynet", exact: true }),
  ).toBeVisible();
  await expect(
    browserCheckbox(page, NotificationSettingType.Birthday),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: "Browser: Geburtstag" }),
  ).toBeChecked();

  await expect(
    page.getByRole("checkbox", { name: "Browser: Neues Event" }),
  ).toBeChecked();

  const onSiteCheckbox = page.getByRole("checkbox", {
    name: "On-site: Neues Event",
  });
  await expect(onSiteCheckbox).toBeChecked();
  await expect(onSiteCheckbox).toBeDisabled();

  const settingsCount = await prisma.setting.count({
    where: { citizenId: citizen.entity.id },
  });
  expect(settingsCount).toBe(0);
});

test("a citizen switches a browser notification off and on again, and the setting is saved with an audit event and removed again", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "notification-muter" });
  await signIn(citizen.user);

  await page.goto(NOTIFICATIONS_PAGE);
  await waitForAppShellHydration(page);

  await expect(
    browserCheckbox(page, NotificationSettingType.EventCreated),
  ).toBeChecked();
  await browserCheckboxLabel(
    page,
    NotificationSettingType.EventCreated,
  ).click();
  await expect(
    browserCheckbox(page, NotificationSettingType.EventCreated),
  ).not.toBeChecked();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(() => disabledBrowserNotifications(prisma, citizen.entity.id))
    .toEqual(["event_created"]);

  await expect
    .poll(() =>
      prisma.auditEvent.findFirst({
        where: { type: "SETTING_UPDATED" },
      }),
    )
    .not.toBeNull();

  await browserCheckboxLabel(
    page,
    NotificationSettingType.EventCreated,
  ).click();
  await expect(
    browserCheckbox(page, NotificationSettingType.EventCreated),
  ).toBeChecked();

  await expect
    .poll(() =>
      prisma.setting.count({
        where: { citizenId: citizen.entity.id },
      }),
    )
    .toBe(0);
});

test("a checkbox toggled while the save of another checkbox runs is saved too", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "notification-nachzuegler",
  });
  await signIn(citizen.user);

  await page.goto(NOTIFICATIONS_PAGE);
  await waitForAppShellHydration(page);

  const releaseSaves = await holdServerActions(page, NOTIFICATIONS_PAGE);
  const firstSave = page.waitForRequest((request) =>
    isServerActionRequest(request, NOTIFICATIONS_PAGE),
  );
  await browserCheckboxLabel(
    page,
    NotificationSettingType.EventCreated,
  ).click();
  await firstSave;

  /**
   * The answer of the first save renders the form again. That render must
   * keep the save of the second checkbox, which waits for the debounce.
   */
  await browserCheckboxLabel(
    page,
    NotificationSettingType.WikiPageReported,
  ).click();
  releaseSaves();

  await expect
    .poll(() => disabledBrowserNotifications(prisma, citizen.entity.id))
    .toEqual(["event_created", "wiki_page_reported"]);
});

test("checkboxes toggled within the debounce share one save", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "notification-sammler",
  });
  await signIn(citizen.user);

  await page.goto(NOTIFICATIONS_PAGE);
  await waitForAppShellHydration(page);

  const saves = recordServerActions(page, NOTIFICATIONS_PAGE);
  for (const notificationType of [
    NotificationSettingType.Birthday,
    NotificationSettingType.EventCreated,
    NotificationSettingType.WikiPageReported,
  ])
    await browserCheckboxLabel(page, notificationType).click();

  await expect
    .poll(() => disabledBrowserNotifications(prisma, citizen.entity.id))
    .toEqual(["birthday", "event_created", "wiki_page_reported"]);
  expect(saves).toHaveLength(1);
});

test("a checkbox toggled right before a navigation is still saved", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "notification-wechsler",
  });
  await signIn(citizen.user);

  await page.goto(NOTIFICATIONS_PAGE);
  await waitForAppShellHydration(page);

  /** The navigation removes the form before the debounce ends */
  await browserCheckboxLabel(
    page,
    NotificationSettingType.EventCreated,
  ).click();
  await page.getByRole("link", { name: "Sitzungen" }).click();
  await expect(page).toHaveURL("/app/account/sessions");

  await expect
    .poll(() => disabledBrowserNotifications(prisma, citizen.entity.id))
    .toEqual(["event_created"]);
});

const CHROME_ON_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";

test("a browser is removed from the list of the browsers with notifications", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "push-aufraeumer" });
  const chromeSubscription = await prisma.webPushSubscription.create({
    data: {
      citizenId: citizen.entity.id,
      endpoint: "https://fcm.googleapis.com/fcm/send/push-aufraeumer-1",
      p256dh: "test-p256dh-1",
      auth: "test-auth-1",
      userAgent: CHROME_ON_WINDOWS,
    },
    select: { id: true },
  });
  const remainingEndpoint = "https://push.example.com/push-aufraeumer-2";
  await prisma.webPushSubscription.create({
    data: {
      citizenId: citizen.entity.id,
      endpoint: remainingEndpoint,
      p256dh: "test-p256dh-2",
      auth: "test-auth-2",
    },
  });
  await signIn(citizen.user);

  await page.goto(NOTIFICATIONS_PAGE);
  await waitForAppShellHydration(page);

  const chromeRow = page
    .getByRole("row")
    .filter({ hasText: "Chrome 141 · Windows 10" });
  await expect(chromeRow.getByText("Google", { exact: true })).toBeVisible();
  const remainingRow = page
    .getByRole("row")
    .filter({ hasText: "push.example.com" });
  await expect(
    remainingRow.getByText("Unbekannt", { exact: true }),
  ).toBeVisible();

  await clickUntilVisible(
    chromeRow.getByRole("button", { name: "Browser entfernen" }),
    page.getByRole("alertdialog"),
  );
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Entfernen" })
    .click();

  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect(chromeRow).toHaveCount(0);
  await expect(remainingRow).toHaveCount(1);

  await expect
    .poll(() =>
      prisma.webPushSubscription.findMany({
        where: { citizenId: citizen.entity.id },
        select: { endpoint: true },
      }),
    )
    .toEqual([{ endpoint: remainingEndpoint }]);
  await expect
    .poll(() =>
      prisma.auditEvent.findFirst({
        where: { type: "WEB_PUSH_SUBSCRIPTION_DELETED" },
        select: { data: true },
      }),
    )
    .toMatchObject({ data: { subscriptionId: chromeSubscription.id } });
});
