import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { nextFrames, settled } from "./settle.js";

const appVersion = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

// Enough experiences to overflow a phone's tab row, like a user with every experience installed.
const EXPERIENCES = [
  ["menu-gacha", "Gacha Forge"],
  ["noodle", "Noodle"],
  ["menu-ramen", "Ramen Shop"],
  ["menu-bow", "Bow Studio"],
  ["menu-sparkle", "Sparkle"],
  ["menu-garden", "Garden"],
  ["menu-observatory", "Observatory"],
  ["menu-story", "Story Writer"],
] as const;

const fixtureClient = (id: string) => `
customElements.define('marinara-capability-${id}', class extends HTMLElement {
  connectedCallback() {
    this.textContent = 'Fixture ${id}';
    const fullscreen = document.createElement('button');
    fullscreen.textContent = 'Toggle fixture fullscreen';
    fullscreen.onclick = () => this.capabilityProps.browserFullscreen.setActive(!this.capabilityProps.browserFullscreen.active);
    this.append(fullscreen);
  }
});`;

const installedExperienceFixtures = EXPERIENCES.map(([id, label]) => ({
  id,
  version: "1.0.0",
  status: "active",
  readiness: "ready",
  legacy: false,
  manifest: {
    schemaVersion: 1,
    id,
    name: label,
    version: "1.0.0",
    engine: { min: "2.5.1", maxExclusive: "4.0.0" },
    kind: ["agent"],
    entrypoints: { client: "client.js" },
    contributions: { slots: ["home-browser-tab"], homeBrowserTab: { label } },
    files: [],
    permissions: ["ui"],
    restartRequired: true,
  },
}));

test.beforeEach(async ({ page }) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false }, "if-missing");
  await page.addInitScript((version) => {
    localStorage.removeItem("marinara-active-chat-id");
    localStorage.setItem("marinara:whats-new:seen-version", version);
    localStorage.removeItem("marinara:home:noodle-refresh-seen:v1");
  }, appVersion);
  // A Noodle refresh the user has not seen yet: its badge must survive the fold.
  await page.route("**/api/noodle/refresh-indicator", (route) =>
    route.fulfill({ json: { marker: "refresh-fixture:2026-10-26T09:00:00.000Z" } }),
  );
  await page.route("**/api/capability-packages/installed", (route) =>
    route.fulfill({
      json: installedExperienceFixtures,
    }),
  );
  await page.route(/\/api\/capability-packages\/(menu-[a-z]+|noodle)\/client\?/u, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: fixtureClient(new URL(route.request().url()).pathname.split("/")[3]!),
    }),
  );
});

async function tabRow(page: Page) {
  const tablist = page.getByRole("tablist", { name: "Home destinations" });
  const trigger = page.getByRole("button", { name: "Show all experiences" });
  const fit = await tablist.evaluate((list) => ({
    overflow: list.scrollWidth - list.clientWidth,
    triggerInside: Boolean(list.querySelector('[data-component="HomeBrowserHub.TabMenuTrigger"]')),
  }));
  return { tablist, trigger, ...fit };
}

const topBarHome = (page: Page) =>
  page.locator('[data-component="TopBar"]').getByRole("button", { name: "Home", exact: true });

