import type { Page } from "@playwright/test";
import { AccessGrantGranteeKind } from "@sam-monorepo/database/client";
import path from "node:path";
import { expectAuditEvents } from "../fixtures/audit";
import {
  assignRole,
  createCitizen,
  createExternalApp,
  createRole,
  externalAppUrl,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  modal,
  NOT_FOUND_TEXT,
  openFormSection,
  pickFromSearch,
  pickRoles,
  sectionByHeading,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const MANAGER_PERMISSIONS = ["externalApp;manage", "citizen;read", "role;read"];

const imagePath = path.join(
  __dirname,
  "..",
  "fixtures",
  "assets",
  "upload.png",
);

const confirmationDialog = (page: Page) => page.getByRole("alertdialog");

const appTile = (page: Page, name: string) =>
  page
    .locator("#main-content")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name, exact: true }) });

const appFrame = (page: Page) => page.locator("#main-content iframe");

/** The external apps do not exist, thus the test answers for them */
const answerForExternalApps = (page: Page) =>
  page.route("https://*.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Externe App</p>" }),
  );

test("a manager creates an app, adds its pages and publishes it, and then a member finds and opens it", async ({
  page,
  prisma,
  signIn,
}) => {
  await answerForExternalApps(page);
  const manager = await createCitizen(prisma, {
    handle: "app-verwalterin",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const member = await createCitizen(prisma, { handle: "app-mitglied" });

  await signIn(manager.user);
  await page.goto("/app/apps/external");
  const createDialog = modal(page, "Neue externe App");
  await clickUntilVisible(
    page.getByRole("button", { name: "Neue App" }),
    createDialog,
  );
  await createDialog.getByLabel("Name", { exact: true }).fill("Materiallager");
  await createDialog.getByRole("button", { name: "Speichern" }).click();

  const details = sectionByHeading(page, "Allgemein");
  await expect(details.getByLabel("Adresse")).toHaveValue("materiallager");
  const app = await prisma.externalApp.findUniqueOrThrow({
    where: { slug: "materiallager" },
  });
  expect(app.publishedAt).toBeNull();
  await waitForAppShellHydration(page);

  const iframe = sectionByHeading(page, "Iframe");
  const pages = iframe.locator("ol > li");
  await pages.nth(0).getByLabel("URL").fill("https://lager.test/");
  await iframe.getByRole("button", { name: "Seite hinzufügen" }).click();
  await pages.nth(1).getByLabel("Titel").fill("Neue Anfrage");
  await pages.nth(1).getByLabel("Adresse").fill("anfrage");
  await pages.nth(1).getByLabel("URL").fill("https://lager.test/anfrage");
  await toggleLabel(pages.nth(1), "Im Menü „Neu“ anzeigen").click();
  await openFormSection(iframe, "Erweitert");
  await iframe.getByLabel("allow", { exact: true }).fill("clipboard-write");
  await iframe.getByRole("button", { name: "Einschalten" }).click();
  await expect(
    iframe.getByRole("button", { name: "Ausschalten" }),
  ).toBeVisible();

  await toggleLabel(details, page.locator('[name="isPublished"]')).click();
  await details.getByRole("button", { name: "Speichern" }).click();
  await expect
    .poll(
      async () =>
        (await prisma.externalApp.findUniqueOrThrow({ where: { id: app.id } }))
          .publishedAt,
    )
    .not.toBeNull();
  await expectAuditEvents(prisma, [
    "EXTERNAL_APP_CREATED",
    "EXTERNAL_APP_UPDATED",
  ]);

  await signIn(member.user);
  await page.goto("/app/apps");
  await appTile(page, "Materiallager")
    .getByRole("link", { name: "Materiallager", exact: true })
    .click();
  await expect(appFrame(page)).toHaveAttribute("src", "https://lager.test/");
  await expect(appFrame(page)).toHaveAttribute("allow", "clipboard-write");
  await expect(page).toHaveURL(/\/app\/external\/materiallager$/);

  await waitForAppShellHydration(page);
  const createMenu = page.getByRole("dialog", { name: "Neu erstellen" });
  await clickUntilVisible(
    page.getByRole("button", { name: "Neu", exact: true }),
    createMenu,
  );
  await createMenu.getByRole("link", { name: "Neue Anfrage" }).click();
  await expect(appFrame(page)).toHaveAttribute(
    "src",
    "https://lager.test/anfrage",
  );
});

test("only the members of the selected role can open a restricted app", async ({
  page,
  prisma,
  signIn,
}) => {
  await answerForExternalApps(page);
  const manager = await createCitizen(prisma, {
    handle: "app-verwalterin",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const logistician = await createCitizen(prisma, { handle: "app-logistiker" });
  const outsider = await createCitizen(prisma, { handle: "app-aussenstehend" });
  const logistics = await createRole(prisma, { name: "Logistik" });
  await assignRole(prisma, logistician.entity, logistics);
  /** The picker offers only the roles that the manager can see */
  await prisma.permissionString.create({
    data: {
      roleId: manager.role.id,
      permissionString: `otherRole;read;roleId=${logistics.id}`,
    },
  });
  const app = await createExternalApp(prisma, {
    name: "Frachtbuch",
    slug: "frachtbuch",
  });

  await signIn(manager.user);
  await page.goto(`/app/apps/external/${app.id}`);
  await waitForAppShellHydration(page);
  const visibility = sectionByHeading(page, "Sichtbarkeit");
  await visibility.getByText("Eingeschränkt", { exact: true }).click();
  await pickRoles(visibility.getByRole("button", { name: "Rolle auswählen" }), [
    "Logistik",
  ]);
  await visibility.getByRole("button", { name: "Speichern" }).click();
  await expect
    .poll(() =>
      prisma.accessGrant.findMany({
        where: { externalAppId: app.id },
        select: { granteeKind: true, granteeRoleId: true },
      }),
    )
    .toEqual([
      { granteeKind: AccessGrantGranteeKind.role, granteeRoleId: logistics.id },
    ]);

  await signIn(logistician.user);
  await page.goto("/app/external/frachtbuch");
  await expect(appFrame(page)).toHaveAttribute(
    "src",
    externalAppUrl("frachtbuch"),
  );

  await signIn(outsider.user);
  await page.goto("/app/external/frachtbuch");
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await page.goto("/app/apps");
  await expect(
    page.locator("#main-content").getByText("Redacted").first(),
  ).toBeVisible();
  /** Also the data for the browser has no name */
  expect(await page.content()).not.toContain("Frachtbuch");
});

test("a manager adds a citizen to the team, who then changes only the description and the screenshot of this app", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "app-verwalterin",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const developer = await createCitizen(prisma, { handle: "app-entwicklerin" });
  const app = await createExternalApp(prisma, {
    name: "Werft",
    slug: "werft",
    isPublished: false,
  });
  const otherApp = await createExternalApp(prisma, {
    name: "Kantine",
    slug: "kantine",
  });

  await signIn(manager.user);
  await page.goto(`/app/apps/external/${app.id}`);
  await waitForAppShellHydration(page);
  const team = sectionByHeading(page, "Verantwortliche");
  await pickFromSearch(page, team.getByRole("combobox"), "app-entwicklerin");
  await team.getByRole("button", { name: "Speichern" }).click();
  await expect
    .poll(() =>
      prisma.accessGrant.count({
        where: { externalAppId: app.id, granteeCitizenId: developer.entity.id },
      }),
    )
    .toBe(1);

  await signIn(developer.user);
  await page.goto("/app/apps/external");
  const table = page.locator("#main-content");
  await expect(table.getByRole("link", { name: "Werft" })).toBeVisible();
  await expect(table.getByRole("link", { name: "Kantine" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Neue App" })).toHaveCount(0);

  await page.goto(`/app/apps/external/${otherApp.id}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  await page.goto(`/app/apps/external/${app.id}`);
  await waitForAppShellHydration(page);
  for (const heading of ["Sichtbarkeit", "Verantwortliche", "Iframe"])
    await expect(sectionByHeading(page, heading)).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Inhalt" }).getByRole("link"),
  ).toHaveText(["Allgemein", "Screenshot"]);

  const details = sectionByHeading(page, "Allgemein");
  await expect(details.getByLabel("Name", { exact: true })).toHaveCount(0);
  await details.getByLabel("Beschreibung").fill("Plant den Bau der Schiffe.");
  await details.getByRole("button", { name: "Speichern" }).click();
  await expect
    .poll(
      async () =>
        (await prisma.externalApp.findUniqueOrThrow({ where: { id: app.id } }))
          .description,
    )
    .toBe("Plant den Bau der Schiffe.");

  await sectionByHeading(page, "Screenshot")
    .locator('input[type="file"]')
    .setInputFiles(imagePath);
  await expect
    .poll(
      async () =>
        (await prisma.externalApp.findUniqueOrThrow({ where: { id: app.id } }))
          .imageId,
      /** See PROBE_TIMEOUT in uploads.spec.ts */
      { timeout: 20_000 },
    )
    .not.toBeNull();
});

test("a new address of an app keeps the favorites and the changes of a different user, and closes the old address", async ({
  page,
  prisma,
  signIn,
}) => {
  await answerForExternalApps(page);
  const manager = await createCitizen(prisma, {
    handle: "app-verwalterin",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const app = await createExternalApp(prisma, { name: "Funk", slug: "funk" });
  const favorite = await prisma.favorite.create({
    data: { citizenId: manager.entity.id, appKey: "external:funk" },
  });

  await signIn(manager.user);
  await page.goto(`/app/apps/external/${app.id}`);
  await waitForAppShellHydration(page);
  const details = sectionByHeading(page, "Allgemein");
  await prisma.externalApp.update({
    where: { id: app.id },
    data: { description: "Alle Kanäle", publishedAt: null },
  });
  await details.getByLabel("Adresse").fill("funkraum");
  await details.getByRole("button", { name: "Speichern" }).click();
  await expect(confirmationDialog(page)).toHaveAccessibleName(
    "Adresse ändern?",
  );
  await confirmationDialog(page)
    .getByRole("button", { name: "Ändern" })
    .click();

  await expect
    .poll(
      async () =>
        (
          await prisma.favorite.findUniqueOrThrow({
            where: { id: favorite.id },
          })
        ).appKey,
    )
    .toBe("external:funkraum");
  expect(
    await prisma.externalApp.findUniqueOrThrow({ where: { id: app.id } }),
  ).toMatchObject({ description: "Alle Kanäle", publishedAt: null });
  await expect(details.getByLabel("Beschreibung")).toHaveValue("Alle Kanäle");
  await page.goto("/app/external/funkraum");
  await expect(appFrame(page)).toBeVisible();
  await page.goto("/app/external/funk");
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
});

test("after a manager turned on the login, the app gets a token with only the selected permissions", async ({
  page,
  prisma,
  signIn,
}) => {
  await answerForExternalApps(page);
  const manager = await createCitizen(prisma, {
    handle: "app-verwalterin",
    permissionStrings: [...MANAGER_PERMISSIONS, "event;read"],
  });
  const app = await createExternalApp(prisma, {
    name: "Tresor",
    slug: "tresor",
  });

  await signIn(manager.user);
  await page.goto(`/app/apps/external/${app.id}`);
  await waitForAppShellHydration(page);
  const login = sectionByHeading(page, "Anmeldung");
  await toggleLabel(login, page.locator('[name="hasToken"]')).click();
  await login.getByLabel("Audience").fill("https://tresor.test");
  const picker = page.getByRole("dialog", { name: "Berechtigungen auswählen" });
  await clickUntilVisible(
    login.getByRole("button", { name: "Berechtigungen auswählen" }),
    picker,
  );
  await picker.getByRole("option", { name: "event", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await login.getByRole("button", { name: "Speichern" }).click();
  await confirmationDialog(page)
    .getByRole("button", { name: "Einschalten" })
    .click();
  await expect
    .poll(() =>
      prisma.externalAppIframe.findUniqueOrThrow({
        where: { externalAppId: app.id },
        select: { tokenAudience: true, tokenPermissionResources: true },
      }),
    )
    .toEqual({
      tokenAudience: "https://tresor.test",
      tokenPermissionResources: ["event"],
    });

  await page.goto("/app/external/tresor");
  const source = new URL((await appFrame(page).getAttribute("src")) ?? "");
  const [, encodedClaims = ""] = (source.searchParams.get("jwt") ?? "").split(
    ".",
  );
  const claims = JSON.parse(
    Buffer.from(encodedClaims, "base64url").toString("utf8"),
  ) as Record<string, unknown>;
  /** Single values, so that a failure never prints the token */
  expect(claims.aud).toBe("https://tresor.test");
  expect(claims.sub).toBe(manager.entity.id);
  expect(claims.permissions).toEqual(["event;read"]);
});

test("nobody can open an app after a manager turned off its iframe, and a deleted app leaves the list", async ({
  page,
  prisma,
  signIn,
}) => {
  await answerForExternalApps(page);
  const manager = await createCitizen(prisma, {
    handle: "app-verwalterin",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const app = await createExternalApp(prisma, {
    name: "Altlast",
    slug: "altlast",
  });

  await signIn(manager.user);
  await page.goto(`/app/apps/external/${app.id}`);
  await waitForAppShellHydration(page);
  const iframe = sectionByHeading(page, "Iframe");
  await iframe.getByRole("button", { name: "Ausschalten" }).click();
  await confirmationDialog(page)
    .getByRole("button", { name: "Ausschalten" })
    .click();
  await expect(
    iframe.getByRole("button", { name: "Einschalten" }),
  ).toBeVisible();
  await expect(sectionByHeading(page, "Anmeldung")).toHaveCount(0);

  await page.goto("/app/external/altlast");
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  await page.goto(`/app/apps/external/${app.id}`);
  await waitForAppShellHydration(page);
  await page.getByRole("button", { name: "Löschen" }).click();
  await confirmationDialog(page)
    .getByRole("button", { name: "Löschen" })
    .click();
  await expect(page).toHaveURL(/\/app\/apps\/external$/);
  await expect(
    page.getByText("Noch keine externen Apps.").filter({ visible: true }),
  ).toBeVisible();
  expect(await prisma.externalApp.count()).toBe(0);
  await expectAuditEvents(prisma, ["EXTERNAL_APP_DELETED"]);
});
