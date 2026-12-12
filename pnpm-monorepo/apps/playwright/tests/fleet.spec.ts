import type { Page } from "@playwright/test";
import {
  ShipAcquisitionSource,
  VariantStatus,
} from "@sam-monorepo/database/client";
import {
  ExternalService,
  WikiPageVisibilityChoice,
} from "@sam-monorepo/domain";
import { expectAuditEvents } from "../fixtures/audit";
import {
  addCitizenToOrganization,
  createCitizen,
  createVariant,
  createWikiPage,
} from "../fixtures/factories";
import {
  BAD_REQUEST_TEXT,
  clickUntilUrl,
  clickUntilVisible,
  DELETED_TEXT,
  fillUntilUrl,
  fillUntilVisible,
  hoverUntilVisible,
  inlineEditorTrigger,
  modal,
  NOT_FOUND_TEXT,
  pickFilterOption,
  RESOURCE_NOT_FOUND_TEXT,
  SAVED_TEXT,
  saveInlineEditor,
  statisticTile,
  toggleLabel,
  variantPickerPopover,
  variantPickerSearchField,
} from "../fixtures/interactions";
import { holdServerActions } from "../fixtures/server-actions";
import { expect, test } from "../fixtures/test";

test("the org fleet filters narrow the server-rendered table", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "flotten-beobachter",
    permissionStrings: ["orgFleet;read", "organizationMembership;read"],
  });
  const owner = await createCitizen(prisma, { handle: "schiffs-besitzer" });
  await addCitizenToOrganization(prisma, owner);

  const polaris = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
    status: VariantStatus.FLIGHT_READY,
  });
  const carrack = await createVariant(prisma, {
    manufacturerName: "Anvil Aerospace",
    seriesName: "Carrack",
    variantName: "Carrack",
    status: VariantStatus.NOT_FLIGHT_READY,
  });
  await prisma.ship.createMany({
    data: [
      { ownerId: owner.entity.id, variantId: polaris.variant.id },
      { ownerId: owner.entity.id, variantId: polaris.variant.id },
      { ownerId: owner.entity.id, variantId: carrack.variant.id },
    ],
  });

  await signIn(viewer.user);
  await page.goto("/app/fleet/org");

  const polarisRow = page.getByRole("row").filter({ hasText: "Polaris" });
  const carrackRow = page.getByRole("row").filter({ hasText: "Carrack" });
  await expect(polarisRow).toBeVisible();
  await expect(
    polarisRow.getByRole("cell", { name: "2", exact: true }),
  ).toBeVisible();
  await expect(carrackRow).toBeVisible();
  await expect(
    carrackRow.getByRole("cell", { name: "1", exact: true }),
  ).toBeVisible();

  await expect(page.locator("tbody tr").first()).toContainText("Polaris");

  await fillUntilUrl(page, page.getByLabel("Name"), "Polaris", /q=Polaris/);
  await expect(carrackRow).not.toBeVisible();
  await expect(polarisRow).toBeVisible();

  await page.goto("/app/fleet/org");
  await expect(carrackRow).toBeVisible();
  await clickUntilUrl(
    page,
    toggleLabel(page, "Flight ready"),
    /flight_ready=flight_ready/,
  );
  await expect(carrackRow).not.toBeVisible();
  await expect(polarisRow).toBeVisible();

  await page.goto("/app/fleet/org?sort=name-asc");
  await expect(page.locator("tbody tr").first()).toContainText("Carrack");
});