test("settings search focuses the compact header preference and can enable it", async ({ page }) => {
  await seedUIState(page, { settingsTab: "general", compactAppHeader: false }, "merge");
  await page.goto("/");
  await clickTopbarPanel(page, "settings");
  const settingsSearch = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await settingsSearch.fill("Compact app header");
  await settingsSearch.press("Enter");
  const preference = page.getByRole("switch", { name: "Compact app header", exact: true });
  const row = page.locator("#settings-control-compact-app-header");
  await expect(row).toBeInViewport();
  await expect.poll(() => row.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(true);
  // Settings with help may focus that button first; the switch is its next keyboard stop.
  if (!(await preference.evaluate((el) => el === el.ownerDocument.activeElement))) await page.keyboard.press("Tab");
  await expect(preference).toBeFocused();
  await page.keyboard.press("Space");
  await expect(preference).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Close panel", exact: true }).click();
  await expect(page.locator('[data-component="TopBar"] img[src="/logo-splash.gif"]')).toBeVisible();
});

test("compact header keeps navigation in one row and hides experiences in editors and chats", async ({
  page,
  request,
}, testInfo) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 900, height: 800 });
  let characterId: string | undefined;
  let chatId: string | undefined;
  try {
    const character = await (
      await request.post("/api/characters", {
        data: { data: { name: `Compact editor ${testInfo.project.name}` } },
        failOnStatusCode: true,
      })
    ).json();
    characterId = character.id;
    const chat = await (
      await request.post("/api/chats", {
        data: { name: `Compact chat ${testInfo.project.name}`, mode: "roleplay", characterIds: [] },
        failOnStatusCode: true,
      })
    ).json();
    chatId = chat.id;
    await page.goto("/");
    const bar = page.locator('[data-component="TopBar"]');
    const professor = bar.getByRole("button", { name: "Professor", exact: true });
    const trigger = bar.getByRole("button", { name: "Show all experiences" });
    const logo = bar.locator('img[src="/logo-splash.gif"]');
    await expect(logo).toBeVisible();
    await expect(topBarHome(page)).toHaveAttribute("aria-pressed", "true");
    await expect(professor).toBeVisible();
    const head = professor.locator("img");
    await expect(head).toHaveAttribute("src", /^\/sprites\/mari\/basic\/pose-head\.webp\?/);
    await expect(head).toHaveJSProperty("naturalWidth", 128);
    await expect(head).toHaveCSS("width", await logo.evaluate((img) => getComputedStyle(img).width));
    await expect(page.locator('[data-component="HomeBrowserHub.Brand"]')).toHaveCount(0);
    await expect(trigger).toBeVisible();
    if (mobile) {
      const targets = await bar.getByRole("tab").evaluateAll((tabs) =>
        tabs.map((tab) => ({
          width: tab.getBoundingClientRect().width,
          height: tab.getBoundingClientRect().height,
        })),
      );
      for (const target of targets) {
        expect(target.width).toBeGreaterThanOrEqual(44);
        expect(target.height).toBeGreaterThanOrEqual(44);
      }
    }
    await trigger.click();
    await page
      .locator('[data-component="HomeBrowserHub.TabMenu"]')
      .getByRole("button", { name: "Garden", exact: true })
      .click();
    const garden = bar.getByRole("tab", { name: "Garden", exact: true });
    await expect(garden).toHaveAttribute("aria-selected", "true");
    await expect(topBarHome(page)).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("marinara-capability-menu-garden")).toBeVisible();
    const fit = await bar.evaluate((el) => ({
      overflow: el.scrollWidth - el.clientWidth,
      height: el.getBoundingClientRect().height,
      rowHeight: Number.parseFloat(getComputedStyle(document.documentElement).fontSize) * 3,
    }));
    expect(fit.overflow).toBeLessThanOrEqual(1);
    expect(fit.height).toBeLessThanOrEqual(fit.rowHeight);
    await page.screenshot({ path: testInfo.outputPath("compact-experience.png") });
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id);
    }, character.id);
    await expect(garden).toHaveCount(0);
    await expect(professor).toBeVisible();
    await topBarHome(page).click();
    await expect(topBarHome(page)).toHaveAttribute("aria-pressed", "true");
    await expect(trigger).toBeVisible();
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setActiveChatId(id);
    }, chat.id);
    await expect(bar.getByRole("tablist")).toHaveCount(0);
    await expect(professor).toBeVisible();
    await topBarHome(page).click();
    await expect(trigger).toBeVisible();
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentCatalog();
    });
    await expect(bar.getByRole("tablist")).toHaveCount(0);
    await expect(professor).toBeVisible();
    await expect(topBarHome(page)).toHaveAttribute("aria-pressed", "false");
    await topBarHome(page).click();
    await expect(trigger).toBeVisible();
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setCompactAppHeader(false);
    });
    await expect(bar.getByRole("tablist")).toHaveCount(0);
    await expect(page.locator('[data-component="HomeBrowserHub.Brand"]')).toBeVisible();
    await expect(page.locator(".mari-home-browser-tab-row")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("compact-disabled.png") });
  } finally {
    if (chatId) await request.delete(`/api/chats/${chatId}`);
    if (characterId) await request.delete(`/api/characters/${characterId}`);
  }
});

