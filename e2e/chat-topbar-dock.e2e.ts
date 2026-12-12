// #10505: on phones, Appearance can dock Chat Settings and World State in the top bar instead of floating
// them over the chat. Desktop keeps the floating buttons whatever the settings say.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { chatSettingsWindow } from "./chat-settings-tools.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

async function createRoleplayChat(request: APIRequestContext) {
  const response = await request.post("/api/chats", {
    data: { name: "Top bar dock", mode: "roleplay", characterIds: [] },
  });
  expect(response.ok()).toBeTruthy();
  const chat = (await response.json()) as { id: string };
  const metadata = { enableAgents: true, activeAgentIds: ["world-state"] };
  expect((await request.patch(`/api/chats/${chat.id}/metadata`, { data: metadata })).ok()).toBeTruthy();
  return { id: chat.id, remove: () => request.delete(`/api/chats/${chat.id}?force=true`) };
}

async function openChat(page: Page, chatId: string, docked: boolean) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    chatSettingsMoveTipDismissed: true,
    trackerPanelEnabled: false,
    chatSettingsInTopBar: docked,
    worldStateInTopBar: docked,
  });
  await page.addInitScript(
    ({ chatId, version }) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
      localStorage.setItem("marinara-active-chat-id", chatId);
    },
    { chatId, version: APP_VERSION },
  );
  await page.goto("/");
  await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
}

/** A touch pull down from a docked button, steered left toward search, as the Home tab spec does. */
async function pullFrom(button: Locator, pointerId: number) {
  const box = (await button.boundingBox())!;
  const x = box.x + Math.min(box.width / 2, 16);
  const y = box.y + box.height / 2;
  const pointer = { pointerId, pointerType: "touch", isPrimary: true, button: 0 };
  await button.dispatchEvent("pointerdown", { ...pointer, clientX: x, clientY: y });
  for (let step = 1; step <= 20; step++) {
    await button.dispatchEvent("pointermove", { ...pointer, clientX: step > 1 ? 40 : x, clientY: y + step * 15 });
  }
  await button.dispatchEvent("pointerup", { ...pointer, clientX: 40, clientY: y + 300 });
  await button.dispatchEvent("click");
}