test("a citizen adds a ship through the picker, and my fleet and the org fleet count it and its value", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "schiffs-besitzer",
    permissionStrings: [
      "ship;manage",
      "orgFleet;read",
      "organizationMembership;read",
    ],
  });
  await addCitizenToOrganization(prisma, owner);
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
    status: VariantStatus.FLIGHT_READY,
  });
  const { variant: carrack } = await createVariant(prisma, {
    manufacturerName: "Anvil Aerospace",
    seriesName: "Carrack",
    variantName: "Carrack",
  });
  await prisma.variantTag.create({
    data: {
      key: "Rolle",
      value: "Erkundung",
      variants: { connect: { id: carrack.id } },
    },
  });
  await prisma.variant.update({
    where: { id: variant.id },
    data: { storePriceUsdCents: 97_500, inGamePriceAuec: 26_400_000 },
  });

  await signIn(owner.user);
  await page.goto("/app/fleet/my-ships");
  await expect(
    page.getByText("Du hast noch keine Schiffe eingetragen."),
  ).toBeVisible();

  const addModal = modal(page, "Schiff hinzufügen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Hinzufügen" }).first(),
    addModal,
  );
  await addModal.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(addModal.getByText("Wähle ein Schiff aus.")).toBeVisible();

  const shipPicker = variantPickerPopover(page);
  const shipOptions = shipPicker.getByRole("option");
  const tag = shipPicker.getByRole("button", { name: "Rolle: Erkundung" });
  await clickUntilVisible(
    addModal.getByRole("button", { name: "Schiff auswählen" }),
    shipPicker,
  );
  await expect(shipOptions).toHaveCount(2);
  await expect(
    shipPicker
      .getByRole("group", { name: "Anvil Aerospace" })
      .getByRole("option"),
  ).toHaveText("Carrack");
  await tag.click();
  await expect(shipOptions).toHaveCount(1);
  await expect(shipOptions).toContainText("Carrack");
  await tag.click();
  await variantPickerSearchField(shipPicker).fill("polaris");
  await expect(shipOptions).toHaveCount(1);
  await shipOptions.click();
  await expect(shipPicker).toBeHidden();
  await expect(addModal.getByText("Wähle ein Schiff aus.")).toBeHidden();

  await addModal.getByLabel("Herkunft").selectOption({ label: "Store" });
  await addModal.getByLabel("Schiffsname").fill("Sternenfaust");
  await addModal.getByLabel("Notiz").fill("Mit Snub-Fighter");
  await addModal.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(addModal).not.toBeVisible();

  const shipRow = page.getByRole("row").filter({ hasText: "Polaris" });
  await expect(shipRow).toContainText("Sternenfaust");
  await expect(shipRow).toContainText("Store");
  await expect(shipRow).toContainText("Mit Snub-Fighter");
  expect(await prisma.ship.findFirst()).toMatchObject({
    name: "Sternenfaust",
    ownerId: owner.entity.id,
    variantId: variant.id,
    acquisitionSource: ShipAcquisitionSource.STORE,
    note: "Mit Snub-Fighter",
  });
  await expect(statisticTile(page, "Schiffe")).toContainText("1");
  await expect(statisticTile(page, "Wert (Herkunft: Store)")).toContainText(
    "$975",
  );
  await expect(statisticTile(page, "Wert (Herkunft: Store)")).toContainText(
    "26.400.000 aUEC",
  );

  await page.goto("/app/fleet/org");
  await expect(statisticTile(page, "Schiffe")).toContainText("1");
  await expect(statisticTile(page, "Citizen")).toContainText("1");
  await expect(statisticTile(page, "Wert (Herkunft: Store)")).toContainText(
    "$975",
  );
  await expect(statisticTile(page, "Wert (Herkunft: Store)")).toContainText(
    "26.400.000 aUEC",
  );
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: "Polaris" })
      .getByRole("cell", { name: "1", exact: true }),
  ).toBeVisible();
});

