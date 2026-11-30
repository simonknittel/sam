import type { Page } from "@playwright/test";
import { createCitizen } from "../fixtures/factories";
import { COLLAB_PERSISTENCE_TIMEOUT } from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";
import {
  enterEditMode,
  focusEditor,
  seedEditablePage,
} from "../fixtures/wiki-editor";

/** The full handle, because a prefix would also offer everyone sharing it. */
const insertMention = async (page: Page, handle: string) => {
  await page.keyboard.type(`@${handle}`);
  const menu = page.getByRole("dialog", { name: "Vorschläge" });
  await menu
    .locator("[data-suggestion-index]:visible", { hasText: handle })
    .first()
    .click();
};

test("an editor mentions two citizens: the links are stored, the self-mention starts suppressed, and deleting the mentions removes the links", async ({
  page,
  prisma,
  signIn,
}) => {
  // citizen;read gates the mention suggestion list
  const editor = await createCitizen(prisma, {
    handle: "Selbstnenner",
    permissionStrings: ["citizen;read"],
  });
  const mentioned = await createCitizen(prisma, { handle: "Zielperson" });
  const wikiPage = await seedEditablePage(prisma, { title: "Erwähnungen" });
  await signIn(editor.user);

  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await enterEditMode(page);
  await focusEditor(page);
  await insertMention(page, "Zielperson");
  await page.keyboard.type(" ");
  await insertMention(page, "Selbstnenner");

  const mentionOf = (citizenId: string) =>
    prisma.wikiPageCitizenMention.findUnique({
      where: { pageId_citizenId: { pageId: wikiPage.id, citizenId } },
      select: {
        createdById: true,
        notifiedAt: true,
        suppressedAt: true,
      },
    });

  await expect
    .poll(() => mentionOf(mentioned.entity.id), {
      timeout: COLLAB_PERSISTENCE_TIMEOUT,
    })
    .toEqual({
      createdById: editor.entity.id,
      notifiedAt: null,
      suppressedAt: null,
    });

  // Mentioning yourself never notifies you, so its link starts suppressed
  await expect
    .poll(() => mentionOf(editor.entity.id), {
      timeout: COLLAB_PERSISTENCE_TIMEOUT,
    })
    .toEqual({
      createdById: editor.entity.id,
      notifiedAt: null,
      suppressedAt: expect.any(Date),
    });

  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await expect(
    page.getByRole("link", { name: "@Zielperson", exact: true }),
  ).toHaveAttribute("href", `/app/spynet/citizen/${mentioned.entity.id}`);

  await enterEditMode(page);
  await focusEditor(page);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");

  await expect
    .poll(
      () =>
        prisma.wikiPageCitizenMention.count({ where: { pageId: wikiPage.id } }),
      { timeout: COLLAB_PERSISTENCE_TIMEOUT },
    )
    .toBe(0);
});