test("pulling the compact Professor button opens search without activating Professor", async ({ page }, testInfo) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto("/");
  const professor = page.locator('[data-component="TopBar.Professor"]');
  await expect(professor).toBeVisible();
  const box = (await professor.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  if (mobile) {
    const pointer = { pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, button: 0 };
    await professor.dispatchEvent("pointerdown", { ...pointer, clientY: y });
    for (let step = 1; step <= 20; step++) {
      await professor.dispatchEvent("pointermove", { ...pointer, clientY: y + step * 15 });
    }
    await professor.dispatchEvent("pointerup", { ...pointer, clientY: y + 300 });
    await professor.dispatchEvent("click");
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 300, { steps: 20 });
    await page.mouse.up();
  }
  await expect(page.locator('[data-component="GlobalOmnibar"]')).toBeVisible();
  await expect(page.locator('[data-component="GlobalOmnibar.Results"]')).toBeVisible();
  await expect(topBarHome(page)).toHaveAttribute("aria-pressed", "true");
});

test("a pull from a portaled experience tab keeps the active experience", async ({ page }, testInfo) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto("/");
  const bar = page.locator('[data-component="TopBar"]');
  let draggedTab = bar.getByRole("tab", { name: "Gacha Forge" });
  if (mobile) {
    await bar.getByRole("button", { name: "Show all experiences" }).click();
    await page
      .locator('[data-component="HomeBrowserHub.TabMenu"]')
      .getByRole("button", { name: "Garden", exact: true })
      .click();
    draggedTab = bar.getByRole("tab", { name: "Gacha Forge", exact: true });
  }
  await expect(draggedTab).toBeVisible();
  const box = (await draggedTab.boundingBox())!;
  const x = box.x + Math.min(box.width / 2, 20);
  const y = box.y + box.height / 2;
  if (mobile) {
    const pointer = { pointerId: 8, pointerType: "touch", isPrimary: true, clientX: x, button: 0 };
    await draggedTab.dispatchEvent("pointerdown", { ...pointer, clientY: y });
    for (let step = 1; step <= 20; step++) {
      await draggedTab.dispatchEvent("pointermove", { ...pointer, clientX: step > 1 ? 80 : x, clientY: y + step * 15 });
    }
    await draggedTab.dispatchEvent("pointerup", { ...pointer, clientX: 80, clientY: y + 300 });
    await draggedTab.dispatchEvent("click");
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 300, { steps: 20 });
    await page.mouse.up();
  }
  await expect(page.locator('[data-component="GlobalOmnibar.Results"]')).toBeVisible();
  await expect(topBarHome(page)).toHaveAttribute("aria-pressed", mobile ? "false" : "true");
  if (mobile) {
    await expect(bar.getByRole("tab", { name: "Garden", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(draggedTab).toHaveAttribute("aria-selected", "false");
  }
});

test("compact tabs measure again after leaving an experience fullscreen", async ({ page }, testInfo) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/");
  const bar = page.locator('[data-component="TopBar"]');
  const trigger = bar.getByRole("button", { name: "Show all experiences" });
  await trigger.click();
  await page
    .locator('[data-component="HomeBrowserHub.TabMenu"]')
    .getByRole("button", { name: "Garden", exact: true })
    .click();
  await page.getByRole("button", { name: "Toggle fixture fullscreen" }).click();
  await expect(bar).toBeHidden();
  await expect(page.getByRole("tabpanel", { name: "Garden", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Toggle fixture fullscreen" }).click();
  await expect(bar.getByRole("tab", { name: "Garden", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1920, height: 1000 });
  await expect(bar.getByRole("tab")).toHaveCount(EXPERIENCES.length);
  await expect(bar.getByRole("tab", { name: "Story Writer", exact: true })).toBeVisible();
});

test.describe("compact pulls with a touch-capable desktop", () => {
  test.use({ hasTouch: true });
  for (const target of ["search", "mari"] as const) {
    test(`compact mouse pulls work in the intermediate shell layout: ${target}`, async ({ page }, testInfo) => {
      test.skip(testInfo.project.name.includes("mobile"), "This case uses the mouse in the tablet-width shell.");
      await seedUIState(page, { compactAppHeader: true }, "merge");
      await page.setViewportSize({ width: 900, height: 800 });
      await page.goto("/");
      expect(
        await page.evaluate(async () => {
          const { isMobileShellViewport } = await import("/src/stores/ui.store.ts" as string);
          return isMobileShellViewport();
        }),
      ).toBe(true);
      const professor = page.locator('[data-component="TopBar.Professor"]');
      await expect(professor).toBeVisible();
      const box = (await professor.boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x, y + 20, { steps: 3 });
      await page.mouse.move(target === "mari" ? 700 : x, y + 300, { steps: 20 });
      expect(await page.evaluate(() => window.getSelection()?.toString() ?? "")).toBe("");
      await page.mouse.up();
      await expect(
        page.locator(`[data-component="GlobalOmnibar.${target === "mari" ? "Mari" : "Results"}"]`),
      ).toBeVisible();
    });
  }
});

test("compact tabs fill progressively, pins control visibility, and their popover stays above Home", async ({
  page,
}, testInfo) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 900, height: 800 });
  await page.goto("/");
  const bar = page.locator('[data-component="TopBar"]');
  const trigger = bar.getByRole("button", { name: "Show all experiences" });
  await expect(trigger).toBeVisible();
  const visibleCount = await bar.getByRole("tab").count();
  expect(visibleCount).toBeGreaterThan(0);
  expect(visibleCount).toBeLessThan(EXPERIENCES.length);
  const professor = (await bar.locator('[data-component="TopBar.Professor"]').boundingBox())!;
  const menuButton = (await trigger.boundingBox())!;
  expect(await trigger.evaluate((button) => button.nextElementSibling?.getAttribute("role"))).toBe("tablist");
  // On phones the contextual bookmarks button also sits beside Professor.
  expect(menuButton.x - professor.x - professor.width).toBeLessThan(mobile ? 70 : 20);
  await trigger.click();
  const menu = page.locator('[data-component="HomeBrowserHub.TabMenu"]');
  await expect(menu).toBeVisible();
  expect(
    await menu.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return (
        el.closest('[data-component="Popover"]') !== null &&
        el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + 20))
      );
    }),
  ).toBe(true);
  const pin = menu.getByRole("button", { name: "Pin Story Writer", exact: true });
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await page.setViewportSize({ width: 1920, height: 1000 });
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "false");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(bar.getByRole("tab", { name: "Story Writer", exact: true })).toHaveCount(0);
  await expect(bar.getByRole("tab")).toHaveCount(EXPERIENCES.length - 1);
  await trigger.click();
  await menu.getByRole("button", { name: "Story Writer", exact: true }).click();
  await expect(bar.getByRole("tab", { name: "Story Writer", exact: true })).toHaveAttribute("aria-selected", "true");
  await topBarHome(page).click();
  await expect(bar.getByRole("tab", { name: "Story Writer", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(bar.getByRole("tab", { name: "Story Writer", exact: true })).toHaveCount(0);
  await trigger.click();
  await pin.click();
  await expect(pin).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(bar.getByRole("tab")).toHaveCount(EXPERIENCES.length);
});

test("compact tab rows stay readable under a theme with light windows in a dark app", async ({ page }, testInfo) => {
  await seedUIState(page, { compactAppHeader: true, theme: "dark" }, "merge");
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 900, height: 800 });
  await page.goto("/");
  await page.addStyleTag({ content: ":root { --mari-window-bg: rgb(245 245 245); --mari-window-text: #111111; }" });
  await page.locator('[data-component="TopBar"]').getByRole("button", { name: "Show all experiences" }).click();
  const row = page
    .locator('[data-component="HomeBrowserHub.TabMenu"]')
    .getByRole("button", { name: "Story Writer", exact: true });
  await expect(row).toHaveCSS("color", "rgb(17, 17, 17)");
  // Nothing between the label and the light menu may paint more than a tint.
  const strongestPaint = await row.evaluate((button) => {
    let strongest = 0;
    for (let el: Element = button; !el.classList.contains("mari-menu"); el = el.parentElement!) {
      const [, alpha = "1"] = getComputedStyle(el).backgroundColor.match(/(?:\/|,[^,]+,[^,]+,)\s*([\d.]+)\)$/u) ?? [];
      strongest = Math.max(strongest, Number(alpha));
    }
    return strongest;
  });
  expect(strongestPaint).toBeLessThan(0.25);
  await expect
    .poll(() => row.evaluate((button) => button.closest(".mari-menu")!.getAnimations({ subtree: true }).length))
    .toBe(0);
  await page.screenshot({ path: testInfo.outputPath("compact-tab-rows-light-windows.png") });
});

