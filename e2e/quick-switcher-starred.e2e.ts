// #10468: the Quick Switcher's Starred list has one order across accounts, set with a grip (mouse, touch, Alt+arrows),
// one header line, reopens where it was left, and its left list follows Group by. The Main model sits on a NanoGPT
// Model that is not the account's star anchor: the old arrows wrote their order there, so nothing moved.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { openJobsPage } from "./connections-panel.js";
import { nextFrames } from "./settle.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const shots = ".tmp/quick-switcher-starred";

const nanoStars = ["glm-5", "deepseek-v4", "gemma-31b"];
const rows = (folders: boolean) => [
  // The star anchor: NanoGPT's oldest chat Model.
  {
    id: "nano-anchor",
    name: "GLM 5",
    model: "glm-5",
    provider: "nanogpt",
    accountId: "nano",
    createdAt: "2026-01-01T00:00:00.000Z",
    isDefault: false,
    pinnedModels: nanoStars,
    folderId: folders ? "work" : null,
  },
  // Main runs here, on a newer Model of the same account.
  {
    id: "nano-main",
    name: "DeepSeek V4",
    model: "deepseek-v4",
    provider: "nanogpt",
    accountId: "nano",
    createdAt: "2026-02-01T00:00:00.000Z",
    isDefault: true,
    pinnedModels: nanoStars,
    folderId: folders ? "work" : null,
  },
  {
    id: "claude-opus",
    name: "Claude Opus",
    model: "claude-opus-5-5",
    provider: "anthropic",
    accountId: "claude",
    createdAt: "2026-01-15T00:00:00.000Z",
    isDefault: false,
    pinnedModels: ["claude-opus-5-5"],
    folderId: null,
  },
];

const starredTitles = (dialog: Locator) =>
  dialog
    .locator('[data-switcher-section="starred"] [data-switcher-entry]')
    .evaluateAll((items) => items.map((item) => item.getAttribute("data-switcher-model")));

