// Message actions (#10502): a short pinned bar plus More, pins kept per chat mode and across reloads.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { DEFAULT_MESSAGE_ACTION_PINS } from "../packages/client/src/lib/message-action-pins.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;
const MESSAGE = "The lantern lights a quiet path.";

async function createChat(request: APIRequestContext, mode: "roleplay" | "conversation", content = MESSAGE) {
  const character = await request.post("/api/characters", { data: { data: { name: `Pins ${mode}` } } });
  expect(character.ok()).toBeTruthy();
  const characterId = ((await character.json()) as { id: string }).id;
  const chat = await request.post("/api/chats", {
    data: { name: `Message action pins ${mode}`, mode, characterIds: [characterId] },
  });
  expect(chat.ok()).toBeTruthy();
  const chatId = ((await chat.json()) as { id: string }).id;
  const remove = async () => {
    await request.delete(`/api/chats/${chatId}?force=true`);
    await request.delete(`/api/characters/${characterId}`);
  };
  try {
    expect(
      (
        await request.patch(`/api/chats/${chatId}/metadata`, {
          data: { enableAgents: false, conversationSetupComplete: true, roleplayDisplayStyle: "classic" },
        })
      ).ok(),
    ).toBeTruthy();
    const message = await request.post(`/api/chats/${chatId}/messages`, {
      data: {
        role: "assistant",
        characterId,
        content,
        extra: { thinking: "Saved reasoning for this response." },
      },
    });
    expect(message.ok()).toBeTruthy();
    return { chatId, messageId: ((await message.json()) as { id: string }).id, remove };
  } catch (error) {
    await remove();
    throw error;
  }
}

async function openChat(page: Page, chatId: string) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  // "if-missing": a reload keeps the pins the test changed instead of seeding the defaults again.
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
      showRoleplayThinkingInMessages: false,
      conversationMessageStyle: "classic",
      messageActionPins: DEFAULT_MESSAGE_ACTION_PINS,
    },
    "if-missing",
  );
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    { id: chatId, version: APP_VERSION },
  );
  await page.goto("/");
}

/** The message's bar, shown the way a person would: hover on desktop, a tap on a phone. */
async function revealBar(page: Page, messageId: string): Promise<Locator> {
  const row = page.locator(`[data-message-id="${messageId}"]`);
  await expect(row.getByText(MESSAGE, { exact: true })).toBeVisible();
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  const bar = row.locator(".mari-message-actions").first();
  if (await bar.evaluate((element) => getComputedStyle(element).opacity !== "1")) {
    await row.getByText(MESSAGE, { exact: true }).click();
  }
  await expect(bar.getByRole("button", { name: "More actions" })).toBeVisible();
  return bar;
}

