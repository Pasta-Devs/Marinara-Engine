// A chat-styled popover that scrolls keeps its outline on its own edge (#10650). With "Apply preset colors" on, the
// outline is a layer drawn over the panel; drawn on the scrolling panel itself, it scrolled with the list and left a
// rounded line across the rows (the message More menu on a phone).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;
const MESSAGE = "The lantern lights a quiet path.";
/** A loud outline, so a stray line shows in the pixels. */
const OUTLINE = "#ff00ff";

async function openChat(page: Page, chatId: string) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    showRoleplayThinkingInMessages: false,
    theme: "dark",
    chatWidgetApplyColors: true,
  });
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    { id: chatId, version: APP_VERSION },
  );
  // Short enough that both menus scroll.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 520 });
  await page.goto("/");
  await expect(page.locator("textarea[data-chat-composer]")).toBeVisible({ timeout: 30_000 });
  await page.evaluate(async (outline) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    const ui = useUIStore.getState();
    ui.setChatWidgetPreset("default");
    ui.setChatWidgetBorderColor(outline);
  }, OUTLINE);
  await expect(page.locator("html")).toHaveAttribute("data-chat-widget-apply-colors", "true");
}

/**
 * Waits out the open animation, then scrolls the list by half the panel's height: less than one panel, as on Ylli's
 * phone, where a layer that scrolls with the list still crosses it.
 */
async function scrollPart(panel: Locator) {
  const sizes = await panel.evaluate(async (element) => {
    await Promise.all(
      element
        .getAnimations({ subtree: true })
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    // The scroller is the panel, or (once fixed) a box inside it.
    const scroller = [element, ...element.querySelectorAll<HTMLElement>("*")].find(
      (node) => /auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight,
    );
    if (scroller) scroller.scrollTop = Math.round(element.clientHeight / 2);
    return { scrolls: !!scroller, top: scroller?.scrollTop ?? 0 };
  });
  // Without overflow the test would pass on a list that never scrolls.
  expect(sizes.scrolls).toBe(true);
  expect(sizes.top).toBeGreaterThan(30);
  await panel.page().waitForTimeout(100);
}

/**
 * Where the outline color runs across the panel: `stray` lists rows inside it (its edges left out), and `bottomEdge`
 * says whether the bottom edge has one. Fixed, the outline sits on the edge and nowhere inside.
 */
async function outlineRows(panel: Locator) {
  const png = (await panel.screenshot({ animations: "disabled" })).toString("base64");
  return panel.page().evaluate(async (data) => {
    const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data: pixels, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const edge = Math.ceil(height * 0.04) + 4;
    const lit = (y: number) => {
      let hits = 0;
      for (let x = 0; x < width; x++) {
        const at = (y * width + x) * 4;
        if (pixels[at]! > 180 && pixels[at + 1]! < 90 && pixels[at + 2]! > 180) hits++;
      }
      return hits > width * 0.5;
    };
    const stray: number[] = [];
    for (let y = edge; y < height - edge; y++) if (lit(y)) stray.push(y);
    let bottomEdge = false;
    for (let y = height - edge; y < height; y++) bottomEdge ||= lit(y);
    return { stray, bottomEdge };
  }, png);
}

/** The outline layer is still drawn, as tall as the panel's visible box. */
async function expectOutlineLayer(panel: Locator) {
  const layer = await panel.evaluate((element) => {
    const before = getComputedStyle(element, "::before");
    return { content: before.content, height: Number.parseFloat(before.height), box: element.clientHeight };
  });
  expect(layer.content).not.toBe("none");
  expect(Math.abs(layer.height - layer.box)).toBeLessThanOrEqual(1);
}

test.describe("a scrolling chat popover keeps its outline on its edge", () => {
  let characterId = "";
  let chatId = "";
  let messageId = "";

  test.beforeEach(async ({ request }) => {
    const character = await request.post("/api/characters", { data: { data: { name: "Outline", first_mes: "" } } });
    expect(character.ok()).toBeTruthy();
    characterId = ((await character.json()) as { id: string }).id;
    const chat = await request.post("/api/chats", {
      data: { name: "Popover outline", mode: "roleplay", characterIds: [characterId] },
    });
    expect(chat.ok()).toBeTruthy();
    chatId = ((await chat.json()) as { id: string }).id;
    expect(
      (
        await request.patch(`/api/chats/${chatId}/metadata`, {
          data: { enableAgents: false, conversationSetupComplete: true, roleplayDisplayStyle: "classic" },
        })
      ).ok(),
    ).toBeTruthy();
    const message = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", characterId, content: MESSAGE, extra: { thinking: "Saved reasoning." } },
    });
    expect(message.ok()).toBeTruthy();
    messageId = ((await message.json()) as { id: string }).id;
  });

  test.afterEach(async ({ request }) => {
    if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
    if (characterId) await request.delete(`/api/characters/${characterId}`);
  });

  test("message More menu", async ({ page }, info) => {
    await openChat(page, chatId);
    const row = page.locator(`[data-message-id="${messageId}"]`);
    await expect(row.getByText(MESSAGE, { exact: true })).toBeVisible();
    await row.scrollIntoViewIfNeeded();
    await row.hover();
    const bar = row.locator(".mari-message-actions").first();
    if (await bar.evaluate((element) => getComputedStyle(element).opacity !== "1")) {
      await row.getByText(MESSAGE, { exact: true }).click();
    }
    await bar.getByRole("button", { name: "More actions" }).click();
    const panel = page.getByRole("dialog", { name: "More actions" });
    await expect(panel).toBeVisible();
    await scrollPart(panel);
    await page.screenshot({ path: info.outputPath("more-scrolled.png") });
    expect(await outlineRows(panel)).toEqual({ stray: [], bottomEdge: true });
    await expectOutlineLayer(panel);
  });

  test("composer + menu", async ({ page }, info) => {
    test.skip(info.project.name.startsWith("mobile"), "A phone gets the bottom sheet, not the popover.");
    await openChat(page, chatId);
    await page.getByRole("button", { name: "Attach and more", exact: true }).click();
    const menu = page.getByRole("menu", { name: "Attach and more", exact: true });
    await expect(menu).toBeVisible();
    const panel = page.locator('[data-component="Popover"]').filter({ has: menu }).locator(":scope > *");
    await scrollPart(panel);
    await page.screenshot({ path: info.outputPath("composer-menu-scrolled.png") });
    expect(await outlineRows(panel)).toEqual({ stray: [], bottomEdge: true });
    await expectOutlineLayer(panel);
  });
});
