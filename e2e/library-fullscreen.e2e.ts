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

    await page.keyboard.press("Escape");
    await expect(full).toHaveCount(0);
    await expect(panel.getByPlaceholder(search)).toHaveValue("Full screen card");

    await panel.locator('[data-library-fullscreen="characters"]').click();
    await full.locator("[data-grid-name]").first().click();
    await page.locator('[data-component="CardPreviewModal"]').getByRole("button", { name: /^Edit/ }).click();
    await expect(full).toHaveCount(0);
  } finally {
    await request.delete(`/api/characters/${id}`);
  }
});
