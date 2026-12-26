// Chat Branches, Chat Summary, Active Context, Author's Notes, Agent activity and Gallery are Chat Settings
// drawers, including Search messages under Profile setup (#7034). These helpers reach them from the chat
// button: a movable window on desktop, a sheet on phones.
import { expect, type Locator, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";

export type ChatSettingsTool =
  | "chat-branches"
  | "chat-summary"
  | "active-context"
  | "author-notes"
  | "agent-activity"
  | "gallery"
  | "message-search";

export function chatSettingsWindow(page: Page) {
  return page.locator('[data-window="chat-settings"]');
}

/** Opens Chat Settings for the open chat from the topbar, or returns it when it is already open. */
export async function openChatSettings(page: Page): Promise<Locator> {
  const settings = chatSettingsWindow(page);
  if (await settings.isVisible()) return settings;
  await page.locator("[data-chat-settings-button]").click();
  await expect(settings.locator("[data-chat-settings-section]").first()).toBeVisible();
  return settings;
}

/** The open/close toggle in a drawer's own header (not one of a nested drawer). */
export function drawerToggle(drawer: Locator) {
  return drawer.locator(":scope > .mari-drawer__header [data-drawer-toggle]");
}

async function expand(drawer: Locator) {
  const header = drawerToggle(drawer);
  await expect(header).toBeVisible();
  if ((await header.getAttribute("aria-expanded")) !== "true") await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "true");
}

/** The drawer for a chat tool in Chat Settings (its id starts with the chat mode). Agent activity sits below Agents. */
export function chatSettingsDrawer(page: Page, tool: ChatSettingsTool | "agents") {
  return chatSettingsWindow(page).locator(`[data-drawer$="-${tool}"]`).first();
}

/** Opens Chat Settings, expands a chat tool's drawer and returns it. */
export async function openChatSettingsTool(page: Page, tool: ChatSettingsTool): Promise<Locator> {
  await openChatSettings(page);
  const drawer = chatSettingsDrawer(page, tool);
  await drawer.scrollIntoViewIfNeeded();
  await expand(drawer);
  return drawer;
}

/** The Search messages section under Profile setup. */
export async function openChatMessageSearch(page: Page): Promise<Locator> {
  const drawer = await openChatSettingsTool(page, "message-search");
  const search = drawer.locator("[data-chat-message-search]");
  await expect(search).toBeVisible();
  return search;
}

/** Reset View: the icon in the Chat Settings title bar, then Reset in its confirmation. */
export async function resetChatView(page: Page) {
  await chatSettingsWindow(page).locator('[data-chat-settings-control="reset-view"]').click();
  const dialog = page.getByRole("dialog", { name: "Are you sure you want to reset the view?" });
  await waitForPickerWindow(dialog);
  await dialog.getByRole("button", { name: "Reset", exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

/**
 * The Model chooser once Connection's Model field has opened it: under the field on desktop, in a window of its own on
 * phones (#11357).
 */
export function chatSettingsModelChooser(page: Page): Locator {
  return page
    .getByRole("dialog", { name: "Model for this chat" })
    .or(chatSettingsWindow(page).locator("[data-chat-settings-model-field]"))
    .locator("[data-connection-switcher]");
}

/** Wait until the model chooser opened from Chat Settings takes a press: on a phone it is a sheet that slides up. */
export async function waitForChatSettingsModelChooser(page: Page) {
  const sheet = page.getByRole("dialog", { name: "Model for this chat" });
  await waitForPickerWindow(sheet.or(chatSettingsModelChooser(page)).first());
}

/** Closes Chat Settings with its own close control (a pinned window closes too). */
export async function closeChatSettings(page: Page) {
  const settings = chatSettingsWindow(page);
  if (!(await settings.isVisible())) return;
  await settings.locator('[data-window-control="close"]').click();
  await expect(settings).toHaveCount(0);
}

/** Opens a standalone control or detached drawer through the phone menu when present. */
export async function openChatTool(page: Page, id: string): Promise<Locator> {
  const menuButton = page.locator("[data-chat-tools-menu-button]");
  if (await page.evaluate(() => matchMedia("(max-width: 767px)").matches)) {
    await expect(menuButton).toBeVisible();
    const menu = page.locator("[data-chat-tools-menu]");
    if (!(await menu.isVisible())) await menuButton.click();
    await menu.locator(`[data-chat-tools-menu-tool="${id}"]`).click();
  } else {
    await page.locator(`.mari-window-bubble[data-window="${id}"]`).click();
  }
  const window = page.locator(`.mari-window[data-window="${id}"]`);
  await expect(window).toBeVisible();
  return window;
}
