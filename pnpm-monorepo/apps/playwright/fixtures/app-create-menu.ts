import { expect, type Locator, type Page } from "@playwright/test";
import { clickUntilVisible, modal } from "./interactions";

/** The button "Neu" of an app, whose name contains the forms of the viewer */
const appCreateButton = (page: Page, formLabels: string) =>
  page.getByRole("button", { name: `Neu: ${formLabels}`, exact: true });

/** For a viewer with more than one form in the app */
export const openAppCreateMenu = async (page: Page, formLabels: string) => {
  const menu = page.getByRole("dialog", { name: "Neu erstellen" });
  await clickUntilVisible(appCreateButton(page, formLabels), menu);
  return menu;
};

/** For a viewer with only one form in the app, which opens without the menu */
export const openAppCreateForm = (
  page: Page,
  formLabel: string,
  reaction: Locator,
) => clickUntilVisible(appCreateButton(page, formLabel), reaction);

export const openCreateEventForm = async (page: Page) => {
  const menu = await openAppCreateMenu(page, "Event oder Event-Vorlage");
  await menu.getByRole("button", { name: "Event", exact: true }).click();
  await expect(modal(page, "Neues Event")).toBeVisible();
};
