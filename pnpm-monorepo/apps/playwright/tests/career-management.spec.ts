import type { Locator, Page } from "@playwright/test";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  FlowNodeType,
  type PrismaClient,
} from "@sam-monorepo/database/client";
import { expectAuditEvents } from "../fixtures/audit";
import {
  AccessLevel,
  assignRole,
  createCitizen,
  createFlow,
  createRole,
  roleGrant,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  closeRolePicker,
  fillUntilValue,
  fillUntilVisible,
  FORBIDDEN_TEXT,
  modal,
  NOT_FOUND_TEXT,
  openRolePicker,
  pickRole,
  pickRoles,
  rolePickerOption,
  SAVED_TEXT,
  searchRolePicker,
  sectionByHeading,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { dragNarration, sortByKeyboard } from "../fixtures/sortable-list";
import { expect, test } from "../fixtures/test";

/** The access editor offers only the roles that the manager can see. */
const MANAGER_PERMISSIONS = ["career;manage", "otherRole;read;roleId=*"];

const createManager = (prisma: PrismaClient, handle = "manager") =>
  createCitizen(prisma, { handle, permissionStrings: MANAGER_PERMISSIONS });

const renameForm = (page: Page) =>
  page.locator("form").filter({ has: page.getByLabel("Slug") });

const accessForm = (page: Page) =>
  page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Rolle auswählen" }) });

const UNSAVED_TEXT = "Ungespeicherte Änderungen";

/** Nodes have no accessible name, thus a test finds a node by its text. */
const flowNodes = (page: Page) => page.locator('[aria-roledescription="node"]');
const flowEdges = (page: Page) => page.locator('[aria-roledescription="edge"]');

const enterEditMode = (page: Page) =>
  clickUntilVisible(
    page.getByRole("button", { name: "Bearbeiten de-/aktivieren" }),
    page.getByRole("button", { name: "Element hinzufügen" }),
  );

/**
 * Only the selected node shows its toolbar. The toolbar of the node that was
 * selected before can still show until React Flow marks the new node, thus the
 * test waits for that mark.
 */
const selectNode = async (page: Page, node: Locator) => {
  await node.focus();
  await page.keyboard.press("Enter");
  await expect(node).toHaveClass(/\bselected\b/);
};

/**
 * Only a successful save removes the notice. The toast of the previous save
 * can still show, thus the notice is the signal. Call it after the dialogs
 * closed: they have a "Speichern" button too.
 */
const saveFlow = async (page: Page) => {
  await expect(page.getByText(UNSAVED_TEXT)).toBeVisible();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(UNSAVED_TEXT)).toHaveCount(0);
};

