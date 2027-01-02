import { expect, type Page } from "@playwright/test";

/**
 * Scroll a full-page editor (EditorShell: Character, Persona, Lorebook, Preset, ...) to one of its sections by
 * pressing its row in the side list. Where the list is a drawer (a phone or tablet width) the "Editor sections"
 * switcher opens it; the row press closes it again and scrolls the form to that section.
 * `options.timeout` is how long to wait for a slow editor to render. `name` is the row's label: a string matches the start of the row's name (a status such as a count can follow it).
 */
export async function openEditorSection(page: Page, name: string | RegExp, options: { timeout?: number } = {}) {
  const switcher = page.getByRole("button", { name: "Editor sections", exact: true });
  const nav = page.locator(".mari-editor-section-nav");
  // Wait for the editor to render its list (wide) or its switcher (narrow).
  await expect
    .poll(async () => (await switcher.isVisible()) || (await nav.isVisible()), { timeout: options.timeout })
    .toBe(true);
  if (await switcher.isVisible()) {
    await switcher.click();
    // The drawer slides in from the left; a press on a row before it arrives can be released beside that row.
    await expect(page.locator(".mari-editor-section-panel")).toHaveCSS("transform", "none");
  }
  const matcher = typeof name === "string" ? new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) : name;
  const row = nav.getByRole("button", { name: matcher });
  await row.first().click();
  // The drawer hides its rows again once it closes (at once under reduced motion), so look past visibility.
  await expect(nav.getByRole("button", { name: matcher, includeHidden: true }).first()).toHaveAttribute(
    "aria-current",
    "page",
  );
}
