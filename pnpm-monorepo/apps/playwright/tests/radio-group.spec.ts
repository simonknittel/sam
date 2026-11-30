import { WikiPageSidebarMode } from "@sam-monorepo/database/client";
import {
  createAppEvent,
  createCitizen,
  createRole,
  createWikiPage,
  EventVisibility,
  futureEvent,
  WikiPageVisibility,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  modal,
  pickRoles,
  SAVED_TEXT,
  sectionByHeading,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

/**
 * These tests examine the RadioGroup component: the form submits the choice,
 * and the choice stays after the action of the form.
 */

test("a manager hides a wiki page from the sidebar", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "radio-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const wikiPage = await createWikiPage(prisma, {
    title: "Radioseite",
    visibility: WikiPageVisibility.PUBLIC,
  });

  await signIn(manager.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);

  const dialog = modal(page, "Sichtbarkeit in der Seitenleiste");
  await clickUntilVisible(
    page.getByRole("button", { name: "Sichtbarkeit in der Seitenleiste" }),
    dialog,
  );
  await toggleLabel(dialog, /^Ausgeblendet$/).click();
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(async () => {
      const { sidebarMode } = await prisma.wikiPage.findUniqueOrThrow({
        where: { id: wikiPage.id },
      });
      return sidebarMode;
    })
    .toBe(WikiPageSidebarMode.HIDDEN);
});

test("a radio group keeps its selection after the action of its form", async ({
  page,
  prisma,
  signIn,
}) => {
  const role = await createRole(prisma, { name: "eingeweihte" });
  const creator = await createCitizen(prisma, {
    handle: "radio-orga",
    permissionStrings: ["event;read", "otherRole;read;roleId=*"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Auswahl",
    createdById: creator.entity.id,
    ...futureEvent(),
  });

  await signIn(creator.user);
  await page.goto(`/app/events/${event.id}/settings`);
  await waitForAppShellHydration(page);

  const restricted = page.getByRole("radio", { name: "Eingeschränkt" });
  const saveButton = sectionByHeading(page, "Sichtbarkeit").getByRole(
    "button",
    { name: "Speichern" },
  );
  await toggleLabel(page, /^Eingeschränkt$/).click();
  await pickRoles(page.getByRole("button", { name: "Rolle auswählen" }), [
    role.name,
  ]);
  await saveButton.click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  /**
   * The toast shows before the action ends. At the end, React enables the
   * button again and resets the form, and the choice must stay.
   */
  await expect(saveButton).toBeEnabled();
  await expect(restricted).toBeChecked();
  await expect
    .poll(async () => {
      const { visibility, visibilityRoles } =
        await prisma.event.findUniqueOrThrow({
          where: { id: event.id },
          include: { visibilityRoles: true },
        });
      return {
        visibility,
        roleIds: visibilityRoles.map(({ roleId }) => roleId),
      };
    })
    .toEqual({ visibility: EventVisibility.RESTRICTED, roleIds: [role.id] });

  /** The save of a different tile refreshes the page */
  await page.getByLabel("Titel").fill("Operation Auswahl II");
  await sectionByHeading(page, "Stammdaten")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect
    .poll(() =>
      prisma.event.findUniqueOrThrow({
        where: { id: event.id },
        include: { visibilityRoles: true },
      }),
    )
    .toMatchObject({
      name: "Operation Auswahl II",
      visibility: EventVisibility.RESTRICTED,
      visibilityRoles: [{ roleId: role.id }],
    });
  await expect(restricted).toBeChecked();
});