test("phones dock Chat Settings and World State in the top bar; desktop keeps them floating", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const mobile = testInfo.project.name.includes("mobile");
  const chat = await createRoleplayChat(request);
  try {
    await openChat(page, chat.id, true);
    const topBar = page.locator('header[data-component="TopBar"]');
    const settingsButton = page.locator("[data-chat-settings-button]").filter({ visible: true });
    const worldState = page.locator('[data-topbar-dock="world-state"]').filter({ visible: true });

    if (!mobile) {
      // The settings act only at phone width.
      await expect(settingsButton).toHaveCount(1);
      await expect(topBar.locator("[data-topbar-dock]").filter({ visible: true })).toHaveCount(0);
      return;
    }

    // Chat Settings sits in the top bar, the floating button is gone, and Chat tools still float.
    await expect(settingsButton).toHaveCount(1);
    await expect(topBar.locator('[data-topbar-dock="chat-settings"]')).toBeVisible();
    // Chat tools (when the chat has any) keep floating; they never move into the bar.
    await expect(topBar.locator('[data-window="chat-tools-menu"]')).toHaveCount(0);
    await expect(worldState).toHaveCount(1);
    await expect(topBar.locator('[data-topbar-dock="world-state"]')).toBeVisible();
    // Phone order: Home, World State, Chat Settings, menu. Polled: World State's launcher mounts a moment later.
    const order = [
      topBar.getByRole("button", { name: "Home" }),
      topBar.locator('[data-topbar-dock="world-state"]'),
      topBar.locator('[data-topbar-dock="chat-settings"]'),
      topBar.locator("[data-topbar-more]"),
    ];
    await expect
      .poll(async () => {
        const lefts = await Promise.all(order.map(async (button) => (await button.boundingBox())?.x ?? -1));
        return lefts.every((left, index) => left >= 0 && left > (lefts[index - 1] ?? -1));
      })
      .toBe(true);
    await page.screenshot({ path: testInfo.outputPath("docked.png") });
    // With the compact header (Professor Mari in the bar) the pill still fits between the buttons.
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setCompactAppHeader(true);
    });
    await expect(page.locator('[data-component="TopBar.Professor"]')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("docked-compact.png") });
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setSidebarSide("left");
    });
    await expect(topBar).toHaveAttribute("data-sidebar-side", "left");
    await page.screenshot({ path: testInfo.outputPath("docked-mirrored-compact.png") });
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setCompactAppHeader(false);
    });
    await expect(page.locator('[data-component="TopBar.Professor"]')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("docked-mirrored.png") });
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setSidebarSide("right");
    });
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setCompactAppHeader(false);
    });

    // Tapping Chat Settings opens and closes its window.
    const dockedSettings = topBar.locator('[data-topbar-dock="chat-settings"]');
    await dockedSettings.click();
    await expect(chatSettingsWindow(page)).toBeVisible();
    await expect(dockedSettings).toHaveAttribute("data-open", "true");
    await dockedSettings.click();
    await expect(chatSettingsWindow(page)).toBeHidden();

    // Tapping World State opens its sheet; the launcher stays in the bar, pressed, and a second tap closes it.
    const dockedWorld = topBar.locator('[data-topbar-dock="world-state"]');
    await dockedWorld.click();
    const worldSheet = page.locator('[data-mobile-tracker-window="control:tracker-world"]').filter({ visible: true });
    await expect(worldSheet).toHaveCount(1);
    await expect(dockedWorld).toHaveAttribute("aria-expanded", "true");
    await page.screenshot({ path: testInfo.outputPath("world-state-open.png") });
    await dockedWorld.click();
    await expect(worldSheet).toHaveCount(0);
    await expect(dockedWorld).toHaveAttribute("aria-expanded", "false");

    // A drag that starts on a docked button is still the top bar's pull: it opens search, not the button's window.
    for (const [index, button] of [dockedWorld, dockedSettings].entries()) {
      await pullFrom(button, 20 + index);
      await expect(page.locator('[data-component="GlobalOmnibar.Results"]')).toBeVisible();
      await expect(worldSheet).toHaveCount(0);
      await expect(chatSettingsWindow(page)).toBeHidden();
      // Escape belongs to the search field, which takes focus a frame after the results show.
      await expect(page.getByRole("searchbox", { name: "Search Marinara" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(page.locator('[data-component="GlobalOmnibar.Results"]')).toBeHidden();
      // A pull ignores presses while the last one is still landing; a fresh page starts the next one clean.
      await page.reload();
      await expect(dockedSettings).toBeVisible();
    }

    // The docked pill is the floating pill: same classes, so the same height and corners.
    const pillShape = (pill: Locator) =>
      pill.evaluate((element) => {
        const style = getComputedStyle(element);
        return { height: element.getBoundingClientRect().height, radius: style.borderTopLeftRadius };
      });
    const dockedShape = await pillShape(dockedWorld);

    // With only Chat Settings docked, it still sits against the menu button instead of drifting left.
    await page.evaluate(async () => {
      const module = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      module.useUIStore.getState().setWorldStateInTopBar(false);
    });
    await expect(dockedWorld).toHaveCount(0);
    await expect
      .poll(async () => {
        const settings = (await dockedSettings.boundingBox())!;
        const more = (await topBar.locator("[data-topbar-more]").boundingBox())!;
        return Math.round(more.x - (settings.x + settings.width));
      })
      .toBeLessThanOrEqual(4);
    await page.screenshot({ path: testInfo.outputPath("settings-only.png") });

    // Turning the settings off puts both back over the chat.
    await page.evaluate(async () => {
      const module = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      module.useUIStore.getState().setChatSettingsInTopBar(false);
    });
    await expect(topBar.locator("[data-topbar-dock]")).toHaveCount(0);
    await expect(settingsButton).toHaveCount(1);
    await expect(topBar.locator("[data-chat-settings-button]")).toHaveCount(0);
    const floatingWorld = page.locator('.mari-window-bubble[data-mobile-tracker-window="control:tracker-world"]');
    await expect(floatingWorld).toBeVisible();
    expect(await pillShape(floatingWorld)).toEqual(dockedShape);
  } finally {
    await chat.remove();
  }
});

