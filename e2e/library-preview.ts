import { expect, type Locator, type Page } from "@playwright/test";

/** Switches the open sidebar to its grid and opens a card's preview from its tile. */
export async function openCardPreview(page: Page, name: string, scope: Page | Locator = page) {
  const grid = scope.locator('[data-library-view="grid"]').filter({ visible: true }).first();
  // A search that is still filtering the list can move the button away under the press.
  await expect(async () => {
    await grid.click();
    await expect(grid).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass({ timeout: 30_000 });
  await scope.locator(`[data-grid-name][title="${name}"]`).filter({ visible: true }).first().click();
  const preview = page.locator('[data-component="CardPreviewModal"]');
  await expect(preview).toBeVisible();
  return preview;
}