test("compact app order can be dragged and adjusted by keyboard and survives reload", async ({ page }) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  await page.setViewportSize({ width: 900, height: 844 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Show all experiences" });
  await trigger.click();
  const menu = page.locator('[data-component="HomeBrowserHub.TabMenu"]');
  const handle = menu.getByRole("button", { name: "Reorder Story Writer", exact: true });
  const source = (await handle.boundingBox())!;
  const target = (await menu.locator('[data-touch-reorder-item="home-tab"]').first().boundingBox())!;
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + 2, { steps: 20 });
  await page.mouse.up();
  await expect(menu.locator('[data-touch-reorder-item="home-tab"]').first()).toContainText("Story Writer");
  await handle.focus();
  await handle.press("Alt+ArrowDown");
  await expect(menu.locator('[data-touch-reorder-item="home-tab"]').nth(1)).toContainText("Story Writer");
  await page.reload();
  await trigger.click();
  await expect(menu.locator('[data-touch-reorder-item="home-tab"]').nth(1)).toContainText("Story Writer");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1920, height: 1000 });
  await expect(page.locator('[data-component="TopBar"]').getByRole("tab").nth(1)).toHaveAccessibleName("Story Writer");
});

test("compact phone controls fit through the tablet breakpoint and dismiss covered menus", async ({ page }) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  await page.goto("/");
  const bar = page.locator('[data-component="TopBar"]');
  for (const width of [390, 640, 767, 768, 900]) {
    await page.setViewportSize({ width, height: 844 });
    const professor = bar.locator('[data-component="TopBar.Professor"]');
    await expect(professor).toBeVisible();
    await expect(professor.locator("span")).toBeVisible({ visible: width >= 768 });
    expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await professor.evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await bar.getByRole("button", { name: "Show all experiences" }).click();
  const menu = page.locator('[data-component="HomeBrowserHub.TabMenu"]');
  await expect(menu).toBeVisible();
  await clickTopbarPanel(page, "characters");
  await expect(menu).toHaveCount(0);
});