/** Drags a grip by mouse, or by touch on a touch project, to just above `target`. */
async function dragGrip(page: Page, grip: Locator, target: Locator, touch: boolean) {
  // A phone keeps the Now row and the footer in view (#10473), so the last row can sit clipped under the footer.
  await grip.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const from = (await grip.boundingBox())!;
  const to = (await target.boundingBox())!;
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const end = { x: start.x, y: to.y + 4 };
  const steps = 8;
  if (!touch) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (let step = 1; step <= steps; step++) {
      await page.mouse.move(start.x, start.y + ((end.y - start.y) * step) / steps);
    }
    await page.mouse.up();
    return;
  }
  // Playwright has no touch drag; Chromium's protocol sends real touch events.
  const cdp = await page.context().newCDPSession(page);
  const point = (y: number) => [{ x: start.x, y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(start.y) });
  for (let step = 1; step <= steps; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: point(start.y + ((end.y - start.y) * step) / steps),
    });
    // A drag's pace: one move every 30 ms.
    await page.waitForTimeout(30);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("Starred orders across accounts by drag, reopens where it was left, and follows Group by (#10468)", async ({
  page,
}, info) => {
  test.skip(info.project.name === "mobile-webkit", "touch drag goes through Chromium's protocol");
  const touch = info.project.name === "mobile-chromium";
  const phone = touch;
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const writes: string[] = [];
  let folders = false;
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/app-settings/feature-model-connections", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/connection-folders", (route) =>
    route.fulfill({
      json: folders ? [{ id: "work", name: "Work", color: null, parentId: null, sortOrder: 0 }] : [],
    }),
  );
  await page.route("**/api/connections", (route) => route.fulfill({ json: rows(folders) }));
  // No reorder writes a Connection any more; any write to a starred Model is a failure. (The app posts other things,
  // like the local context refresh.)
  const starredModel = /\/api\/connections\/(nano-anchor|nano-main|claude-opus)(\/|$)/;
  await page.route("**/api/connections/**", async (route) => {
    if (route.request().method() === "GET" || !starredModel.test(route.request().url())) return route.fallback();
    writes.push(`${route.request().method()} ${route.request().url()}`);
    await route.fulfill({ json: {} });
  });
  await page.route("**/api/connection-accounts", (route) =>
    route.fulfill({
      json: [
        { id: "nano", name: "NanoGPT", provider: "nanogpt", state: "ok", enabled: true, modelCount: 2 },
        { id: "claude", name: "Claude", provider: "anthropic", state: "ok", enabled: true, modelCount: 1 },
      ],
    }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "connections",
    connectionsCollapsed: [],
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  const panel = page.locator("[data-connections-panel]").filter({ visible: true });
  await openJobsPage(page);
  const agents = panel.locator('[data-defaults-tile="agents"]');
  const dialog = page.getByRole("dialog");
  const back = dialog.locator("[data-switcher-back]");
  // The button, not Escape: a phone's Escape steps back from a pane first, and the picker then reopens on the accounts.
  const close = async () => {
    await dialog.getByRole("button", { name: /^Close/ }).click();
    await expect(dialog).toBeHidden();
  };

  await agents.click();
  await waitForPickerWindow(dialog);
  const starred = dialog.locator('[data-switcher-section="starred"]').first();
  await expect(starred.locator("[data-switcher-entry]")).toHaveCount(4);
  // Before: each account's stars form a block (accounts in the panel's order), in pinnedModels order.
  expect(await starredTitles(dialog)).toEqual(["claude-opus-5-5", ...nanoStars]);
  // One header line: the pane title holds Edit order; the list has no second "Starred" heading.
  await expect(dialog.locator("[data-switcher-edit-order]")).toHaveCount(1);
  await expect(starred.getByText("Starred", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: `${shots}/starred-${info.project.name}.png` });

  await dialog.locator("[data-switcher-edit-order]").click();
  const grips = starred.locator("[data-switcher-order-grip]");
  await expect(grips).toHaveCount(4);
  await page.screenshot({ path: `${shots}/edit-order-${info.project.name}.png` });

  const row = (model: string) => starred.locator(`[data-switcher-model="${model}"]`).first();
  const grip = (model: string) => starred.locator(`[data-switcher-order-grip="${model}"]`);
  // A model of the account that holds Main, the case the arrows never moved: Gemma above GLM.
  await dragGrip(page, grip("gemma-31b"), row("glm-5"), touch);
  await expect.poll(() => starredTitles(dialog)).toEqual(["claude-opus-5-5", "gemma-31b", "glm-5", "deepseek-v4"]);
  // Across accounts: Claude into the middle of the NanoGPT models.
  await dragGrip(page, grip("claude-opus-5-5"), row("deepseek-v4"), touch);
  await expect.poll(() => starredTitles(dialog)).toEqual(["gemma-31b", "glm-5", "claude-opus-5-5", "deepseek-v4"]);
  // The keyboard path: Alt+Up moves the focused grip's model one place.
  await grip("claude-opus-5-5").focus();
  await page.keyboard.press("Alt+ArrowUp");
  await expect.poll(() => starredTitles(dialog)).toEqual(["gemma-31b", "claude-opus-5-5", "glm-5", "deepseek-v4"]);
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: `${shots}/reordered-${info.project.name}.png` });
  const saved = await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    return useUIStore.getState().starredModelOrder as string[];
  });
  expect(saved).toEqual(["nano\ngemma-31b", "claude\nclaude-opus-5-5", "nano\nglm-5", "nano\ndeepseek-v4"]);
  expect(writes).toEqual([]);

  // The account pane lists its stars in the same order.
  if (phone) await back.click();
  await dialog.locator('[data-switcher-pane="nano"]').click();
  const accountStarred = dialog.locator('[data-switcher-pane-models="nano"] [data-switcher-section="starred"]');
  await expect
    .poll(() =>
      accountStarred
        .locator("[data-switcher-entry]")
        .evaluateAll((items) => items.map((item) => item.getAttribute("data-switcher-model"))),
    )
    .toEqual(["gemma-31b", "glm-5", "deepseek-v4"]);
  await close();

  // Reopens on the pane it was left on.
  await agents.click();
  await expect(dialog.locator('[data-switcher-pane-models="nano"]')).toBeVisible();
  if (phone) {
    // Escape steps back to the accounts after a press on one too, which hides the pressed row and its focus.
    await waitForPickerWindow(dialog);
    await back.click();
    await dialog.locator('[data-switcher-pane="nano"]').click();
    await expect(back).toBeVisible();
    await nextFrames(page);
    await page.keyboard.press("Escape");
    await expect(back).toBeHidden();
    await expect(dialog.locator("[data-switcher-accounts]")).toBeVisible();
    await dialog.locator('[data-switcher-pane="nano"]').click();
  }
  await close();

  // Group by folder: the account sits under its folder and the Accounts list goes.
  folders = true;
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.setState({ connectionsGroupBy: "folder" });
    const { queryClient } = await import("/src/lib/query-client.ts" as string);
    await queryClient.invalidateQueries();
  });
  await agents.click();
  await waitForPickerWindow(dialog);
  if (phone) await back.click();
  const left = dialog.locator("[data-switcher-accounts]");
  await expect(left.locator('[data-switcher-section="accounts"]')).toHaveCount(0);
  const order = await left
    .locator('[data-switcher-section="folders"] [data-switcher-pane]')
    .evaluateAll((items) => items.map((item) => item.getAttribute("data-switcher-pane")));
  expect(order).toEqual(["folder:work", "nano", "folder:none", "claude"]);
  await page.screenshot({ path: `${shots}/by-folder-${info.project.name}.png` });
  await close();
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test("a long Starred list on a phone scrolls while a grip is dragged past its edge (#10468)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile-chromium", "phone touch drag through Chromium's protocol");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const many = Array.from({ length: 16 }, (_, i) => `model-${String(i).padStart(2, "0")}`);
  const first = many[0]!;
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/app-settings/feature-model-connections", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/connection-folders", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/connections", (route) =>
    route.fulfill({
      json: [
        {
          id: "nano-anchor",
          name: "Model 00",
          model: many[0],
          provider: "nanogpt",
          accountId: "nano",
          createdAt: "2026-01-01T00:00:00.000Z",
          isDefault: true,
          pinnedModels: many,
        },
      ],
    }),
  );
  await page.route("**/api/connection-accounts", (route) =>
    route.fulfill({
      json: [{ id: "nano", name: "NanoGPT", provider: "nanogpt", state: "ok", enabled: true, modelCount: 1 }],
    }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "connections",
    connectionsCollapsed: [],
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  await openJobsPage(page);
  await page
    .locator("[data-connections-panel]")
    .filter({ visible: true })
    .locator('[data-defaults-tile="agents"]')
    .click();
  const dialog = page.getByRole("dialog");
  const starred = dialog.locator('[data-switcher-section="starred"]').first();
  await expect(starred.locator("[data-switcher-entry]")).toHaveCount(16);
  await waitForPickerWindow(dialog);
  await dialog.locator("[data-switcher-edit-order]").click();
  // The list's scroll box: the Starred section's nearest scrolling ancestor.
  const scrollState = () =>
    starred.evaluate((section) => {
      let element: HTMLElement | null = section.parentElement;
      while (element && getComputedStyle(element).overflowY !== "auto") element = element.parentElement;
      const rect = element!.getBoundingClientRect();
      return { bottom: rect.bottom, top: element!.scrollTop, scrolls: element!.scrollHeight > element!.clientHeight };
    });
  const start = await scrollState();
  // The point of the test: the list is longer than the sheet shows.
  expect(start.scrolls).toBe(true);
  const box = { y: 0, height: start.bottom };
  const grip = (await starred.locator(`[data-switcher-order-grip="${many[0]}"]`).boundingBox())!;
  const x = grip.x + grip.width / 2;
  const startY = grip.y + grip.height / 2;
  const edgeY = box.y + box.height - 6;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: startY, id: 1 }] });
  for (let step = 1; step <= 10; step++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: startY + ((edgeY - startY) * step) / 10, id: 1 }],
    });
    // A drag's pace: one move every 30 ms.
    await page.waitForTimeout(30);
  }
  // Hold at the bottom edge for a fixed time: the list scrolls under the finger.
  for (let tick = 0; tick < 25; tick++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y: edgeY + (tick % 2), id: 1 }],
    });
    await page.waitForTimeout(40);
  }
  const held = await scrollState();
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
  await expect(dialog).toBeVisible();
  // Holding at the edge scrolled the list.
  expect(held.top).toBeGreaterThan(start.top);
  const order = await starred
    .locator("[data-switcher-entry]")
    .evaluateAll((items) => items.map((item) => item.getAttribute("data-switcher-model")));
  // The dragged model went well below where it started, past the rows that showed at first.
  expect(order.indexOf(first)).toBeGreaterThan(6);
  expect(order.filter((model) => model !== first)).toEqual(many.slice(1));
  await page.screenshot({ path: `${shots}/long-list-after-drag-${info.project.name}.png` });
  expect(errors).toEqual([]);
});