test("the docked World State pill fits a phone bar with every field filled", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "the top bar dock is phone-only");
  test.setTimeout(150_000);
  const chat = await createRoleplayChat(request);
  try {
    // The longest values a tracker realistically writes, so the temperature has to truncate.
    const state = await request.patch(`/api/chats/${chat.id}/game-state`, {
      data: {
        manual: true,
        location: "The abandoned lighthouse at the far end of the northern cliffs",
        date: "15th of Frostmoon, Year 1247",
        time: "23:47",
        weather: "Thunderstorm with heavy rain",
        temperature: "Bitterly cold, frost forming on every surface",
      },
    });
    expect(state.ok()).toBeTruthy();
    await openChat(page, chat.id, true);
    const topBar = page.locator('header[data-component="TopBar"]');
    const pill = topBar.locator('[data-topbar-dock="world-state"]');
    const settings = topBar.locator('[data-topbar-dock="chat-settings"]');
    await expect(pill).toBeVisible();
    await expect(pill).toHaveAttribute("data-banner", "true");

    const setLayout = (compact: boolean, mirrored: boolean) =>
      page.evaluate(
        async ({ compact, mirrored }) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setCompactAppHeader(compact);
          useUIStore.getState().setSidebarSide(mirrored ? "left" : "right");
        },
        { compact, mirrored },
      );
    for (const width of [390, 320, 700]) {
      await page.setViewportSize({ width, height: 844 });
      for (const [name, compact, mirrored] of [
        ["plain", false, false],
        ["compact", true, false],
        ["mirrored", false, true],
        ["mirrored-compact", true, true],
      ] as const) {
        await setLayout(compact, mirrored);
        if (mirrored) await expect(topBar).toHaveAttribute("data-sidebar-side", "left");
        else await expect(topBar).not.toHaveAttribute("data-sidebar-side", "left");
        // The pill stays inside the bar and clear of every other bar button.
        await expect
          .poll(async () => {
            const bar = (await topBar.boundingBox())!;
            const box = (await pill.boundingBox())!;
            const others = await topBar
              .locator(".mari-topbar-action, [data-topbar-dock='chat-settings']")
              .filter({ visible: true })
              .evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().toJSON()));
            const inside = box.x >= bar.x && box.x + box.width <= bar.x + bar.width;
            const clear = others.every(
              (other: DOMRect) => box.x + box.width <= other.x + 1 || box.x >= other.x + other.width - 1,
            );
            return inside && clear;
          })
          .toBe(true);
        await expect(settings).toBeVisible();
        const bar = (await topBar.boundingBox())!;
        // From 360px the pill sits in the bar's middle. Narrower phones, and 640px up where the panel buttons
        // show, keep it in the bar's flow.
        if (width >= 360 && width < 640) {
          const box = (await pill.boundingBox())!;
          expect(Math.abs(box.x + box.width / 2 - (bar.x + bar.width / 2))).toBeLessThanOrEqual(2);
        }
        await page.screenshot({
          path: testInfo.outputPath(`worst-${width}-${name}.png`),
          clip: { x: bar.x, y: bar.y, width: bar.width, height: bar.height },
        });
      }
    }
    await setLayout(false, false);
  } finally {
    await chat.remove();
  }
});

