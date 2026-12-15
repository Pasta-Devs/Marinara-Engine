import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Wait until an open picker window takes a press on its rows. A phone sheet waits a frame below the screen, then
 * slides up (#8795); a click's stable check can pass in that wait, so the press lands on a row as the slide begins and
 * the release lands off that row once the sheet has risen: the click goes to the list holding both and nothing is
 * picked (as chooseOption in select-field.ts found). A popover has no sheet panel, so it is ready once shown.
 */
export async function waitForPickerWindow(picker: Locator) {
  await expect(picker).toBeVisible();
  const sheet = picker.locator(".mari-modal-panel");
  if (await sheet.count()) await expect(sheet).toHaveCSS("transform", "none");
}

/**
 * Open a CharacterSelect trigger (#8763) and pick `name` in its window. The window is a popover on desktop and a
 * sheet on a phone, both a dialog named `title` ("Characters", "Personas" or the field's own title) with a search box
 * and [data-pick-row] rows. A single pick closes it; a multiple pick stays open and adds its count to the title, so
 * Escape closes it (the popover and the phone sheet both listen).
 */
export async function chooseCharacter(page: Page, trigger: Locator, title: string, name: string) {
  // Scroll first, so the click's stable check waits out what the scroll moves. An editor's banner header shrinks once
  // its page scrolls: when the click scrolled by itself, the press landed on the field and the release on whatever the
  // shrink moved under it, so the window never opened.
  await trigger.scrollIntoViewIfNeeded();
  await trigger.click();
  const picker = page.getByRole("dialog", { name: title, exact: true });
  await waitForPickerWindow(picker);
  await picker.getByRole("searchbox").fill(name);
  await picker.locator("[data-pick-row]").filter({ hasText: name }).first().click();
  // After a multiple pick the title reads "Characters · 1", so look for either name.
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const open = page.getByRole("dialog", { name: new RegExp(`^${escaped}( · \\d+)?$`) });
  // Press Escape on the dialog itself, so a stray key can never reach (and close) the wizard behind it.
  if (await open.isVisible()) await open.press("Escape");
  await expect(open).toHaveCount(0);
}

/**
 * The picker finds characters by name, so a test names its characters per run, keeping another run's characters on
 * the same server out of the pick.
 */
export const runName = (name: string) => `${name} ${Date.now().toString(36)}`;