test("a citizen edits the name and the Herkunft of a ship inline, and the values and the Herkunft filter follow the edit", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "schiffs-besitzer",
    permissionStrings: ["ship;manage"],
  });
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
  });
  await prisma.variant.update({
    where: { id: variant.id },
    data: { storePriceUsdCents: 97_500 },
  });
  const ship = await prisma.ship.create({
    data: {
      ownerId: owner.entity.id,
      variantId: variant.id,
      name: "Sternenfaust",
      acquisitionSource: ShipAcquisitionSource.STORE,
      note: "Mit Snub-Fighter",
    },
  });

  await signIn(owner.user);
  await page.goto("/app/fleet/my-ships");

  const shipRow = page.getByRole("row").filter({ hasText: "Polaris" });
  const nameInput = page.locator('input[name="name"]');
  await clickUntilVisible(
    inlineEditorTrigger(shipRow).filter({ hasText: "Sternenfaust" }),
    nameInput,
  );
  await nameInput.fill("Sternenhammer");
  await saveInlineEditor(page);
  await expect(shipRow).toContainText("Sternenhammer");

  const acquisitionSourceSelect = page.locator(
    'select[name="acquisitionSource"]',
  );
  await clickUntilVisible(
    inlineEditorTrigger(shipRow).filter({ hasText: "Store" }),
    acquisitionSourceSelect,
  );
  await acquisitionSourceSelect.selectOption({ label: "In-game" });
  await saveInlineEditor(page);
  // The options of the open select contain "In-game" too
  await expect(acquisitionSourceSelect).toBeHidden();
  await expect(shipRow).toContainText("In-game");
  expect(
    await prisma.ship.findUniqueOrThrow({ where: { id: ship.id } }),
  ).toMatchObject({
    name: "Sternenhammer",
    acquisitionSource: ShipAcquisitionSource.IN_GAME,
    note: "Mit Snub-Fighter",
  });
  /** The server renders the tiles, thus the edit refreshed the page */
  await expect(statisticTile(page, "Wert (Herkunft: In-game)")).toContainText(
    "$975",
  );

  await pickFilterOption(page, "Herkunft", "Store");
  await expect(page).toHaveURL(/acquisition_source=store/);
  await expect(shipRow).not.toBeVisible();
  await pickFilterOption(page, "Herkunft", "In-game");
  await expect(page).toHaveURL(/acquisition_source=in_game/);
  await expect(shipRow).toBeVisible();
});

test("a citizen deletes a ship, and the org fleet no longer counts it", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "schiffs-besitzer",
    permissionStrings: [
      "ship;manage",
      "orgFleet;read",
      "organizationMembership;read",
    ],
  });
  await addCitizenToOrganization(prisma, owner);
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
  });
  const ship = await prisma.ship.create({
    data: {
      ownerId: owner.entity.id,
      variantId: variant.id,
      name: "Sternenhammer",
    },
  });

  await signIn(owner.user);
  await page.goto("/app/fleet/org");
  await expect(statisticTile(page, "Schiffe")).toContainText("1");

  await page.goto("/app/fleet/my-ships");
  const deleteDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    page.getByRole("row").filter({ hasText: "Polaris" }).getByTitle("Löschen"),
    deleteDialog,
  );
  await expect(deleteDialog).toContainText("Schiff löschen?");
  await expect(deleteDialog).toContainText(
    'Willst du "Sternenhammer" löschen?',
  );
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect(
    page.getByText("Du hast noch keine Schiffe eingetragen."),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await prisma.ship.findUniqueOrThrow({ where: { id: ship.id } }))
          .deletedAt,
    )
    .not.toBeNull();

  await page.goto("/app/fleet/org");
  await expect(statisticTile(page, "Schiffe")).toContainText("0");
});

test("the Neu menu of the top bar adds a ship to my fleet only with the ship permission", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "menue-besitzer",
    permissionStrings: ["ship;manage"],
  });
  await createVariant(prisma, {
    manufacturerName: "Drake Interplanetary",
    seriesName: "Cutlass",
    variantName: "Cutlass Black",
  });

  await signIn(owner.user);
  /** Somewhere outside the fleet app, since the menu is in the shell */
  await page.goto("/app/apps");

  const createMenu = page.getByRole("dialog", { name: "Neu erstellen" });
  const openCreateMenu = () =>
    clickUntilVisible(
      page.getByRole("button", { name: "Neu", exact: true, expanded: false }),
      createMenu,
    );
  await openCreateMenu();
  await createMenu.getByRole("button", { name: "Schiff", exact: true }).click();

  const addModal = modal(page, "Schiff hinzufügen");
  const shipPicker = variantPickerPopover(page);
  await clickUntilVisible(
    addModal.getByRole("button", { name: "Schiff auswählen" }),
    shipPicker,
  );
  await shipPicker.getByRole("option", { name: "Cutlass Black" }).click();
  await addModal.getByLabel("Herkunft").selectOption({ label: "Store" });
  await addModal.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(addModal).not.toBeVisible();
  await expect
    .poll(() => prisma.ship.count({ where: { ownerId: owner.entity.id } }))
    .toBe(1);

  const outsider = await createCitizen(prisma, { handle: "ohne-schiffe" });
  await switchUser(outsider.user);
  await page.goto("/app/apps");
  await openCreateMenu();
  await expect(
    createMenu.getByRole("button", { name: "Schiff", exact: true }),
  ).toHaveCount(0);
});