test("a manager creates a flow, renames it, deletes it and restores it", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createManager(prisma);
  await signIn(manager.user);

  await page.goto("/app/career/settings");

  await clickUntilVisible(
    page.getByRole("button", { name: "Anlegen" }),
    modal(page, "Neuer Karrierebaum"),
  );

  const createDialog = modal(page, "Neuer Karrierebaum");
  await createDialog.getByLabel("Name").fill("Flotten-Übersicht");
  await expect(createDialog.getByLabel("Slug")).toHaveValue(
    "flotten-uebersicht",
  );
  await createDialog.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Flotten-Übersicht" }).first(),
  ).toBeVisible();

  await page.goto("/app/career/flotten-uebersicht");
  await expect(
    page.getByRole("link", { name: "Flotten-Übersicht" }).first(),
  ).toBeVisible();

  const flow = await prisma.flow.findFirstOrThrow({
    where: { slug: "flotten-uebersicht" },
  });
  await page.goto(`/app/career/settings/${flow.id}`);

  await fillUntilValue(renameForm(page).getByLabel("Name"), "Flotte");
  await fillUntilVisible(
    renameForm(page).getByLabel("Slug"),
    "flotte",
    page.getByText("/app/career/flotten-uebersicht funktionieren nicht"),
  );
  await renameForm(page).getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await page.goto("/app/career/flotte");
  await expect(
    page.getByRole("link", { name: "Flotte", exact: true }).first(),
  ).toBeVisible();

  await page.goto("/app/career/flotten-uebersicht");
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  await page.goto(`/app/career/settings/${flow.id}`);
  const deleteDialog = page.getByRole("alertdialog", {
    name: "Karrierebaum löschen?",
  });
  /** Scoped to the tile, so it never collides with the dialog's own button */
  const dangerZone = sectionByHeading(page, "Danger Zone");
  await clickUntilVisible(
    dangerZone.getByRole("button", { name: "Löschen" }),
    deleteDialog,
  );
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();

  await expect(page).toHaveURL(/\/app\/career\/settings$/);
  await expect(page.getByRole("link", { name: "Flotte" })).toHaveCount(0);

  await page.goto("/app/career/flotte");
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  await page.goto("/app/career/settings?status=deleted");
  const restoreDialog = page.getByRole("alertdialog", {
    name: "Karrierebaum wiederherstellen?",
  });
  const restoreTrigger = page
    .getByRole("table")
    .getByRole("button", { name: "Wiederherstellen" });
  await clickUntilVisible(restoreTrigger, restoreDialog);
  const restoreSlug = restoreDialog.getByLabel("Slug");
  await expect(restoreSlug).toHaveValue("flotte");

  /** An invalid field in the confirmation dialog stops the submission */
  await restoreSlug.fill("");
  await restoreDialog.getByRole("button", { name: "Wiederherstellen" }).click();
  await expect(restoreDialog).toBeVisible();
  expect(
    await restoreSlug.evaluate(
      (input: HTMLInputElement) => input.validity.valueMissing,
    ),
  ).toBe(true);

  await restoreDialog.getByRole("button", { name: "Abbrechen" }).click();
  await restoreTrigger.click();
  await expect(restoreSlug).toHaveValue("flotte");

  await restoreSlug.fill("flotte-neu");
  await restoreSlug.press("Enter");
  await expect(page.getByText("wiederhergestellt")).toBeVisible();
  await expect
    .poll(() => prisma.flow.findUniqueOrThrow({ where: { id: flow.id } }))
    .toMatchObject({ deletedAt: null, slug: "flotte-neu" });

  await page.goto("/app/career/flotte-neu");
  await expect(
    page.getByRole("link", { name: "Flotte", exact: true }).first(),
  ).toBeVisible();

  await expectAuditEvents(prisma, [
    "CAREER_FLOW_CREATED",
    "CAREER_FLOW_RENAMED",
    "CAREER_FLOW_DELETED",
    "CAREER_FLOW_RESTORED",
  ]);
});

test("a manager creates a flow through the Cmd+K menu with the focus in the create modal, and the Neu menu offers no flow to a citizen without career;manage", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const manager = await createManager(prisma);
  await signIn(manager.user);

  /** Somewhere outside the career app, since the menus sit in the shell */
  await page.goto("/app/apps");
  await waitForAppShellHydration(page);

  const cmdK = page.getByRole("dialog", { name: "Navigation" });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(cmdK).toBeVisible();

  await page.keyboard.type("Neu erstellen");
  await page.keyboard.press("Enter");
  await expect(
    cmdK.getByRole("option", { name: "Karrierebaum" }),
  ).toBeVisible();
  await page.keyboard.type("Karriere");
  await page.keyboard.press("Enter");

  const dialog = modal(page, "Neuer Karrierebaum");
  await expect(dialog).toBeVisible();
  await expect(cmdK).toBeHidden();
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await page.keyboard.type("Aus der Suche");
  await expect(dialog.getByLabel("Slug")).toHaveValue("aus-der-suche");
  await dialog.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() => prisma.flow.count({ where: { slug: "aus-der-suche" } }))
    .toBe(1);

  const outsider = await createCitizen(prisma, { handle: "aussenstehender" });
  await switchUser(outsider.user);
  await page.goto("/app/apps");

  const createMenu = page.getByRole("dialog", { name: "Neu erstellen" });
  await clickUntilVisible(
    page.getByRole("button", { name: "Neu", exact: true }),
    createMenu,
  );
  await expect(
    createMenu.getByRole("button", { name: "Karrierebaum" }),
  ).toHaveCount(0);
});

test("a taken, reserved or malformed slug is rejected with a readable error", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createManager(prisma);
  await createFlow(prisma, { name: "Academy", slug: "academy" });
  await signIn(manager.user);

  await page.goto("/app/career/settings");
  await clickUntilVisible(
    page.getByRole("button", { name: "Anlegen" }),
    modal(page, "Neuer Karrierebaum"),
  );
  const dialog = modal(page, "Neuer Karrierebaum");

  await dialog.getByLabel("Name").fill("Zweite Academy");
  await dialog.getByLabel("Slug").fill("academy");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog.getByText("wird bereits")).toBeVisible();

  await dialog.getByLabel("Slug").fill("settings");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog.getByText("reserviert")).toBeVisible();

  await dialog.getByLabel("Slug").fill("Nicht Erlaubt!");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(dialog.getByText("nur Kleinbuchstaben")).toBeVisible();

  expect(await prisma.flow.count()).toBe(1);
});

