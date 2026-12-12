import { SettingKey } from "@sam-monorepo/domain";
import { expectAuditEvents } from "../fixtures/audit";
import {
  assignRole,
  createCitizen,
  createRole,
  setHumanResourcesRoles,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  pickRoles,
  rolePickerChips,
  SAVED_TEXT,
  sectionByHeading,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { findAdminSettingValue } from "../fixtures/settings";
import { expect, test } from "../fixtures/test";

test("the Human Resources roles are selected on the IAM settings page and their holders show on the clearance page", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });

  const humanResourcesRole = await createRole(prisma, {
    name: "Human Resources",
    maxLevel: 2,
  });
  const leadershipRole = await createRole(prisma, { name: "HR-Leitung" });
  await prisma.role.update({
    where: { id: leadershipRole.id },
    data: { inherits: { connect: { id: humanResourcesRole.id } } },
  });
  const loginBlockingRole = await createRole(prisma, {
    name: "Gesperrt",
    permissionStrings: ["login;negate"],
  });

  const fullMember = await createCitizen(prisma, { handle: "hr-voll" });
  await assignRole(prisma, fullMember.entity, humanResourcesRole, {
    currentLevel: 2,
  });
  const trainee = await createCitizen(prisma, { handle: "hr-lehrling" });
  await assignRole(prisma, trainee.entity, humanResourcesRole, {
    currentLevel: 1,
  });
  const blockedMember = await createCitizen(prisma, { handle: "hr-gesperrt" });
  await assignRole(prisma, blockedMember.entity, humanResourcesRole, {
    currentLevel: 2,
  });
  await assignRole(prisma, blockedMember.entity, loginBlockingRole);
  const deletedMember = await createCitizen(prisma, {
    handle: "hr-geloescht",
  });
  await assignRole(prisma, deletedMember.entity, humanResourcesRole, {
    currentLevel: 2,
  });
  await prisma.citizen.update({
    where: { id: deletedMember.entity.id },
    data: { deletedAt: new Date(), userId: null },
  });
  const leader = await createCitizen(prisma, { handle: "hr-leitung" });
  await assignRole(prisma, leader.entity, leadershipRole);

  await signIn(admin.user);
  await page.goto("/app/iam/settings");
  await waitForAppShellHydration(page);

  const settingTile = sectionByHeading(page, "Human Resources");
  const selectedRoles = rolePickerChips(settingTile);
  await pickRoles(
    settingTile.getByRole("button", { name: "Rolle auswählen" }),
    ["Human Resources"],
  );
  await expect(selectedRoles).toHaveText(["Human Resources"]);

  await settingTile.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(() => findAdminSettingValue(prisma, SettingKey.HumanResourcesRoleIds))
    .toEqual([humanResourcesRole.id]);
  await expectAuditEvents(prisma, ["SETTING_UPDATED"]);

  await page.reload();
  await expect(selectedRoles).toHaveText(["Human Resources"]);

  /**
   * Not listed: below the maximum level, without the login, deleted, and
   * without the role.
   */
  const newcomer = await createCitizen(prisma, {
    handle: "neuling",
    canLogIn: false,
  });
  await switchUser(newcomer.user);
  await page.goto("/clearance");
  await expect(
    page.getByRole("heading", { name: "Anmeldung erfolgreich" }),
  ).toBeVisible();

  const contactsPopup = page.getByRole("dialog", { name: "Human Resources" });
  await clickUntilVisible(
    page.getByRole("button", { name: "Human Resources" }),
    contactsPopup,
  );
  await expect(contactsPopup.getByRole("listitem")).toHaveText([
    "hr-leitung",
    "hr-voll",
  ]);
});

test("a deleted role leaves the Human Resources roles, and the tile still saves", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const keptRole = await createRole(prisma, { name: "Human Resources" });
  const deletedRole = await createRole(prisma, {
    name: "Alte Personalabteilung",
  });
  await setHumanResourcesRoles(prisma, [keptRole.id, deletedRole.id]);
  await prisma.role.delete({ where: { id: deletedRole.id } });

  await signIn(admin.user);
  await page.goto("/app/iam/settings");
  await waitForAppShellHydration(page);

  const settingTile = sectionByHeading(page, "Human Resources");
  await expect(rolePickerChips(settingTile)).toHaveText(["Human Resources"]);
  await settingTile.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(() => findAdminSettingValue(prisma, SettingKey.HumanResourcesRoleIds))
    .toEqual([keptRole.id]);
});

test("without Human Resources roles the clearance page shows plain text", async ({
  page,
  prisma,
  signIn,
}) => {
  const humanResourcesRole = await createRole(prisma, {
    name: "Human Resources",
  });
  const member = await createCitizen(prisma, { handle: "hr-voll" });
  await assignRole(prisma, member.entity, humanResourcesRole);
  const newcomer = await createCitizen(prisma, {
    handle: "neuling",
    canLogIn: false,
  });

  await signIn(newcomer.user);
  await page.goto("/clearance");
  await expect(
    page.getByText("Bitte melde dich bei Human Resources oder der Leitung"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Human Resources" }),
  ).toHaveCount(0);
});