test("the variant popover shows the name, the Herkunft and the Notiz only for an individual ship", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "schiffs-besitzer",
    permissionStrings: [
      "ship;manage",
      "orgFleet;read",
      "organizationMembership;read",
    ],
  });
  await addCitizenToOrganization(prisma, owner);
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Anvil Aerospace",
    seriesName: "Carrack",
    variantName: "Carrack",
    status: VariantStatus.FLIGHT_READY,
  });
  await prisma.ship.create({
    data: {
      ownerId: owner.entity.id,
      variantId: variant.id,
      name: "Sternenfaust",
      acquisitionSource: ShipAcquisitionSource.STORE,
      note: "Mit Snub-Fighter",
    },
  });

  await signIn(owner.user);
  await page.goto("/app/fleet/my-ships");

  const popover = page.getByRole("dialog", { name: "Schiffsdetails" });
  await hoverUntilVisible(
    page
      .getByRole("row")
      .filter({ hasText: "Carrack" })
      .getByRole("link", { name: "Carrack" }),
    popover,
  );

  await expect(popover).toContainText("Anvil Aerospace");
  await expect(popover).toContainText("Sternenfaust");
  await expect(popover).toContainText("Store");
  await expect(popover).toContainText("Mit Snub-Fighter");
  await expect(popover.getByRole("link", { name: "Carrack" })).toHaveAttribute(
    "href",
    `/app/fleet/variant/${variant.id}`,
  );

  await page.goto("/app/fleet/org");
  await hoverUntilVisible(
    page
      .getByRole("row")
      .filter({ hasText: "Carrack" })
      .getByRole("link", { name: "Carrack" }),
    popover,
  );
  await expect(popover).toContainText("Anvil Aerospace");
  await expect(popover).not.toContainText("Sternenfaust");
  await expect(popover).not.toContainText("Mit Snub-Fighter");
});

test("the variant popover shows the details of the variant, its wiki page and only for a manager its settings", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "flotten-beobachter",
    permissionStrings: ["orgFleet;read", "organizationMembership;read"],
  });
  const manager = await createCitizen(prisma, {
    handle: "flotten-verwalter",
    permissionStrings: [
      "orgFleet;read",
      "organizationMembership;read",
      "manufacturersSeriesAndVariants;manage",
    ],
  });
  await addCitizenToOrganization(prisma, viewer);
  const { manufacturer, series, variant } = await createVariant(prisma, {
    manufacturerName: "Drake Interplanetary",
    seriesName: "Cutlass",
    variantName: "Cutlass Black",
    status: VariantStatus.NOT_FLIGHT_READY,
  });
  const wikiPage = await createWikiPage(prisma, {
    title: "Cutlass Handbuch",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await prisma.variant.update({
    where: { id: variant.id },
    data: {
      wikiPageId: wikiPage.id,
      tags: { create: { key: "Rolle", value: "Fracht" } },
      externalLinks: {
        create: {
          serviceName: ExternalService.STAR_CITIZEN_WIKI,
          url: "https://example.com/cutlass",
        },
      },
    },
  });
  await prisma.ship.createMany({
    data: [
      { ownerId: viewer.entity.id, variantId: variant.id },
      { ownerId: viewer.entity.id, variantId: variant.id },
    ],
  });

  const popover = page.getByRole("dialog", { name: "Schiffsdetails" });
  const variantLink = page
    .getByRole("row")
    .filter({ hasText: "Cutlass Black" })
    .getByRole("link", { name: "Cutlass Black" });

  await signIn(viewer.user);
  await page.goto("/app/fleet/org");
  await hoverUntilVisible(variantLink, popover);

  await expect(popover.getByRole("list", { name: "Tags" })).toContainText(
    "Fracht",
  );
  await expect(popover.getByRole("term")).toHaveText([
    "Flight ready",
    "Einzelschiffe",
  ]);
  await expect(popover.getByRole("definition")).toHaveText(["Nein", "2"]);
  await expect(
    popover.getByRole("list", { name: "Links" }).getByRole("link", {
      name: "Star Citizen Wiki",
    }),
  ).toHaveAttribute("href", "https://example.com/cutlass");
  await expect(
    popover.getByRole("link", { name: "Wiki", exact: true }),
  ).toHaveAttribute("href", `/app/fleet/variant/${variant.id}`);
  await expect(
    popover.getByRole("link", { name: "Einstellungen" }),
  ).toHaveCount(0);

  await switchUser(manager.user);
  await page.goto("/app/fleet/org");
  await hoverUntilVisible(variantLink, popover);

  await expect(
    popover.getByRole("link", { name: "Einstellungen" }),
  ).toHaveAttribute(
    "href",
    `/app/fleet/settings/manufacturer/${manufacturer.id}/series/${series.id}`,
  );
});