test("regular header keeps two apps visible at 1060px independently of compact pins", async ({ page }) => {
  await seedUIState(page, { compactAppHeader: false, hiddenHomeTabIds: EXPERIENCES.map(([id]) => id) }, "merge");
  await page.route("**/api/capability-packages/installed", (route) =>
    route.fulfill({ json: installedExperienceFixtures.slice(0, 2) }),
  );
  await page.setViewportSize({ width: 1060, height: 900 });
  await page.goto("/");
  const row = await tabRow(page);
  await expect(row.tablist.getByRole("tab")).toHaveCount(3);
  await expect(row.tablist.getByRole("tab", { name: "Professor", exact: true }).locator("img")).toHaveAttribute(
    "src",
    /^\/sprites\/mari\/basic\/pose-head\.webp\?/,
  );
  await expect(row.trigger).toHaveCount(0);
});

test("regular header uses its original group overflow and recovers after switching compact mode off", async ({
  page,
}, testInfo) => {
  await seedUIState(page, { compactAppHeader: false }, "merge");
  await page.setViewportSize({ width: 1060, height: 900 });
  await page.goto("/");
  const row = await tabRow(page);
  if (testInfo.project.name.includes("mobile")) {
    // At this width touch shells still use their narrow icon tabs.
    await expect(row.tablist.getByRole("tab")).toHaveCount(EXPERIENCES.length + 1);
    await expect(row.trigger).toHaveCount(0);
  } else {
    await expect(row.trigger).toBeVisible();
    await expect(row.tablist.getByRole("tab")).toHaveCount(0);
  }
  await page.setViewportSize({ width: 1920, height: 1000 });
  await expect(row.tablist.getByRole("tab")).toHaveCount(EXPERIENCES.length + 1);
  await clickTopbarPanel(page, "settings");
  const settingsSearch = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await settingsSearch.fill("Compact app header");
  await settingsSearch.press("Enter");
  const toggle = page.getByRole("switch", { name: "Compact app header", exact: true });
  await toggle.click();
  await expect(page.locator('[data-component="TopBar"] img[src="/logo-splash.gif"]')).toBeVisible();
  await toggle.click();
  await page.getByRole("button", { name: "Close panel", exact: true }).click();
  await expect(row.tablist.getByRole("tab")).toHaveCount(EXPERIENCES.length + 1);
  await expect(row.trigger).toHaveCount(0);
});

