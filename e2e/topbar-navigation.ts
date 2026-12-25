import { expect, type Page } from "@playwright/test";

export async function pressGlobalSearchShortcut(page: Page, mode: "search" | "mari" = "search") {
  const modifier = await page.evaluate(() => {
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      navigator.platform;
    return /mac|iphone|ipad|ipod/i.test(platform ?? "") ? "Meta" : "Control";
  });
  await page.keyboard.press(`${modifier}+${mode === "mari" ? "j" : "k"}`);
}

/**
 * Wait until the open sidebar (Chats or a panel) takes a press on its buttons. On a phone it slides in from the right,
 * also when a page loads with it open, and a press before it arrives can be released beside the button, as in
 * `waitForPickerWindow`. On desktop the sidebar has a fixed place, so this returns at once.
 */
export async function waitForSidebar(page: Page) {
  const sheet = page.locator('aside[data-component="ChatSidebarPanel"], aside[data-component="RightPanelMobile"]');
  await expect(sheet.or(page.locator('[data-component="SidebarSlot"]'))).toBeAttached();
  if (await sheet.count()) await expect(sheet).toHaveCSS("transform", "none");
}

/** The same for the Tracker Panel, which a phone slides in over the chat from its bubble. */
export async function waitForTrackerPanel(page: Page) {
  const sheet = page.locator('aside[data-component="TrackerDataSidebarMobile"]');
  await expect(page.locator('[data-component="TrackerDataSidebar"]').filter({ visible: true })).toBeVisible();
  if (await sheet.count()) await expect(sheet).toHaveCSS("transform", "none");
}

/**
 * Use the same panel action through desktop navigation or the phone More menu. `"chats"` is the Chats toggle, which a
 * phone also lists first in the More menu. A phone's sidebar has arrived when this returns.
 */
export async function clickTopbarPanel(page: Page, panel: string, action: "click" | "tap" = "click") {
  const direct = page.locator(
    panel === "chats" ? '[data-component="TopBar"] [data-tour="sidebar-toggle"]' : `[data-tour="panel-${panel}"]`,
  );
  const more = page.locator("[data-topbar-more]");
  await expect(direct.or(more).filter({ visible: true })).toHaveCount(1);
  if (await direct.isVisible()) {
    await direct[action]();
    return;
  }
  await expect(more).toBeVisible();
  if ((await more.getAttribute("aria-expanded")) !== "true") await more[action]();
  const item = page.locator(`[role="menuitem"][data-topbar-panel="${panel}"]`);
  const closes = (await item.getAttribute("data-active")) === "true";
  await item[action]();
  if (!closes) await waitForSidebar(page);
}

/** Toggle the Chats sidebar from the top bar, or from the phone More menu where Chats lives there. */
export const clickTopbarChats = (page: Page, action: "click" | "tap" = "click") =>
  clickTopbarPanel(page, "chats", action);
