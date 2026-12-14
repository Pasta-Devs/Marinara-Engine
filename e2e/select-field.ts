import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Pick `label` in a shared Select (#9400), the app's replacement for a native <select>. The trigger is a
 * role="combobox" button whose aria-label also titles the picker window (a popover on desktop, a sheet on a phone),
 * and its `data-value` holds the picked value, so `toHaveAttribute("data-value", …)` replaces `toHaveValue`.
 * Use this where a spec called `selectOption` on the old native select.
 */
export async function chooseOption(page: Page, trigger: Locator, label: string) {
  const title = await trigger.getAttribute("aria-label");
  await trigger.click();
  const picker = page.getByRole("dialog", { name: title ?? undefined, exact: true });
  await expect(picker).toBeVisible();
  // A phone sheet (#8795) waits a frame below the screen, then slides up. The click's stable check can pass in that
  // wait, so the click pressed a row as the slide began and released over the next row once the sheet had risen: the
  // click went to the box holding both rows and nothing was picked. Press a row once the sheet has landed.
  const sheet = picker.locator(".mari-modal-panel");
  if (await sheet.count()) await expect(sheet).toHaveCSS("transform", "none");
  await picker
    .locator("[data-pick-row]")
    .filter({ has: page.getByText(label, { exact: true }) })
    .first()
    .click();
  await expect(picker).toHaveCount(0);
  // A phone sheet hands focus back to its field again on the next frame (Modal's restore); text typed into another
  // field before then lands on this field instead.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
}

/** Open a shared Select, read its option labels in order, and close it again (a native select's `option` list). */
export async function pickerLabels(page: Page, trigger: Locator): Promise<string[]> {
  const title = await trigger.getAttribute("aria-label");
  await trigger.click();
  const picker = page.getByRole("dialog", { name: title ?? undefined, exact: true });
  const rows = picker.locator("[data-pick-row]");
  await expect(rows.first()).toBeVisible();
  const labels = (await rows.allInnerTexts()).map((label) => label.trim());
  // The picker takes focus on the next frame. Until then Escape goes to the field's own window, which closes instead
  // (a phone's Search and Professor Mari settings sheet in CI run 49056629554), so wait for the picker to have it.
  await expect.poll(() => picker.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  return labels;
}