// #10645: on a phone the chat stays mounted under panels and editors. While one covers it, the docked buttons leave
// the bar with the chat's other buttons, or they would open their windows behind the panel.
test("a panel over the chat takes the docked buttons out of the phone top bar", async ({ page, request }, testInfo) => {
  test.setTimeout(150_000);
  const mobile = testInfo.project.name.includes("mobile");
  const chat = await createRoleplayChat(request);
  const book = await request.post("/api/lorebooks", { data: { name: "Top bar dock cover" } });
  expect(book.ok()).toBeTruthy();
  const { id: bookId } = (await book.json()) as { id: string };
  try {
    await openChat(page, chat.id, true);
    const topBar = page.locator('header[data-component="TopBar"]');
    const docked = topBar.locator("[data-topbar-dock]").filter({ visible: true });
    const settingsButton = page.locator("[data-chat-settings-button]").filter({ visible: true });
    const settingsHeading = page.getByRole("heading", { name: "Settings", exact: true });
    // Settings has loaded, so the screenshots show it and not its loading state.
    const settingsSearch = page.getByRole("searchbox", { name: "Search all settings", exact: true });
    const ui = (call: string, arg?: unknown) =>
      page.evaluate(
        async ({ call, arg }) => {
          const module = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
          const state = module.useUIStore.getState() as unknown as Record<string, (value?: unknown) => void>;
          state[call]!(arg);
        },
        { call, arg },
      );

    if (!mobile) {
      // A wide window shows Settings beside the chat, so its floating Chat Settings button stays.
      await ui("openRightPanel", "settings");
      await expect(settingsSearch).toBeVisible();
      await expect(settingsButton).toHaveCount(1);
      await expect(docked).toHaveCount(0);
      await page.screenshot({ path: testInfo.outputPath("desktop-settings-open.png") });
      return;
    }

    await expect(topBar.locator('[data-topbar-dock="world-state"]')).toBeVisible();
    await expect(topBar.locator('[data-topbar-dock="chat-settings"]')).toBeVisible();

    // Settings from the menu, as on Ylli's phone: both docked buttons leave, the menu keeps the bar's end, and the
    // chat's own Chat Settings button stays hidden under the panel.
    const more = topBar.locator("[data-topbar-more]");
    await more.click();
    await page
      .getByRole("menu", { name: "More destinations" })
      .getByRole("menuitem", { name: "Settings", exact: true })
      .click();
    await expect(settingsSearch).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("phone-settings-open.png") });
    await expect(docked).toHaveCount(0);
    await expect(settingsButton).toHaveCount(0);
    const rightmost = await topBar
      .locator(".mari-topbar-action, [data-topbar-more]")
      .filter({ visible: true })
      .evaluateAll((elements) => Math.max(...elements.map((element) => element.getBoundingClientRect().right)));
    expect(Math.round((await more.boundingBox())!.x + (await more.boundingBox())!.width)).toBe(Math.round(rightmost));

    // Closed, both come back and still open their windows.
    await ui("closeRightPanel");
    await expect(settingsHeading).toBeHidden();
    const dockedSettings = topBar.locator('[data-topbar-dock="chat-settings"]');
    const dockedWorld = topBar.locator('[data-topbar-dock="world-state"]');
    await expect(dockedSettings).toBeVisible();
    await expect(dockedWorld).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("phone-settings-closed.png") });
    await dockedSettings.click();
    await expect(chatSettingsWindow(page)).toBeVisible();
    await dockedSettings.click();
    await expect(chatSettingsWindow(page)).toBeHidden();
    await dockedWorld.click();
    const worldSheet = page.locator('[data-mobile-tracker-window="control:tracker-world"]').filter({ visible: true });
    await expect(worldSheet).toHaveCount(1);
    await dockedWorld.click();
    await expect(worldSheet).toHaveCount(0);

    // The chat list and a full editor cover the chat too.
    await ui("setSidebarOpen", true);
    await expect(docked).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("phone-chat-list-open.png") });
    await ui("setSidebarOpen", false);
    await expect(docked).toHaveCount(2);
    await ui("openLorebookDetail", bookId);
    await expect(docked).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("phone-editor-open.png") });
    await ui("closeAllDetails");
    await expect(docked).toHaveCount(2);
  } finally {
    await chat.remove();
    await request.delete(`/api/lorebooks/${bookId}`);
  }
});