test("the ship count of a variant ignores deleted ships and the ships of deleted owners", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "flotten-beobachter",
    permissionStrings: ["orgFleet;read"],
  });
  const owner = await createCitizen(prisma, { handle: "schiffs-besitzer" });
  const deletedOwner = await createCitizen(prisma, {
    handle: "geloeschter-besitzer",
  });
  await prisma.citizen.update({
    where: { id: deletedOwner.entity.id },
    data: { deletedAt: new Date(), userId: null },
  });
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
    status: VariantStatus.FLIGHT_READY,
  });
  await prisma.ship.createMany({
    data: [
      { ownerId: owner.entity.id, variantId: variant.id },
      { ownerId: owner.entity.id, variantId: variant.id },
      {
        ownerId: owner.entity.id,
        variantId: variant.id,
        deletedAt: new Date(),
      },
      { ownerId: deletedOwner.entity.id, variantId: variant.id },
    ],
  });

  await signIn(viewer.user);
  await page.goto(`/app/fleet/variant/${variant.id}`);

  await expect(
    statisticTile(page, "Einzelschiffe").locator(".sr-only"),
  ).toHaveText("2");
});

test("a manager creates a variant with a tag and a link, the tag records the manager as its author, and an edit without the rows removes the tag and the link", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "varianten-manager",
    permissionStrings: ["manufacturersSeriesAndVariants;manage"],
  });
  const { manufacturer, series } = await createVariant(prisma, {
    manufacturerName: "Aegis Dynamics",
    seriesName: "Avenger",
    variantName: "Avenger Titan",
  });

  await signIn(manager.user);
  await page.goto(
    `/app/fleet/settings/manufacturer/${manufacturer.id}/series/${series.id}`,
  );

  const createModal = modal(page, "Variante anlegen");
  await clickUntilVisible(
    page.getByRole("main").getByRole("button", { name: "Anlegen" }),
    createModal,
  );
  await createModal.getByLabel("Name", { exact: true }).fill("Avenger Stalker");

  // The tag rows and the external-link rows share the "Hinzufügen" label
  await clickUntilVisible(
    createModal.getByRole("button", { name: "Hinzufügen" }).first(),
    createModal.getByPlaceholder("Key"),
  );
  await createModal.getByPlaceholder("Key").fill("Class");
  await createModal.getByPlaceholder("Value").fill("Light");
  await clickUntilVisible(
    createModal.getByRole("button", { name: "Hinzufügen" }).last(),
    createModal.getByPlaceholder("https://..."),
  );
  await createModal
    .getByPlaceholder("https://...")
    .fill("https://example.com/stalker");

  await createModal.getByRole("button", { name: "Speichern" }).click();
  await expect(createModal).toHaveCount(0);

  await expect
    .poll(() => prisma.variantTag.findFirst())
    .toMatchObject({
      key: "Class",
      value: "Light",
      createdById: manager.entity.id,
    });

  const stalkerRow = page
    .getByRole("row")
    .filter({ hasText: "Avenger Stalker" });
  await expect(stalkerRow.getByText("Class", { exact: true })).toBeVisible();
  await expect(stalkerRow.getByText("Light", { exact: true })).toBeVisible();

  const editButton = page.getByRole("button", {
    name: "Bearbeiten",
    exact: true,
  });
  await clickUntilVisible(
    stalkerRow.getByRole("button", { name: "Aktionen" }),
    editButton,
  );
  const updateModal = modal(page, "Variante bearbeiten");
  await clickUntilVisible(editButton, updateModal);
  await expect(updateModal.getByLabel("Name", { exact: true })).toHaveValue(
    "Avenger Stalker",
  );

  const deleteRowButtons = updateModal.getByRole("button", { name: "Löschen" });
  await expect(deleteRowButtons).toHaveCount(2);
  await deleteRowButtons.first().click();
  await deleteRowButtons.first().click();
  await expect(deleteRowButtons).toHaveCount(0);

  await updateModal.getByRole("button", { name: "Speichern" }).click();
  await expect(updateModal).toHaveCount(0);

  expect(
    await prisma.variant.findFirstOrThrow({
      where: { name: "Avenger Stalker" },
      select: { tags: true, externalLinks: true },
    }),
  ).toEqual({ tags: [], externalLinks: [] });
});

