import { WikiPageVisibilityChoice } from "@sam-monorepo/domain";
import { readFile } from "node:fs/promises";
import { LockType, startParallelChange } from "../fixtures/database";
import {
  createCitizen,
  createWikiPage,
  wikiDocument,
  WikiPageVisibility,
  wikiParagraph,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  inlineEditorTrigger,
  modal,
  saveInlineEditor,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

test("a page is renamed, which moves it to a new URL, and moved to a new parent", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const target = await createWikiPage(prisma, {
    title: "Zielbereich",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const wikiPage = await createWikiPage(prisma, {
    title: "Alter Titel",
    visibility: WikiPageVisibilityChoice.Public,
    content: wikiDocument(wikiParagraph("Bleibt beim Umzug erhalten.")),
  });

  await signIn(manager.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);

  const titleInput = page.locator('input[name="title"]');
  await clickUntilVisible(
    inlineEditorTrigger(page.getByRole("heading", { level: 1 })),
    titleInput,
  );
  await titleInput.fill("Neuer Titel");
  await saveInlineEditor(page);

  await expect
    .poll(() =>
      prisma.wikiPage.findUniqueOrThrow({
        where: { id: wikiPage.id },
        select: { title: true, slug: true },
      }),
    )
    .toEqual({ title: "Neuer Titel", slug: "neuer-titel" });

  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await expect(page).toHaveURL(`/app/wiki/${wikiPage.id}/neuer-titel`);
  await expect(
    page.getByText("Bleibt beim Umzug erhalten.").filter({ visible: true }),
  ).toBeVisible();

  const moveDialog = modal(page, "Seite verschieben");
  await clickUntilVisible(
    page.getByRole("button", { name: "Seite verschieben", exact: true }),
    moveDialog,
  );
  await moveDialog.locator('select[name="newParentId"]').selectOption({
    value: target.id,
  });
  await moveDialog.getByRole("button", { name: "Verschieben" }).click();

  /** A public page gives up PUBLIC below a parent, see WikiPage.visibility */
  await expect
    .poll(() =>
      prisma.wikiPage.findUniqueOrThrow({
        where: { id: wikiPage.id },
        select: { parentId: true, visibility: true },
      }),
    )
    .toEqual({ parentId: target.id, visibility: WikiPageVisibility.INHERIT });

  await page.goto(`/app/wiki/${target.id}/${target.slug}`);
  await expect(page.getByRole("link", { name: "Neuer Titel" })).toBeVisible();
});

test("two moves at the same time cannot put a page below itself", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const first = await createWikiPage(prisma, {
    title: "Erste Seite",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const second = await createWikiPage(prisma, {
    title: "Zweite Seite",
    visibility: WikiPageVisibilityChoice.Public,
  });

  await signIn(manager.user);
  await page.goto(`/app/wiki/${first.id}/${first.slug}`);

  const moveDialog = modal(page, "Seite verschieben");
  await clickUntilVisible(
    page.getByRole("button", { name: "Seite verschieben", exact: true }),
    moveDialog,
  );
  await moveDialog.locator('select[name="newParentId"]').selectOption({
    value: second.id,
  });

  /**
   * A different manager moves the second page below the first page at the
   * same time. The update takes the lock of the page tree (see the trigger
   * WikiPage_check_parent), and the transaction keeps it until the test
   * commits. The order is then certain: the move of the dialog passes the
   * checks of the app, waits for the lock and sees the parallel move only
   * after it.
   */
  const parallelMove = await startParallelChange(prisma, (transaction) =>
    transaction.wikiPage.update({
      where: { id: second.id },
      data: { parentId: first.id, visibility: WikiPageVisibility.INHERIT },
    }),
  );
  try {
    await moveDialog.getByRole("button", { name: "Verschieben" }).click();
    await parallelMove.waitForBlockedStatement(LockType.Advisory);
  } finally {
    await parallelMove.commit();
  }

  /** A toast, because a refreshed page can have no dialog anymore */
  await expect(
    page.getByText(
      "Die Seitenstruktur war veraltet. Sie ist jetzt aktuell, bitte versuche es erneut.",
    ),
  ).toBeVisible();
  await expect(
    moveDialog.locator("option").filter({ hasText: "Zweite Seite" }),
  ).toHaveCount(0);
  /** The open dialog hides the tree from the accessibility tree. */
  await moveDialog.getByRole("button", { name: "Schließen" }).click();
  await expect(moveDialog).toHaveCount(0);
  const firstPageTreeItem = page.getByRole("listitem").filter({
    has: page.getByRole("link", { name: "Erste Seite", exact: true }),
  });
  await expect(
    firstPageTreeItem.getByRole("link", { name: "Zweite Seite", exact: true }),
  ).toBeVisible();

  expect(
    await prisma.wikiPage.findMany({
      where: { id: { in: [first.id, second.id] } },
      select: { id: true, parentId: true },
      orderBy: { title: "asc" },
    }),
  ).toEqual([
    { id: first.id, parentId: null },
    { id: second.id, parentId: first.id },
  ]);
});

test("a move and a parallel move of a sibling both apply, without a deadlock", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const target = await createWikiPage(prisma, {
    title: "Zielbereich",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const first = await createWikiPage(prisma, {
    title: "Erste Seite",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const second = await createWikiPage(prisma, {
    title: "Zweite Seite",
    visibility: WikiPageVisibilityChoice.Public,
  });

  await signIn(manager.user);
  await page.goto(`/app/wiki/${first.id}/${first.slug}`);

  const moveDialog = modal(page, "Seite verschieben");
  await clickUntilVisible(
    page.getByRole("button", { name: "Seite verschieben", exact: true }),
    moveDialog,
  );
  await moveDialog.locator('select[name="newParentId"]').selectOption({
    value: target.id,
  });

  /**
   * A different move holds the tree lock. When the test commits it, it first
   * changes the row of the page in the dialog, as a new sort order of the
   * siblings does. The move of the dialog takes the tree lock first, thus it
   * has no row yet that the parallel move waits for. When the lock comes only
   * from the trigger, the dialog holds the row of its page already, and the
   * two moves deadlock.
   */
  const parallelMove = await startParallelChange(
    prisma,
    (transaction) =>
      transaction.wikiPage.update({
        where: { id: second.id },
        data: { parentId: target.id, visibility: WikiPageVisibility.INHERIT },
      }),
    (transaction) =>
      transaction.wikiPage.update({
        where: { id: first.id },
        data: { sortOrder: 1 },
      }),
  );
  try {
    await moveDialog.getByRole("button", { name: "Verschieben" }).click();
    await parallelMove.waitForBlockedStatement(LockType.Advisory);
  } finally {
    await parallelMove.commit();
  }

  await expect
    .poll(() =>
      prisma.wikiPage.findMany({
        where: { id: { in: [first.id, second.id] } },
        select: { id: true, parentId: true },
        orderBy: { title: "asc" },
      }),
    )
    .toEqual([
      { id: first.id, parentId: target.id },
      { id: second.id, parentId: target.id },
    ]);
});

test("a favorited page shows up in the sidebar's favorites", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "wiki-leser" });
  const wikiPage = await createWikiPage(prisma, {
    title: "Merkzettel",
    visibility: WikiPageVisibilityChoice.Public,
  });

  await signIn(citizen.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await expect(page.getByText("Du hast bisher keine Favoriten.")).toBeVisible();

  await clickUntilVisible(
    page.getByRole("button", { name: "Als Favorit speichern", exact: true }),
    page.getByRole("button", { name: "Favorit entfernen", exact: true }),
  );

  await expect
    .poll(() =>
      prisma.favorite.count({
        where: { wikiPageId: wikiPage.id, citizenId: citizen.entity.id },
      }),
    )
    .toBe(1);

  /** Once in the tree, once in the favorites panel */
  await expect(page.getByText("Du hast bisher keine Favoriten.")).toHaveCount(
    0,
  );
  await expect(page.getByRole("link", { name: "Merkzettel" })).toHaveCount(2);

  /** The star of the row in the favorites panel */
  await page
    .getByRole("button", { name: "Merkzettel aus den Favoriten entfernen" })
    .click();
  await expect(page.getByText("Du hast bisher keine Favoriten.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Als Favorit speichern", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => prisma.favorite.count({ where: { wikiPageId: wikiPage.id } }))
    .toBe(0);
});

test("a page that a different tab saved as a favorite stays a favorite", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "wiki-leser" });
  const wikiPage = await createWikiPage(prisma, {
    title: "Merkzettel",
    visibility: WikiPageVisibilityChoice.Public,
  });

  await signIn(citizen.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await expect(page.getByText("Du hast bisher keine Favoriten.")).toBeVisible();
  /** Before hydration, the button does nothing */
  await waitForAppShellHydration(page);

  await prisma.favorite.create({
    data: { citizenId: citizen.entity.id, wikiPageId: wikiPage.id },
  });

  /**
   * The button sets the state that it shows, not the opposite of the stored
   * state.
   */
  await page
    .getByRole("button", { name: "Als Favorit speichern", exact: true })
    .click();
  /** The refresh after the save shows the page in the favorites panel */
  await expect(page.getByText("Du hast bisher keine Favoriten.")).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("button", { name: "Favorit entfernen", exact: true }),
  ).toBeVisible();

  expect(
    await prisma.favorite.count({ where: { wikiPageId: wikiPage.id } }),
  ).toBe(1);
  expect(
    await prisma.auditEvent.count({ where: { type: "FAVORITE_UPDATED" } }),
  ).toBe(0);
});

test("the content of a page is exported and imported into a different page", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const source = await createWikiPage(prisma, {
    title: "Vorlage",
    visibility: WikiPageVisibilityChoice.Public,
    content: wikiDocument(wikiParagraph("Aus der Vorlage.")),
  });
  const target = await createWikiPage(prisma, {
    title: "Zielseite",
    visibility: WikiPageVisibilityChoice.Public,
    content: wikiDocument(wikiParagraph("Alter Inhalt.")),
  });

  const dialog = modal(page, "Exportieren / Importieren");
  const openDialog = () =>
    clickUntilVisible(
      page.getByRole("button", {
        name: "Exportieren / Importieren",
        exact: true,
      }),
      dialog,
    );

  await signIn(manager.user);
  await page.goto(`/app/wiki/${source.id}/${source.slug}`);
  await openDialog();
  const downloadEvent = page.waitForEvent("download");
  await dialog.getByRole("link", { name: "Exportieren" }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("vorlage.json");
  const exportedContent = await readFile(await download.path());
  expect(exportedContent.toString()).toContain("Aus der Vorlage.");

  await page.goto(`/app/wiki/${target.id}/${target.slug}`);
  await openDialog();
  await dialog.getByLabel("Datei").setInputFiles({
    name: download.suggestedFilename(),
    mimeType: "application/json",
    buffer: exportedContent,
  });
  await dialog.getByRole("button", { name: "Importieren" }).click();
  await expect(page.getByText("Inhalt importiert.")).toBeVisible();

  await expect
    .poll(async () =>
      JSON.stringify(
        (
          await prisma.wikiPage.findUniqueOrThrow({
            where: { id: target.id },
            select: { content: true },
          })
        ).content,
      ),
    )
    .toContain("Aus der Vorlage.");
  await expect(
    page.getByText("Aus der Vorlage.").filter({ visible: true }),
  ).toBeVisible();
  await expect(page.getByText("Alter Inhalt.")).toHaveCount(0);
  await expect
    .poll(() =>
      prisma.wikiPageSnapshot.count({
        where: {
          pageId: target.id,
          name: "Automatische Sicherung vor Import",
        },
      }),
    )
    .toBe(1);
});
