import { expect, type Locator } from "@playwright/test";
import {
  ACTIVATION_MOVE,
  boundingBoxOf,
  dragNarration,
  expectDragging,
  expectDropped,
} from "./sortable-list";

export enum TreeDropZone {
  /** The top edge of the row */
  Before = "before",
  /** The middle of the row */
  Inside = "inside",
  /** The bottom edge of the row */
  After = "after",
}

/** The keys that move a picked-up node to the place above or below */
export enum TreeMoveKey {
  Down = "ArrowDown",
  Up = "ArrowUp",
}

/** The share of the height of a row from its edge, inside the edge zone */
const EDGE_OFFSET = 0.1;

/**
 * A person rarely hits the center of a row. This share is in the upper part
 * of the zone "inside", thus the whole zone must work.
 */
const INSIDE_OFFSET = 0.35;

const ZONE_OFFSETS: Readonly<Record<TreeDropZone, number>> = {
  [TreeDropZone.Before]: EDGE_OFFSET,
  [TreeDropZone.Inside]: INSIDE_OFFSET,
  [TreeDropZone.After]: 1 - EDGE_OFFSET,
};

/**
 * The tree locks its handles until the page shows the result of the previous
 * move, and ignores a pickup during this time. The database has the new order
 * earlier, thus a check of the database is not sufficient.
 */
const expectUnlocked = (handle: Locator) => expect(handle).toBeEnabled();

/** Small steps, like the hand of a person, go over the rows on the way */
const PIXELS_PER_STEP = 5;

/**
 * Drags the node of the handle onto a zone of the target row. The rows do not
 * move during the drag, thus the target keeps its box.
 */
export const dragInTreeByMouse = async (
  handle: Locator,
  targetRow: Locator,
  zone: TreeDropZone,
) => {
  const page = handle.page();
  await expectUnlocked(handle);
  const handleBox = await boundingBoxOf(handle);
  const targetBox = await boundingBoxOf(targetRow);
  const startX = handleBox.x + handleBox.width / 2;
  const startY = handleBox.y + handleBox.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + ACTIVATION_MOVE, startY, { steps: 5 });
  await expectDragging(handle);

  const targetX = targetBox.x + targetBox.width / 2;
  const targetY = targetBox.y + targetBox.height * ZONE_OFFSETS[zone];
  const distance = Math.hypot(
    targetX - startX - ACTIVATION_MOVE,
    targetY - startY,
  );
  await page.mouse.move(targetX, targetY, {
    steps: Math.max(1, Math.ceil(distance / PIXELS_PER_STEP)),
  });
  await page.mouse.up();
  await expectDropped(handle);
};

/**
 * Picks the node up with the keyboard and moves it one place for each key.
 * Gives the narration after each key; each key waits until dnd-kit told the
 * new place.
 */
export const moveInTreeByKeyboard = async (
  handle: Locator,
  keys: readonly TreeMoveKey[],
) => {
  const page = handle.page();
  await expectUnlocked(handle);
  await handle.focus();

  await page.keyboard.press("Space");
  await expectDragging(handle);

  const narrations: string[] = [];
  for (const key of keys) {
    const previousNarration = await dragNarration(page);
    await page.keyboard.press(key);
    await expect.poll(() => dragNarration(page)).not.toBe(previousNarration);
    narrations.push(await dragNarration(page));
  }

  return narrations;
};

/** Drops the node that the keyboard holds */
export const dropByKeyboard = async (handle: Locator) => {
  await handle.page().keyboard.press("Space");
  await expectDropped(handle);
};