test("a variant link that is not an http or https URL is a bad request", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "varianten-manager",
    permissionStrings: ["manufacturersSeriesAndVariants;manage"],
  });
  const { manufacturer, series } = await createVariant(prisma, {
    manufacturerName: "Aegis Dynamics",
    seriesName: "Avenger",
    variantName: "Avenger Titan",
  });

  await signIn(manager.user);
  await page.goto(
    `/app/fleet/settings/manufacturer/${manufacturer.id}/series/${series.id}`,
  );

  const createModal = modal(page, "Variante anlegen");
  await clickUntilVisible(
    page.getByRole("main").getByRole("button", { name: "Anlegen" }),
    createModal,
  );
  await createModal.getByLabel("Name", { exact: true }).fill("Avenger Stalker");

  const linkUrlInput = createModal.getByPlaceholder("https://...");
  await clickUntilVisible(
    createModal.getByRole("button", { name: "Hinzufügen" }).last(),
    linkUrlInput,
  );
  /**
   * The browser accepts this URL in a URL input, thus only the server can
   * refuse it
   */
  await linkUrlInput.fill("javascript:alert(1)");

  await createModal.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(BAD_REQUEST_TEXT)).toBeVisible();
  await expect(createModal).toBeVisible();
  expect(
    await prisma.variant.count({ where: { name: "Avenger Stalker" } }),
  ).toBe(0);
});

test("manufacturers and series can be created and renamed in the settings", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "flotten-admin",
    permissionStrings: ["manufacturersSeriesAndVariants;manage"],
  });

  await signIn(admin.user);
  await page.goto("/app/fleet/settings/manufacturer");

  const manufacturerModal = modal(page, "Hersteller anlegen");
  // The top bar has its own "Neu" (create menu) — scope to the page content
  await clickUntilVisible(
    page.getByRole("main").getByRole("button", { name: "Neu" }),
    manufacturerModal,
  );
  await manufacturerModal.getByLabel("Name").fill("Aegis Dynamics");
  await manufacturerModal.getByRole("button", { name: "Speichern" }).click();
  /** Strictly one toast: a save must not show its toast two times */
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(1);
  await expect(manufacturerModal).not.toBeVisible();
  await expect(
    page.getByRole("link", { name: "Aegis Dynamics" }),
  ).toBeVisible();
  const manufacturer = await prisma.manufacturer.findFirst();
  expect(manufacturer?.name).toBe("Aegis Dynamics");
  /** The next saves show the same text, thus this toast must go first */
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(0);

  await page.getByRole("link", { name: "Aegis Dynamics" }).click();
  await expect(page).toHaveURL(
    `/app/fleet/settings/manufacturer/${manufacturer!.id}`,
  );
  const nameInput = page.locator('input[name="name"]');
  await clickUntilVisible(inlineEditorTrigger(page), nameInput);
  await nameInput.fill("Aegis Dynamics GmbH");
  await saveInlineEditor(page);
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(1);
  await expect
    .poll(async () => (await prisma.manufacturer.findFirst())?.name)
    .toBe("Aegis Dynamics GmbH");
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(0);

  const seriesModal = modal(page, "Serie anlegen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Anlegen" }),
    seriesModal,
  );
  await expect(seriesModal.getByRole("definition")).toHaveText(
    "Aegis Dynamics GmbH",
  );
  await seriesModal.getByLabel("Name").fill("Avenger");
  await seriesModal.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(1);
  await expect(seriesModal).not.toBeVisible();
  await expect(page.getByRole("link", { name: "Avenger" })).toBeVisible();
  const series = await prisma.series.findFirst();
  expect(series).toMatchObject({
    name: "Avenger",
    manufacturerId: manufacturer!.id,
  });

  await expectAuditEvents(prisma, [
    "MANUFACTURER_CREATED",
    "MANUFACTURER_UPDATED",
    "SERIES_CREATED",
  ]);
});

