import type { Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import { WikiPageVisibilityChoice } from "@sam-monorepo/domain";
import { createCitizen, createWikiPage } from "../fixtures/factories";
import { waitForAppShellHydration } from "../fixtures/interactions";
import { dragNarration, expectDropped } from "../fixtures/sortable-list";
import {
  dragInTreeByMouse,
  dropByKeyboard,
  moveInTreeByKeyboard,
  TreeDropZone,
  TreeMoveKey,
} from "../fixtures/sortable-tree";
import { expect, test } from "../fixtures/test";

const pageHandle = (page: Page, title: string) =>
  page.getByRole("button", { name: `"${title}" verschieben` });

/** The link fills the row of the page in the sidebar tree */
const treeRow = (page: Page, title: string) =>
  page.getByRole("link", { name: title, exact: true });

const childrenOf = async (prisma: PrismaClient, parentId: string) => {
  const children = await prisma.wikiPage.findMany({
    where: { parentId, deletedAt: null },
    orderBy: { sortOrder: "asc" },
    select: { title: true },
  });
  return children.map(({ title }) => title);
};

test("a manager reorders the pages of the sidebar tree with the mouse and moves one into a different page with the keyboard", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "baum-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const root = await createWikiPage(prisma, {
    title: "Baumwurzel",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const chapterA = await createWikiPage(prisma, {
    title: "Kapitel A",
    parentId: root.id,
    sortOrder: 0,
  });
  await createWikiPage(prisma, {
    title: "Kapitel B",
    parentId: root.id,
    sortOrder: 1,
  });
  await createWikiPage(prisma, {
    title: "Kapitel C",
    parentId: root.id,
    sortOrder: 2,
  });

  await signIn(manager.user);
  // The tree opens the ancestors of the open page
  await page.goto(`/app/wiki/${chapterA.id}/${chapterA.slug}`);
  await waitForAppShellHydration(page);

  // The handle shows only while the pointer is on the row
  await treeRow(page, "Kapitel C").hover();
  await dragInTreeByMouse(
    pageHandle(page, "Kapitel C"),
    treeRow(page, "Kapitel A"),
    TreeDropZone.Before,
  );

  await expect
    .poll(() => childrenOf(prisma, root.id))
    .toEqual(["Kapitel C", "Kapitel A", "Kapitel B"]);

  /**
   * One place up from the end of the list is inside the page above. The
   * handle shows while it has the focus.
   */
  const handle = pageHandle(page, "Kapitel B");
  const narrations = await moveInTreeByKeyboard(handle, [TreeMoveKey.Up]);
  expect(narrations).toEqual([
    expect.stringContaining('"Kapitel B" ist jetzt in "Kapitel A".'),
  ]);
  await dropByKeyboard(handle);

  await expect
    .poll(() => dragNarration(page))
    .toContain('"Kapitel B" in "Kapitel A" abgelegt.');
  await expect
    .poll(() => childrenOf(prisma, chapterA.id))
    .toEqual(["Kapitel B"]);
  await expect(treeRow(page, "Kapitel B")).toBeVisible();
  await expect(handle).toBeFocused();
});

test("the keyboard move of a page skips the places inside pages that the user does not manage", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, { handle: "kapitel-besitzer" });
  const otherOwner = await createCitizen(prisma, {
    handle: "fremde-besitzerin",
  });
  const root = await createWikiPage(prisma, {
    title: "Baumwurzel",
    visibility: WikiPageVisibilityChoice.Public,
  });
  await createWikiPage(prisma, {
    title: "Kapitel A",
    parentId: root.id,
    sortOrder: 0,
    ownerId: otherOwner.entity.id,
  });
  const chapterB = await createWikiPage(prisma, {
    title: "Kapitel B",
    parentId: root.id,
    sortOrder: 1,
    ownerId: owner.entity.id,
  });

  await signIn(owner.user);
  await page.goto(`/app/wiki/${chapterB.id}/${chapterB.slug}`);
  await waitForAppShellHydration(page);

  /** For a manager of "Kapitel A", one place up is inside "Kapitel A" */
  const handle = pageHandle(page, "Kapitel B");
  const narrations = await moveInTreeByKeyboard(handle, [TreeMoveKey.Up]);
  expect(narrations).toEqual([
    expect.stringContaining(
      '"Kapitel B" ist jetzt am Anfang von "Baumwurzel".',
    ),
  ]);

  await page.keyboard.press("Escape");
  await expectDropped(handle);
  expect(await childrenOf(prisma, root.id)).toEqual(["Kapitel A", "Kapitel B"]);
});
