import { expect, type Locator, type Page } from "@playwright/test";

/** Switches the open sidebar to its grid and opens a card's preview from its tile. */
export async function openCardPreview(page: Page, name: string, scope: Page | Locator = page) {
  await scope.locator('[data-library-view="grid"]').filter({ visible: true }).first().click();
  await scope.locator(`[data-grid-name][title="${name}"]`).filter({ visible: true }).first().click();
  const preview = page.locator('[data-component="CardPreviewModal"]');
  await expect(preview).toBeVisible();
  return preview;
}
