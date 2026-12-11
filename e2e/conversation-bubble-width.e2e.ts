// Conversation's bubble cap and message box width (#10554). With both settings off, the Bubbles layout's user
// bubbles, a character's and a multi-speaker reply stop at the same cap: 32rem on a computer and the row minus the
// avatar column on a phone. A theme can set the cap through --mari-conversation-bubble-max-width. On a computer, Custom
// bubble width sets it as a share of the chat pane and Custom message box width narrows and centers the message box;
// phones keep both widths.
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { pickPersistedUIState } from "../packages/client/src/stores/ui.store.js";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

type Settings = Partial<ReturnType<typeof pickPersistedUIState>>;
type PublicUiHost = { __MARINARA_HOST__?: { stores: { ui: { setState: (next: Settings) => void } } } };

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const LONG = Array.from(
  { length: 12 },
  () => "A long message that should wrap well before the edge of the window.",
).join(" ");

let characterIds: string[] = [];
let chatId = "";
let groupedId = "";

test.beforeEach(async ({ request }) => {
  characterIds = [];
  for (const name of ["Emma", "Liam"]) {
    const character = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
    expect(character.ok()).toBeTruthy();
    characterIds.push((await character.json()).id);
  }
  const chat = await request.post("/api/chats", {
    data: { name: "Bubble width", mode: "conversation", characterIds },
  });
  expect(chat.ok()).toBeTruthy();
  chatId = (await chat.json()).id;
  for (const [role, content] of [
    ["user", `Mine. ${LONG}`],
    ["assistant", `Hers. ${LONG}`],
    // Two speakers in one reply: the grouped layout, with its own capped column per speaker.
    ["assistant", `Emma: ${LONG}\nLiam: ${LONG}`],
  ] as const) {
    const message = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role, content, characterId: role === "assistant" ? characterIds[0] : null },
    });
    expect(message.ok()).toBeTruthy();
    groupedId = (await message.json()).id;
  }
});

test.afterEach(async ({ request }) => {
  if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
  for (const id of characterIds) await request.delete(`/api/characters/${id}`);
});