/** Lets More finish fading in, so a screenshot shows it at full strength. */
async function settled(more: Locator) {
  await more.evaluate((element) =>
    Promise.all(
      element
        .closest("body")!
        .getAnimations({ subtree: true })
        // An endless animation (a spinner, the accent pulse) never finishes.
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}

async function barLabels(bar: Locator) {
  return bar.evaluate((element) =>
    [...element.querySelectorAll(":scope > button, :scope > * > button")]
      .filter((button) => !button.closest("[role='dialog']"))
      .map((button) => button.getAttribute("aria-label")),
  );
}

// Roleplay's default pins this message shows, before Delete.
const DEFAULTS = ["Copy", "Edit", "Regenerate", "Peek prompt", "View model thoughts", "Branch from here"];

test("Roleplay: the default bar, pin and reorder from More, and a reload keeps them", async ({ page, request }) => {
  test.setTimeout(120_000);
  const fixture = await createChat(request, "roleplay");
  try {
    await openChat(page, fixture.chatId);
    let bar = await revealBar(page, fixture.messageId);
    expect(await barLabels(bar)).toEqual([...DEFAULTS, "Delete", "More actions"]);

    await bar.getByRole("button", { name: "More actions" }).click();
    const more = page.getByRole("dialog", { name: "More actions" });
    await expect(more).toBeInViewport({ ratio: 1 });
    // Every action is listed with its name; the pinned ones first.
    await expect(more.locator("[data-message-action-pinned] [data-message-action-id]")).toHaveCount(
      DEFAULTS.length + 1,
    );
    await expect(more.getByRole("button", { name: "Translate", exact: true })).toBeVisible();
    await expect(more.getByRole("button", { name: "View model thoughts" })).toBeVisible();
    await settled(more);
    await page.screenshot({ path: test.info().outputPath("more-default.png") });

    // Pin Translate: it joins the bar at the end, then Alt+Up moves it before Delete.
    // More takes focus when it opens, and a pin keeps it once its row moves to the other section.
    await expect(more.locator("button").first()).toBeFocused();
    await more.getByRole("button", { name: "Keep Translate on the bar" }).click();
    const translatePin = more.getByRole("button", { name: "Move Translate to More" });
    await expect(translatePin).toHaveAttribute("aria-pressed", "true");
    await expect(translatePin).toBeFocused();
    const grip = more.getByRole("button", { name: "Reorder Translate" });
    await grip.focus();
    await grip.press("Alt+ArrowUp");
    expect(await barLabels(bar)).toEqual([...DEFAULTS, "Translate", "Delete", "More actions"]);
    // Unpin Delete: it goes back to More.
    await more.getByRole("button", { name: "Move Delete to More" }).click();
    expect(await barLabels(bar)).toEqual([...DEFAULTS, "Translate", "More actions"]);
    await settled(more);
    await page.screenshot({ path: test.info().outputPath("more-arranged.png") });

    // A row that opens a popup keeps More open, and working in that popup doesn't close More.
    await more.getByRole("button", { name: "Bookmark, pin or note", exact: true }).click();
    const marks = page.getByRole("dialog", { name: "Bookmark, pin or note", exact: true });
    await marks.getByRole("textbox", { name: "Private note", exact: true }).click();
    await expect(more).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(marks).toBeHidden();
    await expect(more).toBeVisible();

    // Alt+Down keeps focus on the grip it moved.
    await grip.focus();
    await grip.press("Alt+ArrowUp");
    expect(await barLabels(bar)).toEqual([...DEFAULTS.slice(0, -1), "Translate", "Branch from here", "More actions"]);
    await grip.press("Alt+ArrowDown");
    await expect(grip).toBeFocused();
    expect(await barLabels(bar)).toEqual([...DEFAULTS, "Translate", "More actions"]);

    // A row acts like the icon: Model thoughts opens its window and More closes.
    await more.getByRole("button", { name: "View model thoughts" }).click();
    await expect(more).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Model Thoughts" })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.reload();
    bar = await revealBar(page, fixture.messageId);
    expect(await barLabels(bar)).toEqual([...DEFAULTS, "Translate", "More actions"]);
  } finally {
    await fixture.remove();
  }
});

test("Conversation keeps its own pins", async ({ page, request }) => {
  test.setTimeout(120_000);
  const fixture = await createChat(request, "conversation");
  try {
    await openChat(page, fixture.chatId);
    const bar = await revealBar(page, fixture.messageId);
    const labels = await barLabels(bar);
    expect(labels).toContain("Reply");
    expect(labels).toContain("Copy");
    expect(labels).toContain("Edit");
    expect(labels).toContain("View model thoughts");
    expect(labels).not.toContain("Delete");
    expect(labels.at(-1)).toBe("More actions");
    await bar.getByRole("button", { name: "More actions" }).click();
    const more = page.getByRole("dialog", { name: "More actions" });
    await expect(more.getByRole("button", { name: "Delete", exact: true })).toBeVisible();
    await settled(more);
    await page.screenshot({ path: test.info().outputPath("conversation-more.png") });
  } finally {
    await fixture.remove();
  }
});

test("A Conversation reply that starts with its speaker's name keeps React on the bar", async ({ page, request }) => {
  test.setTimeout(120_000);
  // The name prefix makes this a grouped reply with one speaker, which used to move React into the name row.
  const fixture = await createChat(request, "conversation", `Pins conversation: ${MESSAGE}`);
  try {
    await openChat(page, fixture.chatId);
    const bar = await revealBar(page, fixture.messageId);
    expect(await barLabels(bar)).toContain("Add reaction");
    await expect(
      page.locator(`[data-message-id="${fixture.messageId}"]`).getByRole("button", { name: "Add reaction" }),
    ).toHaveCount(1);
  } finally {
    await fixture.remove();
  }
});