test("duplicating copies the diagram but grants nobody access", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const readerRole = await createRole(prisma, { name: "academy-leser" });
  const manager = await createManager(prisma);
  const reader = await createCitizen(prisma, { handle: "leser" });
  await assignRole(prisma, reader.entity, readerRole);

  await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    grants: [roleGrant(readerRole.id, AccessLevel.View)],
    markdownNodes: ["Erster Knoten", "Zweiter Knoten"],
  });

  await signIn(manager.user);
  await page.goto("/app/career/settings");

  await clickUntilVisible(
    page.getByRole("button", { name: "Duplizieren" }),
    modal(page, "Karrierebaum duplizieren"),
  );
  const dialog = modal(page, "Karrierebaum duplizieren");
  await expect(dialog.getByLabel("Name")).toHaveValue("Academy (Kopie)");
  await expect(dialog.getByLabel("Slug")).toHaveValue("academy-kopie");
  await dialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  const flows = await prisma.flow.findMany({
    where: { deletedAt: null },
    orderBy: { position: "asc" },
    select: { slug: true },
  });
  expect(flows.map((entry) => entry.slug)).toEqual([
    "academy",
    "academy-kopie",
  ]);

  const copy = await prisma.flow.findFirstOrThrow({
    where: { slug: "academy-kopie" },
    include: { nodes: { include: { sources: true } }, accessGrants: true },
  });
  expect(copy.nodes).toHaveLength(2);
  expect(copy.nodes.flatMap((node) => node.sources)).toHaveLength(1);
  expect(copy.accessGrants).toHaveLength(0);

  await page.goto("/app/career/academy-kopie");
  await expect(page.getByText("Erster Knoten")).toBeVisible();
  await expect(page.getByText("Zweiter Knoten")).toBeVisible();

  const source = await prisma.flow.findFirstOrThrow({
    where: { slug: "academy" },
    include: { nodes: true, accessGrants: true },
  });
  expect(source.nodes).toHaveLength(2);
  expect(source.accessGrants).toHaveLength(1);

  await switchUser(reader.user);

  await page.goto("/app/career/academy");
  await expect(
    page.getByRole("link", { name: "Academy", exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Academy (Kopie)" })).toHaveCount(
    0,
  );

  await page.goto("/app/career/academy-kopie");
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();

  await expectAuditEvents(prisma, ["CAREER_FLOW_DUPLICATED"]);
});

const flowHandle = (page: Page, name: string) =>
  page.getByRole("button", { name: `"${name}" verschieben` });

const flowRows = (page: Page) =>
  page
    .getByRole("main")
    .getByRole("row")
    .filter({ has: page.getByRole("button", { name: /verschieben$/ }) });

const expectFlowOrder = (page: Page, names: readonly string[]) =>
  expect(flowRows(page)).toHaveText(
    names.map((name) => new RegExp(`^${name}`)),
  );

const flowSlugsByPosition = async (prisma: PrismaClient) => {
  const flows = await prisma.flow.findMany({
    orderBy: { position: "asc" },
    select: { slug: true },
  });
  return flows.map((flow) => flow.slug);
};

test("a manager reorders the flows by keyboard, and the career navigation follows the new order", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createManager(prisma);
  await createFlow(prisma, { name: "Erster", slug: "erster", position: 0 });
  await createFlow(prisma, { name: "Zweiter", slug: "zweiter", position: 1 });

  await signIn(manager.user);
  await page.goto("/app/career/settings");
  await waitForAppShellHydration(page);

  await expect(flowHandle(page, "Erster")).toHaveAccessibleDescription(
    /Leertaste/,
  );
  await sortByKeyboard(flowHandle(page, "Erster"));
  await expect
    .poll(() => dragNarration(page))
    .toContain('"Erster" auf Position 2 von 2 abgelegt.');

  await expectFlowOrder(page, ["Zweiter", "Erster"]);

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() => flowSlugsByPosition(prisma))
    .toEqual(["zweiter", "erster"]);

  /**
   * The order now comes from the server render that the save refreshed, not
   * from the drop.
   */
  await expectFlowOrder(page, ["Zweiter", "Erster"]);

  await page.reload();
  await expectFlowOrder(page, ["Zweiter", "Erster"]);

  await page.goto("/app/career/erster");
  await expect(
    page.getByRole("navigation").getByRole("link").first(),
  ).toHaveText("Zweiter");

  await expectAuditEvents(prisma, ["CAREER_FLOWS_REORDERED"]);
});