test("compact menu keyboard navigation scrolls the final pin into a short viewport", async ({ page }) => {
  await seedUIState(page, { compactAppHeader: true }, "merge");
  await page.setViewportSize({ width: 390, height: 260 });
  await page.goto("/");
  await page.getByRole("button", { name: "Show all experiences" }).click();
  const menu = page.locator('[data-component="HomeBrowserHub.TabMenu"]');
  await menu.getByRole("button", { name: "Gacha Forge", exact: true }).press("End");
  const last = menu.getByRole("button", { name: "Pin Story Writer", exact: true });
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport({ ratio: 1 });
  expect(await last.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThanOrEqual(260);
});

test("tabs that do not fit fold into a menu, and the open tab stays", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name.includes("mobile");
  // A phone held upright, or a narrow desktop window: the row cannot hold every tab.
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 900, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("tabpanel", { name: "Home" })).toBeVisible();

  // Measure only once the installed experiences have rendered and folded. Home has no tab (the top bar's
  // Home button is the way back), so the folded row on Home holds no tab at all.
  await expect(page.getByRole("button", { name: "Show all experiences" })).toBeVisible();
  let row = await tabRow(page);
  await expect(row.tablist.getByRole("tab")).toHaveCount(0);
  expect(row.overflow).toBeLessThanOrEqual(1);
  expect(row.triggerInside).toBe(false);
  await expect(row.trigger).toHaveAccessibleDescription("1 new timeline refresh");
  await page.screenshot({ path: testInfo.outputPath("01-folded-home.png") });

  await row.trigger.click();
  await expect(row.trigger).toHaveAttribute("aria-expanded", "true");
  const menu = page.locator('[data-component="HomeBrowserHub.TabMenu"]');
  await expect(menu.getByRole("button")).toContainText(["Professor", ...EXPERIENCES.map(([, label]) => label)]);
  await expect(menu.getByRole("button", { name: "Noodle 1 new timeline refresh" })).toBeVisible();
  await settled(menu);
  await page.screenshot({ path: testInfo.outputPath("02-menu-open.png") });

  await menu.getByRole("button", { name: "Story Writer", exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Story Writer", exact: true })).toHaveAttribute("aria-selected", "true");
  // The picked entry is gone with the menu; focus lands on the tab it opened, not on the page.
  await expect(page.getByRole("tab", { name: "Story Writer", exact: true })).toBeFocused();
  await expect(page.locator("marinara-capability-menu-story")).toBeVisible();
  // The open experience keeps its tab, so the row says where you are.
  row = await tabRow(page);
  await expect(row.tablist.getByRole("tab")).toHaveCount(1);
  await expect(row.tablist.getByRole("tab", { name: "Story Writer", exact: true })).toBeVisible();
  expect(row.overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath("03-story-writer-open.png") });

  await row.trigger.click();
  await expect(menu.getByRole("button", { name: "Story Writer", exact: true })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  await topBarHome(page).click();
  await expect(page.getByRole("tabpanel", { name: "Home" })).toBeVisible();
  await expect(row.tablist.getByRole("tab")).toHaveCount(0);

  // Home has no active tab. When the trigger disappears, move focus to the Home panel.
  await row.trigger.focus();
  await page.setViewportSize(mobile ? { width: 844, height: 390 } : { width: 1920, height: 1000 });
  await expect(row.trigger).toHaveCount(0);
  await expect(page.getByRole("tabpanel", { name: "Home" })).toBeFocused();
  await expect(row.tablist.getByRole("tab")).toHaveCount(1 + EXPERIENCES.length);
  row = await tabRow(page);
  expect(row.overflow).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath("04-all-tabs-fit.png") });

  // And folds again once the room is gone.
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 900, height: 800 });
  await expect(row.trigger).toBeVisible();
  await expect(row.tablist.getByRole("tab")).toHaveCount(0);
});

