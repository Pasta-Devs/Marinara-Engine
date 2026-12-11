// In Conversation's bubble style, the user's bubbles and the characters' stop at the same width: the grouped
// reply's cap, 32rem on a computer and the row minus the avatar column on a phone.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const LONG = Array.from(
  { length: 12 },
  () => "A long message that should wrap well before the edge of the window.",
).join(" ");

let characterId = "";
let chatId = "";

test.beforeEach(async ({ request }) => {
  const character = await request.post("/api/characters", { data: { data: { name: "Emma", first_mes: "" } } });
  expect(character.ok()).toBeTruthy();
  characterId = (await character.json()).id;
  const chat = await request.post("/api/chats", {
    data: { name: "Bubble width", mode: "conversation", characterIds: [characterId] },
  });
  expect(chat.ok()).toBeTruthy();
  chatId = (await chat.json()).id;
  for (const [role, content] of [
    ["user", `Mine: ${LONG}`],
    ["assistant", `Hers: ${LONG}`],
  ] as const) {
    const message = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role, content, characterId: role === "assistant" ? characterId : null },
    });
    expect(message.ok()).toBeTruthy();
  }
});

test.afterEach(async ({ request }) => {
  if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
  if (characterId) await request.delete(`/api/characters/${characterId}`);
});

async function openChat(page: Page) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    conversationMessageStyle: "bubble",
  });
  await page.addInitScript(
    ({ id, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { id: chatId, appVersion: version },
  );
  await page.goto("/");
}

/** The width of a message's body column and of the row it sits in. */
async function measure(page: Page, role: "user" | "assistant") {
  const body = page.locator(`[data-message-role="${role}"] .mari-message-body`).first();
  await expect(body).toBeVisible();
  return body.evaluate((element) => ({
    body: element.getBoundingClientRect().width,
    row: element.parentElement!.getBoundingClientRect().width,
  }));
}

test("the user's bubbles and the characters' share one width cap", async ({ page, isMobile }, info) => {
  // Wide enough on a computer that an uncapped bubble would run far past 32rem.
  if (!isMobile) await page.setViewportSize({ width: 2000, height: 1000 });
  await openChat(page);
  const user = await measure(page, "user");
  const character = await measure(page, "assistant");

  const path = info.outputPath("bubble-width.png");
  await page.screenshot({ path, animations: "disabled" });
  await info.attach("bubble widths", { path, contentType: "image/png" });

  const rootFontSize = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  for (const { body, row } of [user, character]) {
    const cap = Math.min(32 * rootFontSize, row - 2.5 * rootFontSize);
    // The long text fills the bubble up to the cap, and not past it.
    expect(body).toBeLessThanOrEqual(cap + 1);
    expect(body).toBeGreaterThan(cap - 24);
  }
  expect(Math.abs(user.body - character.body)).toBeLessThanOrEqual(24);
});