test("a reorder of a stale list fails and shows the current list", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createManager(prisma);
  await createFlow(prisma, { name: "Erster", slug: "erster", position: 0 });
  await createFlow(prisma, { name: "Zweiter", slug: "zweiter", position: 1 });

  await signIn(manager.user);
  await page.goto("/app/career/settings");
  await waitForAppShellHydration(page);
  await expectFlowOrder(page, ["Erster", "Zweiter"]);

  /** A flow that the page does not show makes the order of the page stale */
  await createFlow(prisma, { name: "Dritter", slug: "dritter", position: 2 });

  await sortByKeyboard(flowHandle(page, "Erster"));

  await expect(
    page.getByText(
      "Die Reihenfolge war veraltet. Die Liste ist jetzt aktuell, bitte versuche es erneut.",
    ),
  ).toBeVisible();
  await expectFlowOrder(page, ["Erster", "Zweiter", "Dritter"]);
  expect(await flowSlugsByPosition(prisma)).toEqual([
    "erster",
    "zweiter",
    "dritter",
  ]);
  expect(
    await prisma.auditEvent.count({
      where: { type: "CAREER_FLOWS_REORDERED" },
    }),
  ).toBe(0);
});

test("a role with edit access saves the flow, and the save keeps its edges", async ({
  page,
  prisma,
  signIn,
}) => {
  const accessRole = await createRole(prisma, { name: "academy-zugriff" });
  const member = await createCitizen(prisma, { handle: "mitglied" });
  await assignRole(prisma, member.entity, accessRole);

  /** Two nodes, thus the save also writes the edge between them */
  const flow = await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    grants: [roleGrant(accessRole.id, AccessLevel.Edit)],
    markdownNodes: ["Erster Knoten", "Zweiter Knoten"],
  });
  const savedEdges = () =>
    prisma.flowEdge.findMany({
      where: { source: { flowId: flow.id } },
      select: { id: true, sourceId: true, targetId: true },
    });
  const edgesBeforeSave = await savedEdges();
  expect(edgesBeforeSave).toHaveLength(1);

  await signIn(member.user);
  await page.goto("/app/career/academy");
  await clickUntilVisible(
    page.getByRole("button", { name: "Bearbeiten de-/aktivieren" }),
    page.getByRole("button", { name: "Speichern" }),
  );
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() => prisma.flow.findUniqueOrThrow({ where: { id: flow.id } }))
    .toMatchObject({ updatedById: member.entity.id });
  expect(await savedEdges()).toEqual(edgesBeforeSave);
});