test("the tab menu opens under the tab row, alone, and keeps keyboard focus", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 900, height: 800 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Show all experiences" });
  const menu = page.locator('[data-component="HomeBrowserHub.TabMenu"]');
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAccessibleDescription("1 new timeline refresh");
  const refit = async () => {
    await page.evaluate(() => {
      document.fonts.dispatchEvent(new Event("loadingdone"));
    });
    await nextFrames(page);
  };

  // The entries follow their trigger in keyboard order, and the menu hangs right under the tab row
  // (on desktop, above the address and bookmark rows).
  await trigger.focus();
  // A font finishing between focus and Enter must not replace the button if the tabs still overflow.
  await refit();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await settled(menu);
  const rowBox = (await page.locator(".mari-home-browser-tab-row").boundingBox())!;
  const menuGap = (await menu.boundingBox())!.y - (rowBox.y + rowBox.height);
  expect(menuGap).toBeGreaterThanOrEqual(0);
  expect(menuGap).toBeLessThanOrEqual(10);
  expect(await trigger.evaluate((button) => button.nextElementSibling?.getAttribute("data-component"))).toBe(
    "HomeBrowserHub.TabMenu",
  );
  await menu.getByRole("button", { name: "Professor" }).focus();
  await refit();
  await expect(menu.getByRole("button", { name: "Professor" })).toBeFocused();
  await page.screenshot({ path: testInfo.outputPath("05-menu-under-row.png") });

  // Escape from an entry hands focus back to the trigger.
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // Picking an entry with the keyboard focuses the tab it opened.
  await page.keyboard.press("Enter");
  await menu.getByRole("button", { name: "Garden", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Garden", exact: true })).toHaveAttribute("aria-selected", "true");
  const garden = page.getByRole("tab", { name: "Garden", exact: true });
  await expect(garden).toBeFocused();

  // With an experience active, widening the row returns focus from the open menu to that tab.
  await trigger.focus();
  await page.keyboard.press("Enter");
  await menu.getByRole("button").first().focus();
  await expect(menu.getByRole("button").first()).toBeFocused();
  await page.setViewportSize(mobile ? { width: 844, height: 390 } : { width: 1920, height: 1000 });
  await expect(trigger).toHaveCount(0);
  await expect(menu).toHaveCount(0);
  await expect(garden).toBeFocused();

  if (mobile) {
    await page.setViewportSize({ width: 390, height: 844 });
    // A phone's Home has both header menus; opening one closes the other.
    await topBarHome(page).click();
    const bookmarksTrigger = page.getByRole("button", { name: "Open bookmarks", exact: true });
    const bookmarks = page.locator('[data-component="HomeBrowserHub.MobileBookmarksMenu"]');
    await bookmarksTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(bookmarks).toBeVisible();
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(menu).toBeVisible();
    await expect(bookmarks).toHaveCount(0);
    await bookmarksTrigger.focus();
    await page.keyboard.press("Enter");
    await expect(bookmarks).toBeVisible();
    await expect(menu).toHaveCount(0);
  }
});

test("Back from an editor returns to the Home tab you left; opening a chat starts Home fresh", async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "the desktop shell unmounts Home; phones keep it mounted");
  const character = await (
    await request.post("/api/characters", {
      data: { data: { name: `Back tab ${testInfo.project.name}` } },
      failOnStatusCode: true,
    })
  ).json();
  const chat = await (
    await request.post("/api/chats", {
      data: { name: `Back tab chat ${testInfo.project.name}`, mode: "roleplay", characterIds: [] },
      failOnStatusCode: true,
    })
  ).json();
  try {
    await page.setViewportSize({ width: 1920, height: 1000 });
    await page.goto("/");
    await page.getByRole("tab", { name: "Story Writer", exact: true }).click();
    await expect(page.getByRole("tab", { name: "Story Writer", exact: true })).toHaveAttribute("aria-selected", "true");

    // An editor opens over Home (the desktop shell unmounts Home underneath it).
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openCharacterDetail(id);
    }, character.id);
    await expect(page.getByRole("tab", { name: "Story Writer" })).toHaveCount(0);
    await page.getByRole("button", { name: "Back to Home" }).click();
    await expect(page.getByRole("tab", { name: "Story Writer", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("marinara-capability-menu-story")).toBeVisible();

    // Opening a chat resets Home to its first tab.
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setActiveChatId(id);
    }, chat.id);
    await expect(page.getByRole("tab", { name: "Story Writer" })).toHaveCount(0);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setActiveChatId(null);
    });
    await expect(page.getByRole("tabpanel", { name: "Home" })).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    await request.delete(`/api/characters/${character.id}`);
  }
});

