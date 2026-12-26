import { expect, type Locator, type Page } from "@playwright/test";
import { fillUntilVisible, waitForAppShellHydration } from "./interactions";

/** The menu of Ctrl+K */
export const menuOf = (page: Page) =>
  page.getByRole("dialog", { name: "Navigation" });

/**
 * Opens the menu after a new page load, thus an assertion cannot pass on the
 * hits of the previous query
 */
export const openMenu = async (page: Page) => {
  await page.goto("/app/dashboard");
  await waitForAppShellHydration(page);
  await page.keyboard.press("ControlOrMeta+k");
  await expect(menuOf(page)).toBeVisible();
};

const fillMenu = (page: Page, query: string, reaction: Locator) =>
  fillUntilVisible(menuOf(page).getByPlaceholder("Suche ..."), query, reaction);

export const searchInMenu = async (
  page: Page,
  query: string,
  reaction: Locator,
) => {
  await openMenu(page);
  await fillMenu(page, query, reaction);
};

/** The page of the menu that finds only the content of the Spynet */
export const searchInSpynet = async (
  page: Page,
  query: string,
  reaction: Locator,
) => {
  await openMenu(page);
  await menuOf(page)
    .getByRole("option", { name: "Spynet", exact: true })
    .click();
  await menuOf(page)
    .getByRole("option", { name: "Spynet durchsuchen" })
    .click();
  await fillMenu(page, query, reaction);
};