test("the editor edits, deletes and adds a node, and each save keeps the change", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createManager(prisma);
  /**
   * Two nodes with an edge between them, thus the delete must also remove
   * the edge
   */
  const flow = await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    markdownNodes: ["Erster Knoten", "Zweiter Knoten"],
  });
  const savedMarkdown = async () => {
    const nodes = await prisma.flowNode.findMany({
      where: { flowId: flow.id },
      select: { markdown: true },
    });
    return nodes.map((node) => node.markdown).toSorted();
  };
  const savedEdgeCount = () =>
    prisma.flowEdge.count({ where: { source: { flowId: flow.id } } });

  await signIn(manager.user);
  await page.goto("/app/career/academy");
  await enterEditMode(page);
  await expect(flowEdges(page)).toHaveCount(1);

  await selectNode(page, flowNodes(page).filter({ hasText: "Erster Knoten" }));
  const editDialog = modal(page, "Element bearbeiten");
  await page.getByRole("button", { name: "Bearbeiten", exact: true }).click();
  await editDialog
    .getByRole("textbox", { name: "Markdown" })
    .fill("Bearbeiteter Knoten");
  await editDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(editDialog).toBeHidden();

  await expect(
    flowNodes(page).filter({ hasText: "Bearbeiteter Knoten" }),
  ).toBeVisible();
  await saveFlow(page);
  await expect
    .poll(savedMarkdown)
    .toEqual(["Bearbeiteter Knoten", "Zweiter Knoten"]);
  expect(await savedEdgeCount()).toBe(1);

  await selectNode(page, flowNodes(page).filter({ hasText: "Zweiter Knoten" }));
  await page.getByRole("button", { name: "Löschen", exact: true }).click();

  await expect(flowNodes(page)).toHaveCount(1);
  await expect(flowEdges(page)).toHaveCount(0);
  /** The server refuses an edge to a node that the save does not include */
  await saveFlow(page);
  await expect.poll(savedMarkdown).toEqual(["Bearbeiteter Knoten"]);
  expect(await savedEdgeCount()).toBe(0);

  const addDialog = modal(page, "Element hinzufügen");
  await page.getByRole("button", { name: "Element hinzufügen" }).click();
  await toggleLabel(
    addDialog.getByRole("radiogroup", { name: "Typ" }),
    "Markdown",
  ).click();
  await addDialog
    .getByRole("textbox", { name: "Markdown" })
    .fill("Neuer Knoten");
  await addDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(addDialog).toBeHidden();

  await expect(
    flowNodes(page).filter({ hasText: "Neuer Knoten" }),
  ).toBeVisible();
  await saveFlow(page);
  await expect
    .poll(savedMarkdown)
    .toEqual(["Bearbeiteter Knoten", "Neuer Knoten"]);

  await page.reload();
  await expect(flowNodes(page)).toHaveCount(2);
  await expect(page.getByText("Bearbeiteter Knoten")).toBeVisible();
  await expect(page.getByText("Neuer Knoten")).toBeVisible();
});

test("Backspace deletes the selected node only in edit mode and never from the node dialog", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createManager(prisma);
  await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    markdownNodes: ["Erster Knoten"],
  });
  const node = flowNodes(page).filter({ hasText: "Erster Knoten" });

  await signIn(manager.user);
  await page.goto("/app/career/academy");
  await waitForAppShellHydration(page);

  await node.click();
  await expect(node).toHaveClass(/\bselected\b/);
  await expect(page.locator(".react-flow__resize-control")).toHaveCount(0);
  await page.keyboard.press("Backspace");

  /** The page handled the key before the switch to edit mode */
  await enterEditMode(page);
  await expect(flowNodes(page)).toHaveCount(1);
  await expect(page.getByText(UNSAVED_TEXT)).toHaveCount(0);

  await selectNode(page, node);
  const editDialog = modal(page, "Element bearbeiten");
  await page.getByRole("button", { name: "Bearbeiten", exact: true }).click();
  await editDialog.getByRole("button", { name: "Speichern" }).focus();
  await page.keyboard.press("Backspace");
  await expect(editDialog).toBeVisible();
  await expect(flowNodes(page)).toHaveCount(1);
  await editDialog.getByRole("button", { name: "Schließen" }).click();
  await expect(editDialog).toBeHidden();

  await selectNode(page, node);
  await page.keyboard.press("Backspace");
  await expect(flowNodes(page)).toHaveCount(0);
  await expect(page.getByText(UNSAVED_TEXT)).toBeVisible();
});

/**
 * "Rolle" is also a part of "Citizen einer Rolle", thus a pattern matches the
 * full label.
 */
const ROLE_NODE_TYPES = [
  { label: /^Rolle$/, type: FlowNodeType.ROLE },
  { label: "Citizen einer Rolle", type: FlowNodeType.ROLE_CITIZENS },
] as const;