// #9956: the top bar's Home button is the one way to Home. It leaves an open experience for Home's own page,
// the strip under it has no second Home, the pasta logo stands right under it, and a phone turned sideways keeps
// Chats with the panel icons instead of beside Home.
test("the top bar's Home is the only Home, with the logo under it and Chats with the panels", async ({
  page,
}, testInfo) => {
  const mobile = testInfo.project.name.includes("mobile");
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("tabpanel", { name: "Home" })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Home" })).toHaveCount(0);

  // An upright phone folds the tabs into the menu; a wide window shows them all.
  if (mobile) {
    await page.getByRole("button", { name: "Show all experiences" }).click();
    await page
      .locator('[data-component="HomeBrowserHub.TabMenu"]')
      .getByRole("button", { name: "Garden", exact: true })
      .click();
  } else {
    await page.getByRole("tab", { name: "Garden", exact: true }).click();
  }
  await expect(page.getByRole("tab", { name: "Garden", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("marinara-capability-menu-garden")).toBeVisible();
  await topBarHome(page).click();
  await expect(page.getByRole("tabpanel", { name: "Home" })).toBeVisible();
  await expect(page.locator('[data-component="HomeBrowserHub.HomePage"]')).toBeVisible();
  await expect(page.locator("marinara-capability-menu-garden")).toHaveCount(0);

  const logoOffset = () =>
    page.evaluate(() => {
      const home = document.querySelector('[data-component="TopBar"] [data-topbar-hover-key="home"]');
      const logo = document.querySelector('[data-component="HomeBrowserHub.AnimatedLogo"]');
      if (!home || !logo) return Number.NaN;
      const a = home.getBoundingClientRect();
      const b = logo.getBoundingClientRect();
      return Math.abs(a.left + a.width / 2 - (b.left + b.width / 2));
    });
  // Upright and sideways phones (a small one spreads the bar's buttons), or a wide and a narrow window.
  const sizes = mobile
    ? [
        { width: 390, height: 844 },
        { width: 667, height: 375 },
        { width: 852, height: 393 },
      ]
    : [
        { width: 1440, height: 900 },
        { width: 900, height: 800 },
      ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect.poll(logoOffset, { message: `logo under Home at ${size.width}px` }).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath(`home-logo-${size.width}.png`) });
    if (size.width < 640) continue;
    // Chats sits in the panel navigation, first of the panel buttons, not beside Home.
    const nav = page.getByRole("navigation", { name: "Panel navigation" });
    const chats = nav.getByRole("button", { name: "Chats", exact: true });
    await expect(chats).toBeVisible();
    const [chatsBox, charactersBox] = await Promise.all([
      chats.boundingBox(),
      nav.getByRole("button", { name: "Characters", exact: true }).boundingBox(),
    ]);
    expect(chatsBox!.x).toBeLessThan(charactersBox!.x);
    expect(charactersBox!.x - (chatsBox!.x + chatsBox!.width)).toBeLessThanOrEqual(8);
  }
});