test("a manufacturer name that exists already shows the error and keeps the input", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "flotten-admin",
    permissionStrings: ["manufacturersSeriesAndVariants;manage"],
  });
  await prisma.manufacturer.create({ data: { name: "Aegis Dynamics" } });

  await signIn(admin.user);
  await page.goto("/app/fleet/settings/manufacturer");

  const manufacturerModal = modal(page, "Hersteller anlegen");
  await clickUntilVisible(
    page.getByRole("main").getByRole("button", { name: "Neu" }),
    manufacturerModal,
  );
  const nameInput = manufacturerModal.getByLabel("Name");
  await nameInput.fill("Aegis Dynamics");
  await manufacturerModal.getByRole("button", { name: "Speichern" }).click();

  await expect(
    page.getByText("Ein Hersteller mit diesem Namen existiert bereits."),
  ).toBeVisible();
  await expect(manufacturerModal).toBeVisible();
  await expect(nameInput).toHaveValue("Aegis Dynamics");
  expect(await prisma.manufacturer.count()).toBe(1);
  expect(
    await prisma.auditEvent.count({ where: { type: "MANUFACTURER_CREATED" } }),
  ).toBe(0);
});

test("a series of a manufacturer that a different user deleted shows the error and the current page", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "flotten-admin",
    permissionStrings: ["manufacturersSeriesAndVariants;manage"],
  });
  const manufacturer = await prisma.manufacturer.create({
    data: { name: "Aegis Dynamics" },
  });

  await signIn(admin.user);
  await page.goto(`/app/fleet/settings/manufacturer/${manufacturer.id}`);

  const seriesModal = modal(page, "Serie anlegen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Anlegen" }),
    seriesModal,
  );
  await seriesModal.getByLabel("Name").fill("Avenger");

  await prisma.manufacturer.delete({ where: { id: manufacturer.id } });

  /** The refresh removes the modal, thus the error shows as a toast */
  await seriesModal.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(RESOURCE_NOT_FOUND_TEXT)).toBeVisible();
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(seriesModal).toHaveCount(0);

  expect(await prisma.series.count()).toBe(0);
  expect(
    await prisma.auditEvent.count({ where: { type: "SERIES_CREATED" } }),
  ).toBe(0);
});

const openDeleteDialog = async (
  page: Page,
  rowText: string,
  dialogTitle: string,
) => {
  const deleteButton = page.getByRole("button", {
    name: "Löschen",
    exact: true,
  });
  await clickUntilVisible(
    page
      .getByRole("row")
      .filter({ hasText: rowText })
      .getByRole("button", { name: "Aktionen" }),
    deleteButton,
  );
  const dialog = page.getByRole("alertdialog");
  await clickUntilVisible(deleteButton, dialog);
  await expect(dialog.getByText(dialogTitle)).toBeVisible();
  return dialog;
};