for (const { label, type } of ROLE_NODE_TYPES) {
  test(`the editor adds, edits and deletes a ${type} node`, async ({
    page,
    prisma,
    signIn,
  }) => {
    /**
     * The manager's role is the first role by name, thus the form selects it
     */
    const manager = await createManager(prisma);
    const otherRole = await createRole(prisma, { name: "zz-nachwuchs" });
    const flow = await createFlow(prisma, { name: "Academy", slug: "academy" });
    const savedNodes = () =>
      prisma.flowNode.findMany({
        where: { flowId: flow.id },
        select: { type: true, roleId: true, showUnlocked: true },
      });

    await signIn(manager.user);
    await page.goto("/app/career/academy");
    await enterEditMode(page);

    const addDialog = modal(page, "Element hinzufügen");
    await page.getByRole("button", { name: "Element hinzufügen" }).click();
    await toggleLabel(
      addDialog.getByRole("radiogroup", { name: "Typ" }),
      label,
    ).click();
    await expect(
      addDialog.getByRole("button", { name: manager.role.name }),
    ).toBeVisible();
    await addDialog.getByRole("button", { name: "Speichern" }).click();
    await expect(addDialog).toBeHidden();

    await expect(flowNodes(page)).toHaveCount(1);
    await saveFlow(page);
    await expect
      .poll(savedNodes)
      .toEqual([{ type, roleId: manager.role.id, showUnlocked: false }]);

    await selectNode(page, flowNodes(page));
    const editDialog = modal(page, "Element bearbeiten");
    await page.getByRole("button", { name: "Bearbeiten", exact: true }).click();
    await pickRole(
      editDialog.getByRole("button", { name: manager.role.name }),
      otherRole.name,
    );
    await toggleLabel(
      editDialog.getByRole("radiogroup", {
        name: "Dauerhaft farbig anzeigen",
      }),
      "ja",
    ).click();
    await editDialog.getByRole("button", { name: "Speichern" }).click();
    await expect(editDialog).toBeHidden();

    await saveFlow(page);
    await expect
      .poll(savedNodes)
      .toEqual([{ type, roleId: otherRole.id, showUnlocked: true }]);

    await selectNode(page, flowNodes(page));
    await page.getByRole("button", { name: "Löschen", exact: true }).click();

    await expect(flowNodes(page)).toHaveCount(0);
    await saveFlow(page);
    await expect.poll(savedNodes).toEqual([]);
  });
}

test("granting access in the management UI lets a role read the flow", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const accessRole = await createRole(prisma, { name: "academy-zugriff" });
  const manager = await createManager(prisma);
  const member = await createCitizen(prisma, { handle: "mitglied" });
  await assignRole(prisma, member.entity, accessRole);

  const flow = await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    markdownNodes: ["Erster Knoten"],
  });

  await signIn(manager.user);
  await page.goto(`/app/career/settings/${flow.id}`);

  await pickRoles(page.getByRole("button", { name: "Rolle auswählen" }), [
    "academy-zugriff",
  ]);

  await expect(page.getByRole("combobox", { name: "Zugriff" })).toHaveValue(
    "read",
  );
  await accessForm(page).getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await switchUser(member.user);
  await page.goto("/app/career/academy");
  await expect(page.getByText("Erster Knoten")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Bearbeiten de-/aktivieren" }),
  ).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Einstellungen" })).toHaveCount(
    0,
  );

  await expectAuditEvents(prisma, ["CAREER_FLOW_ROLE_ACCESS_UPDATED"]);
});

test("the access editor offers only the roles that the manager can see, and a save keeps the access of a hidden role", async ({
  page,
  prisma,
  signIn,
}) => {
  const alpha = await createRole(prisma, { name: "alpha-stufe" });
  const beta = await createRole(prisma, { name: "beta-stufe" });
  const hidden = await createRole(prisma, { name: "versteckte-stufe" });
  const manager = await createCitizen(prisma, {
    handle: "manager",
    permissionStrings: [
      "career;manage",
      `otherRole;read;roleId=${alpha.id}`,
      `otherRole;read;roleId=${beta.id}`,
    ],
  });
  const flow = await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    grants: [roleGrant(hidden.id, AccessLevel.Edit)],
  });

  await signIn(manager.user);
  await page.goto(`/app/career/settings/${flow.id}`);
  await waitForAppShellHydration(page);

  const rows = page.getByRole("listitem").filter({
    has: page.getByRole("combobox", { name: "Zugriff" }),
  });
  const tierOf = (roleName: string) =>
    rows
      .filter({ hasText: roleName })
      .getByRole("combobox", { name: "Zugriff" });
  await expect(rows).toHaveCount(1);
  await expect(rows.filter({ hasText: "Nicht sichtbare Rolle" })).toHaveCount(
    1,
  );

  const popover = await openRolePicker(
    page.getByRole("button", { name: "Rolle auswählen" }),
  );
  await searchRolePicker(popover, "stufe");
  await expect(popover.getByRole("option")).toHaveText([
    "alpha-stufe",
    "beta-stufe",
  ]);
  await expect(rows).toHaveCount(1);

  await rolePickerOption(popover, "alpha-stufe").click();
  const betaOption = rolePickerOption(popover, "beta-stufe");
  await betaOption.click();
  await expect(rows).toHaveCount(3);
  await expect(tierOf("alpha-stufe")).toHaveValue("read");
  await expect(tierOf("beta-stufe")).toHaveValue("read");

  await expect(betaOption).toHaveAttribute("aria-selected", "true");
  await betaOption.click();
  await expect(betaOption).toHaveAttribute("aria-selected", "false");
  await closeRolePicker(popover);
  await expect(rows).toHaveCount(2);

  await accessForm(page).getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  const savedAccess = async () => {
    const grants = await prisma.accessGrant.findMany({
      where: { flowId: flow.id },
      select: { granteeKind: true, granteeRoleId: true, level: true },
    });
    return grants.toSorted((first, second) =>
      (first.granteeRoleId ?? "").localeCompare(second.granteeRoleId ?? ""),
    );
  };
  await expect.poll(savedAccess).toEqual(
    [
      {
        granteeKind: AccessGrantGranteeKind.role,
        granteeRoleId: alpha.id,
        level: AccessGrantLevel.view,
      },
      {
        granteeKind: AccessGrantGranteeKind.role,
        granteeRoleId: hidden.id,
        level: AccessGrantLevel.edit,
      },
    ].toSorted((first, second) =>
      first.granteeRoleId.localeCompare(second.granteeRoleId),
    ),
  );
});

