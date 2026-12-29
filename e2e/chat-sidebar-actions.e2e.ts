import { expect, test, type Locator } from "@playwright/test";
import { waitForSidebar } from "./topbar-navigation.js";
import { waitForPickerWindow } from "./character-picker.js";
import { APP_VERSION, seedUIState } from "./ui-state-fixture.js";

test("chat and branch Delete actions are reachable by keyboard, mouse and touch", async ({
  page,
  request,
  hasTouch,
}) => {
  const ids: string[] = [];
  async function createChat(name: string, groupId: string) {
    const response = await request.post("/api/chats", { data: { name, mode: "roleplay", groupId } });
    expect(response.ok()).toBeTruthy();
    const chat = (await response.json()) as { id: string };
    ids.push(chat.id);
    return chat;
  }
  try {
    const group = "actions-" + crypto.randomUUID();
    const root = await createChat("A long title beside a branch toggle and the delete action", group);
    const child = await createChat("Side story", group);
    const metadata = await request.patch(`/api/chats/${child.id}/metadata`, {
      data: { branchParentChatId: root.id, branchName: "Side story" },
    });
    expect(metadata.ok()).toBeTruthy();
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: true,
      appAccentPulseMode: false,
      appAccentColor: "#14b8a6",
    });
    await page.addInitScript((version) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
    }, APP_VERSION);
    await page.goto("/");
    const sidebar = page.locator('[data-component="ChatSidebar"]');
    await waitForSidebar(page);
    await sidebar.locator('[data-tour="chat-mode-roleplay"]').click();
    const row = sidebar.locator(`[data-chat-id="${root.id}"]`);
    const branch = sidebar.locator(`[data-chat-id="${child.id}"]`);
    const toggle = row.getByRole("button", { name: /^Show branches of / });
    const buttonColor = await sidebar.evaluate((panel) => {
      const probe = document.createElement("span");
      probe.style.color = "var(--marinara-chat-chrome-button-text)";
      panel.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    const checkAction = async (target: Locator) => {
      const action = target.getByRole("button", { name: /^Delete / });
      if (!hasTouch) await target.focus();
      await expect
        .poll(() => action.evaluate((button) => button.checkVisibility({ opacityProperty: true })))
        .toBe(true);
      await expect(action).toHaveCSS("pointer-events", "auto");
      await expect(action.locator("svg")).toHaveCSS("color", buttonColor);
      const size = await action.evaluate((button) => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const box = button.getBoundingClientRect();
        return { width: box.width / rem, height: box.height / rem };
      });
      // Row and folder actions share one round size (2rem) in panel-kit.css.
      const expected = 2;
      expect(size.width).toBeCloseTo(expected);
      expect(size.height).toBeCloseTo(expected);
      return action;
    };
    await expect(toggle).toBeVisible();
    await checkAction(row);
    if (!hasTouch) {
      await row.hover();
      const preview = page.getByRole("tooltip").filter({ hasText: "No messages yet" });
      await expect(preview).toBeVisible();
      const box = await row.boundingBox();
      await expect
        .poll(async () => {
          const peek = await preview.boundingBox();
          return (
            peek &&
            (peek.x + peek.width <= box!.x ||
              peek.x >= box!.x + box!.width ||
              peek.y + peek.height <= box!.y ||
              peek.y >= box!.y + box!.height)
          );
        })
        .toBe(true);
    }
    if (hasTouch) await toggle.tap();
    else await toggle.click();
    const remove = await checkAction(branch);
    if (hasTouch) await remove.tap();
    else await remove.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Delete chat", exact: true });
    await waitForPickerWindow(dialog);
    await expect(dialog).toContainText("Side story");
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(branch).toBeVisible();
  } finally {
    for (const id of ids.reverse()) await request.delete(`/api/chats/${id}?force=true`);
  }
});