test("a variant, its series and its manufacturer are deleted through the settings", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "flotten-admin",
    permissionStrings: ["manufacturersSeriesAndVariants;manage"],
  });
  const { manufacturer, series, variant } = await createVariant(prisma, {
    manufacturerName: "Aegis Dynamics",
    seriesName: "Avenger",
    variantName: "Avenger Titan",
  });

  await signIn(admin.user);

  const deleteThroughRowActions = async (
    rowText: string,
    dialogTitle: string,
  ) => {
    const dialog = await openDeleteDialog(page, rowText, dialogTitle);
    await dialog.getByRole("button", { name: "Löschen" }).click();
  };

  await page.goto(
    `/app/fleet/settings/manufacturer/${manufacturer.id}/series/${series.id}`,
  );
  await deleteThroughRowActions(variant.name, "Variante löschen?");
  await expect
    .poll(() => prisma.variant.count({ where: { id: variant.id } }))
    .toBe(0);

  await page.goto(`/app/fleet/settings/manufacturer/${manufacturer.id}`);
  await deleteThroughRowActions(series.name, "Serie löschen?");
  await expect
    .poll(() => prisma.series.count({ where: { id: series.id } }))
    .toBe(0);

  await page.goto("/app/fleet/settings/manufacturer");
  await deleteThroughRowActions(manufacturer.name, "Hersteller löschen?");
  await expect
    .poll(() => prisma.manufacturer.count({ where: { id: manufacturer.id } }))
    .toBe(0);

  await expectAuditEvents(prisma, [
    "VARIANT_DELETED",
    "SERIES_DELETED",
    "MANUFACTURER_DELETED",
  ]);
});

test("a delete of a variant that a different user deleted shows the message and the current list", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "flotten-admin",
    permissionStrings: ["manufacturersSeriesAndVariants;manage"],
  });
  const { manufacturer, series, variant } = await createVariant(prisma, {
    manufacturerName: "Aegis Dynamics",
    seriesName: "Avenger",
    variantName: "Avenger Titan",
  });

  await signIn(admin.user);
  await page.goto(
    `/app/fleet/settings/manufacturer/${manufacturer.id}/series/${series.id}`,
  );
  const dialog = await openDeleteDialog(
    page,
    variant.name,
    "Variante löschen?",
  );

  await prisma.variant.delete({ where: { id: variant.id } });
  await dialog.getByRole("button", { name: "Löschen" }).click();

  await expect(
    page.getByText("Die Variante ist bereits gelöscht."),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: variant.name }),
  ).toHaveCount(0);
  expect(
    await prisma.auditEvent.count({ where: { type: "VARIANT_DELETED" } }),
  ).toBe(0);
});

test("the Herkunft filter keeps the typed text when a save renders the page again", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "schiffs-besitzer",
    permissionStrings: ["ship;manage"],
  });
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
  });
  await prisma.variant.update({
    where: { id: variant.id },
    data: { storePriceUsdCents: 97_500 },
  });
  await prisma.ship.create({
    data: {
      ownerId: owner.entity.id,
      variantId: variant.id,
      acquisitionSource: ShipAcquisitionSource.STORE,
    },
  });

  await signIn(owner.user);
  await page.goto("/app/fleet/my-ships");
  const shipRow = page.getByRole("row").filter({ hasText: "Polaris" });
  const acquisitionSourceSelect = page.locator(
    'select[name="acquisitionSource"]',
  );
  await clickUntilVisible(
    inlineEditorTrigger(shipRow).filter({ hasText: "Store" }),
    acquisitionSourceSelect,
  );
  await acquisitionSourceSelect.selectOption({ label: "In-game" });
  const releaseSave = await holdServerActions(page, "/app/fleet/my-ships");
  await saveInlineEditor(page);

  /** The open inline editor has a select with the same name */
  const filterInput = page
    .getByRole("combobox", { name: "Herkunft" })
    .and(page.locator("input"));
  const option = page.getByRole("option", { name: "In-game", exact: true });
  await fillUntilVisible(filterInput, "In-game", option);

  releaseSave();
  /** The server renders the tiles, thus the save rendered the page again */
  await expect(statisticTile(page, "Wert (Herkunft: In-game)")).toContainText(
    "$975",
  );
  await expect(filterInput).toHaveValue("In-game");
  await expect(option).toBeVisible();
});