test("saving access keeps every role's tier on its own row", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createManager(prisma);
  /**
   * Names chosen so alphabetical order and "reads first, then edits" order
   * disagree: saving rewrites every row, so the server answers in the latter
   * order and the editor must not follow it.
   */
  const alpha = await createRole(prisma, { name: "alpha-bearbeitet" });
  const beta = await createRole(prisma, { name: "beta-liest" });
  const gamma = await createRole(prisma, { name: "gamma-bearbeitet" });

  const flow = await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    grants: [
      roleGrant(alpha.id, AccessLevel.Edit),
      roleGrant(beta.id, AccessLevel.View),
      roleGrant(gamma.id, AccessLevel.Edit),
    ],
  });

  await signIn(manager.user);
  await page.goto(`/app/career/settings/${flow.id}`);
  await waitForAppShellHydration(page);

  const rows = page.getByRole("listitem").filter({
    has: page.getByRole("combobox", { name: "Zugriff" }),
  });
  const tierOf = (roleName: string) =>
    rows
      .filter({ hasText: roleName })
      .getByRole("combobox", { name: "Zugriff" });

  await expect(rows).toHaveCount(3);
  await expect(tierOf("alpha-bearbeitet")).toHaveValue("update");
  await expect(tierOf("beta-liest")).toHaveValue("read");
  await expect(tierOf("gamma-bearbeitet")).toHaveValue("update");

  await tierOf("beta-liest").selectOption("update");
  await accessForm(page).getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect(rows).toHaveCount(3);
  await expect(tierOf("alpha-bearbeitet")).toHaveValue("update");
  await expect(tierOf("beta-liest")).toHaveValue("update");
  await expect(tierOf("gamma-bearbeitet")).toHaveValue("update");

  await page.reload();
  await expect(tierOf("alpha-bearbeitet")).toHaveValue("update");
  await expect(tierOf("beta-liest")).toHaveValue("update");
  await expect(tierOf("gamma-bearbeitet")).toHaveValue("update");
});

test("career;manage alone grants access to every flow, nothing grants none", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const manager = await createManager(prisma);
  const outsider = await createCitizen(prisma, { handle: "aussenstehender" });
  await createFlow(prisma, {
    name: "Academy",
    slug: "academy",
    markdownNodes: ["Erster Knoten"],
  });
  await createFlow(prisma, {
    name: "Team",
    slug: "team",
    position: 1,
    markdownNodes: ["Team-Knoten"],
  });

  await signIn(manager.user);

  await page.goto("/app/apps");
  await expect(page.getByRole("link", { name: "Karriere" })).toBeVisible();

  await page.goto("/app/career");
  await expect(page).toHaveURL(/\/app\/career\/academy$/);
  await expect(page.getByText("Erster Knoten")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Bearbeiten de-/aktivieren" }),
  ).toBeVisible();

  await page.goto("/app/career/team");
  await expect(page.getByText("Team-Knoten")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Bearbeiten de-/aktivieren" }),
  ).toBeVisible();

  await switchUser(outsider.user);

  await page.goto("/app/apps");
  /** Changelog needs no permission, so it proves the overview rendered */
  await expect(page.getByRole("link", { name: "Changelog" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Karriere" })).toHaveCount(0);

  await page.goto("/app/career/academy");
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
});
