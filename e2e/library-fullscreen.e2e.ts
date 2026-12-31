// The grid view's full screen (LibraryFullscreen.tsx).
import { expect, test } from "@playwright/test";
import { prepareApp } from "./ui-state-fixture.js";

test("Full screen holds the same panel, edge to edge, and an editor closes it @desktop-only", async ({
  page,
  request,
}) => {
  const response = await request.post("/api/characters", { data: { data: { name: "Full screen card" } } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const { id } = (await response.json()) as { id: string };
  const other = await request.post("/api/characters", { data: { data: { name: "Full screen other" } } });
  expect(other.ok(), await other.text()).toBeTruthy();
  const { id: otherId } = (await other.json()) as { id: string };
  try {
    await prepareApp(page, { ui: { libraryGridView: { characters: true } } });
    await page.goto("/");
    await page.locator('[data-tour="panel-characters"]').click();
    const panel = page.locator('[data-component="RightPanel"]');
    const search = "Search characters/tags";
    await panel.getByPlaceholder(search).fill("Full screen card");

    await panel.locator('[data-library-fullscreen="characters"]').click();
    const full = page.locator('[data-component="LibraryFullscreen"]');
    // The panel itself moved in, so its search came along.
    await expect(full.getByPlaceholder(search)).toHaveValue("Full screen card");
    // Edge to edge, once the dialog has grown in.
    await expect.poll(() => full.locator(".mari-modal-panel").boundingBox()).toMatchObject({ x: 0, y: 0 });
    // A window narrowed to the phone layout mounts another sidebar slot; the panel stays in the full screen one.
    const wide = page.viewportSize()!;
    await page.setViewportSize({ width: 600, height: wide.height });
    await expect(page.locator('[data-component="RightPanelMobile"]')).toBeAttached();
    await expect(full.getByPlaceholder(search)).toHaveValue("Full screen card");
    await page.setViewportSize(wide);

    // The list view keeps one row per line, however wide the window is.
    await full.locator('[data-library-view="list"]').click();
    await full.getByPlaceholder(search).fill("Full screen");
    const rows = full.locator("[data-character-id]");
    await expect(rows).toHaveCount(2);
    await expect
      .poll(async () => new Set(await rows.evaluateAll((all) => all.map((row) => row.getBoundingClientRect().x))).size)
      .toBe(1);
    await full.locator('[data-library-view="grid"]').click();
    await full.getByPlaceholder(search).fill("Full screen card");
    // Escape in the search box belongs to the box, so leave it first.
    await full.locator('[data-library-view="grid"]').focus();

    await page.keyboard.press("Escape");
    await expect(full).toHaveCount(0);
    await expect(panel.getByPlaceholder(search)).toHaveValue("Full screen card");

    await panel.locator('[data-library-fullscreen="characters"]').click();
    await full.locator("[data-grid-name]").first().click();
    await page.locator('[data-component="CardPreviewModal"]').getByRole("button", { name: /^Edit/ }).click();
    await expect(full).toHaveCount(0);
  } finally {
    await request.delete(`/api/characters/${id}`);
    await request.delete(`/api/characters/${otherId}`);
  }
});

test("The phone layout has no Full screen button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prepareApp(page, { ui: { libraryGridView: { characters: true } } });
  await page.goto("/");
  // The phone's top bar keeps Characters in a menu; open the panel the way that menu does.
  await page.evaluate(async () => {
    const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
    useUIStore.getState().openRightPanel("characters");
  });
  const panel = page.locator('[data-component="RightPanelMobile"]');
  await expect(panel.locator('[data-library-view="grid"]')).toBeVisible();
  await expect(panel.locator('[data-library-fullscreen="characters"]')).toBeHidden();
});
