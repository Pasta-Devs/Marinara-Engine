import { expect, type Locator, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";

// The sidebar libraries' toolbar since #10442: Select (and its Exit selection twin) lives in the ⋯ More actions menu,
// and import sits behind an Import / Export button whose choice dialog opens the library's import dialog.

const pageOf = (scope: Page | Locator) => ("page" in scope ? scope.page() : scope);

/** Opens the first visible ⋯ More actions menu in `scope` and returns the menu. */
export async function openMoreActions(scope: Page | Locator) {
  await scope.getByRole("button", { name: "More actions", exact: true }).filter({ visible: true }).first().click();
  const menu = pageOf(scope).getByRole("menu");
  await expect(menu).toBeVisible();
  return menu;
}

/** Picks `item` from the ⋯ More actions menu in `scope`, as a library's "Select presets" or "Exit regex selection". */
export async function chooseMoreAction(scope: Page | Locator, item: string) {
  await (await openMoreActions(scope)).getByRole("menuitem", { name: item, exact: true }).click();
}

/**
 * Opens `library`'s Import / Export choice (the button and its dialog share the name, as "Import / Export Agents"),
 * picks Import once it works, and returns the import dialog it opens, named `dialog`.
 */
export async function openLibraryImport(scope: Page | Locator, library: string, dialog: string) {
  const page = pageOf(scope);
  await scope.getByRole("button", { name: library, exact: true }).click();
  const choice = page.getByRole("dialog", { name: library, exact: true });
  const importCard = choice.getByRole("button", { name: /^Import/u });
  await expect(importCard).toBeVisible();
  // Agents' card stays aria-disabled until the panel has read the import policy; a click then only explains why.
  await expect(importCard).not.toHaveAttribute("aria-disabled", "true");
  await waitForPickerWindow(choice);
  await importCard.click();
  const importDialog = page.getByRole("dialog", { name: dialog, exact: true });
  await waitForPickerWindow(importDialog);
  return importDialog;
}