async function openChat(page: Page, settings: Settings = {}) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    conversationMessageStyle: "bubble",
    ...settings,
  });
  await page.addInitScript(
    ({ id, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { id: chatId, appVersion: version },
  );
  await page.goto("/");
  await expect(page.locator(`[data-message-id="${groupedId}"]`).first()).toBeVisible();
}

/** Change settings in the running app through the Engine's public UI store. */
async function setUi(page: Page, values: Settings) {
  await page.evaluate(async (next) => {
    const { ensureMarinaraHost } = await import("/src/lib/marinara-host.ts" as string);
    await ensureMarinaraHost();
    const store = (globalThis as PublicUiHost).__MARINARA_HOST__?.stores.ui;
    if (!store) throw new Error("The Engine's public UI store is unavailable.");
    store.setState(next);
  }, values);
}

/**
 * Each capped column (the user's bubble, a character's bubble, the first speaker of the grouped reply) with the row
 * it sits in, the chat pane that `cqw` measures, and the message box beside the Conversation root.
 */
async function measure(page: Page) {
  await expect(page.locator('[data-message-role="user"] .mari-message-body').first()).toBeVisible();
  // Bubbles shows the two-speaker reply as one capped column per speaker (Linear shows plain rows).
  await expect(page.locator(`[data-message-id="${groupedId}"] .mari-conversation-bubble-cap`)).toHaveCount(2);
  return page.evaluate((grouped) => {
    const widths = (element: Element) => ({
      width: element.getBoundingClientRect().width,
      row: element.parentElement!.getBoundingClientRect().width,
    });
    const root = document.querySelector('[data-chat-mode="conversation"]')!;
    let container: Element | null = root;
    while (container && getComputedStyle(container).containerType === "normal") container = container.parentElement;
    const box = (element: Element) => {
      const { left, right, width } = element.getBoundingClientRect();
      return { left, right, width };
    };
    return {
      columns: [
        widths(document.querySelector('[data-message-role="user"] .mari-message-body')!),
        widths(document.querySelector('[data-message-role="assistant"] .mari-message-body')!),
        widths(document.querySelector(`[data-message-id="${grouped}"] .mari-conversation-bubble-cap`)!),
      ],
      pane: container!.getBoundingClientRect().width,
      root: box(root),
      messageBox: box(root.querySelector(":scope > .mari-chat-input")!),
      composer: box(root.querySelector("[data-chat-composer]")!),
    };
  }, groupedId);
}

/** The long text fills each column up to `cap(row)`, and not past it. */
function expectCapped(columns: { width: number; row: number }[], cap: (row: number) => number) {
  for (const { width, row } of columns) {
    expect(width).toBeLessThanOrEqual(cap(row) + 1);
    expect(width).toBeGreaterThan(cap(row) - 24);
  }
}

/** A screenshot attached to the test report, for the PR. */
async function shot(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`);
  await page.screenshot({ path, animations: "disabled" });
  await info.attach(name, { path, contentType: "image/png" });
}

async function rem(page: Page) {
  return page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
}

test("with Custom bubble width off, every bubble shares one cap", async ({ page, isMobile }, info) => {
  // Wide enough on a computer that an uncapped bubble would run far past 32rem.
  if (!isMobile) await page.setViewportSize({ width: 2000, height: 1000 });
  await openChat(page);
  const { columns, root, messageBox } = await measure(page);

  await shot(page, info, isMobile ? "bubbles-off-phone" : "bubbles-off");

  const r = await rem(page);
  expectCapped(columns, (row) => Math.min(32 * r, row - 2.5 * r));
  // Custom message box width is off too: the box spans the Conversation view.
  expect(Math.abs(messageBox.width - root.width)).toBeLessThanOrEqual(1);
});

test("a theme can set the bubble cap through a CSS variable", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 2000, height: 1000 });
  await openChat(page);
  await page.addStyleTag({ content: ":root { --mari-conversation-bubble-max-width: 15rem; }" });
  const r = await rem(page);
  await expect(async () => expectCapped((await measure(page)).columns, () => 15 * r)).toPass();
});

test("Custom bubble width sets the cap as a share of the chat pane on wide screens", async ({
  page,
  isMobile,
}, info) => {
  if (isMobile) {
    // A phone keeps the row minus the avatar column, even at the narrowest setting.
    await openChat(page, { conversationBubbleWidthPercent: 40 });
    const r = await rem(page);
    expectCapped((await measure(page)).columns, (row) => Math.min(32 * r, row - 2.5 * r));
    return;
  }
  await page.setViewportSize({ width: 2000, height: 1000 });
  await openChat(page);
  await clickTopbarPanel(page, "settings");
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await page
    .getByRole("group", { name: "Appearance by chat mode", exact: true })
    .getByRole("button", { name: "Conversation", exact: true })
    .click();
  await page.getByText("Custom bubble width", { exact: true }).scrollIntoViewIfNeeded();
  await expect(page.getByRole("switch", { name: "Custom bubble width", exact: true })).not.toBeChecked();
  await page.getByText("Custom bubble width", { exact: true }).click();
  const slider = page.getByRole("slider", { name: "Bubble width", exact: true });
  await expect(slider).toHaveAttribute("min", "40");
  await expect(slider).toHaveAttribute("max", "100");
  await expect(slider).toHaveValue("75");
  await slider.press("End");
  await expect(slider).toHaveValue("100");
  await page.getByText("Custom message box width", { exact: true }).click();
  const boxSlider = page.getByRole("slider", { name: "Message box width", exact: true });
  await expect(boxSlider).toHaveValue("75");
  await boxSlider.scrollIntoViewIfNeeded();
  await shot(page, info, "settings-controls");
  await clickTopbarPanel(page, "settings");
  await shot(page, info, "bubbles-100-message-box-75");

  const r = await rem(page);
  // At 100% the bubbles fill the row beside the avatar again, as before the 32rem cap, and the slider beats a theme.
  await page.addStyleTag({ content: ":root { --mari-conversation-bubble-max-width: 15rem; }" });
  await expect(async () => expectCapped((await measure(page)).columns, (row) => row - 2.5 * r)).toPass();
  await setUi(page, { conversationBubbleWidthPercent: 50 });
  await expect(async () => {
    const { columns, pane } = await measure(page);
    expectCapped(columns, (row) => Math.min(0.5 * pane, row - 2.5 * r));
  }).toPass();
});

test("Custom message box width narrows and centers the message box on wide screens", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 1600, height: 1000 });
  await openChat(page, { conversationMessageBoxWidthPercent: 60 });
  await expect(async () => {
    const { root, messageBox, composer } = await measure(page);
    if (isMobile) {
      // A phone keeps the full width.
      expect(Math.abs(messageBox.width - root.width)).toBeLessThanOrEqual(1);
      return;
    }
    expect(Math.abs(messageBox.width - 0.6 * root.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(messageBox.left - root.left - (root.right - messageBox.right))).toBeLessThanOrEqual(1);
    // The text field narrows with the box and stays inside it.
    expect(composer.left).toBeGreaterThanOrEqual(messageBox.left);
    expect(composer.right).toBeLessThanOrEqual(messageBox.right);
  }).toPass();
  if (isMobile) return;

  // A narrow window with Chats open: 40% would leave the text field no room, so the box stops at 30rem.
  await page.setViewportSize({ width: 1024, height: 900 });
  await setUi(page, { sidebarOpen: true, conversationMessageBoxWidthPercent: 40 });
  const r = await rem(page);
  await expect(async () => {
    const { root, messageBox, composer } = await measure(page);
    expect(0.4 * root.width).toBeLessThan(30 * r);
    expect(Math.abs(messageBox.width - Math.min(root.width, 30 * r))).toBeLessThanOrEqual(1);
    expect(Math.abs(messageBox.left - root.left - (root.right - messageBox.right))).toBeLessThanOrEqual(1);
    expect(composer.width).toBeGreaterThan(10 * r);
  }).toPass();
});

// PR screenshots: both themes, Linear and Bubbles, with the message box narrowed. Not assertions.
for (const theme of ["dark", "light"] as const)
  for (const style of ["classic", "bubble"] as const)
    test(`screenshot · message box at 70% · ${style} · ${theme}`, async ({ page, isMobile }, info) => {
      test.skip(isMobile, "The settings change nothing on a phone");
      await page.setViewportSize({ width: 1600, height: 900 });
      await openChat(page, { theme, conversationMessageStyle: style, conversationMessageBoxWidthPercent: 70 });
      await expect(page.locator("[data-chat-composer]")).toBeVisible();
      await shot(page, info, `message-box-70-${style}-${theme}`);
    });
