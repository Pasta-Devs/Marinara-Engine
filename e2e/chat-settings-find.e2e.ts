// #9955: Chat Settings search and Quick Access, on a computer and on phones.
// - Search lists settings with their section, the keyboard reaches and picks a result, and the pick opens the section
//   (even Advanced Parameters, which keeps its own open state), marks the setting and focuses its switch.
// - A setting hidden behind a switch that is off (Character recollections behind Advanced Memory Recall) lands on
//   that switch and says so. Escape clears the search and brings Quick Access back.
// - Pinned sections show as Quick Access chips in the order set with Edit, survive a reload, open their section,
//   and come off again. A chat of another mode shows only its own pins, and moving a chip there passes over the pins
//   it hides.
// - None of it changes a chat value.
// The search itself (ranking, the catalog) is covered in scripts/regressions/chat/chat-settings-find.regression.ts.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { drawerToggle, openChatSettings } from "./chat-settings-tools.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

async function createChat(request: APIRequestContext, mode: "roleplay" | "conversation", name: string) {
  const character = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
  expect(character.ok()).toBeTruthy();
  const characterId = ((await character.json()) as { id: string }).id;
  const chat = await request.post("/api/chats", { data: { name: `${name} chat`, mode, characterIds: [characterId] } });
  if (!chat.ok()) await request.delete(`/api/characters/${characterId}`);
  expect(chat.ok()).toBeTruthy();
  return { chatId: ((await chat.json()) as { id: string }).id, characterId };
}

type Fixture = Awaited<ReturnType<typeof createChat>>;

/** Deletes the fixtures that were created, so one that failed to create leaves none of the others behind. */
async function removeFixtures(request: APIRequestContext, fixtures: Array<Fixture | undefined>) {
  for (const fixture of fixtures) {
    if (!fixture) continue;
    await request.delete(`/api/chats/${fixture.chatId}`);
    await request.delete(`/api/characters/${fixture.characterId}`);
  }
}

async function readMetadata(request: APIRequestContext, chatId: string) {
  const response = await request.get(`/api/chats/${chatId}`);
  expect(response.ok()).toBeTruthy();
  const chat = (await response.json()) as { metadata: unknown };
  return typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : chat.metadata;
}

async function openChatAfterReload(page: Page, chatId: string, mode: "roleplay" | "conversation") {
  await page.evaluate((id) => localStorage.setItem("marinara-active-chat-id", id), chatId);
  await page.goto(`/?chat=${chatId}`);
  await expect(page.locator(`[data-chat-mode="${mode}"]`)).toBeVisible();
  await openChatSettings(page);
}

test("Chat Settings search opens settings, and Quick Access keeps pinned sections", async ({
  page,
  request,
}, testInfo) => {
  // Three reloads and two chat switches: more than the default budget on a loaded phone runner.
  test.slow();
  const suffix = testInfo.project.name;
  let roleplay: Fixture | undefined;
  let conversation: Fixture | undefined;
  try {
    roleplay = await createChat(request, "roleplay", `Find Ada ${suffix}`);
    // Save the Roleplay background before first paint so its automatic write cannot race the metadata snapshot.
    const background = await request.patch(`/api/chats/${roleplay.chatId}/metadata`, {
      data: { background: "Black.jpg" },
    });
    expect(background.ok(), await background.text()).toBeTruthy();
    conversation = await createChat(request, "conversation", `Find Bo ${suffix}`);
    await page.route("**/api/app-settings/ui", (route) =>
      route.fulfill({ json: route.request().method() === "GET" ? { value: "" } : { success: true } }),
    );
    await seedUIState(
      page,
      {
        hasCompletedOnboarding: true,
        sidebarOpen: false,
        rightPanelOpen: false,
        chatHelpSeenModes: ["conversation", "roleplay", "game"],
        // Merged, so the reload below keeps what the test pinned.
      },
      "merge",
    );
    await page.addInitScript(
      ({ chatId, version }) => {
        localStorage.setItem("marinara:whats-new:seen-version", version);
        if (!sessionStorage.getItem("find-fixture-seeded")) {
          sessionStorage.setItem("find-fixture-seeded", "1");
          localStorage.setItem("marinara-active-chat-id", chatId);
        }
      },
      { chatId: roleplay.chatId, version: APP_VERSION },
    );
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto("/");
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    const before = await readMetadata(request, roleplay.chatId);

    const settings = await openChatSettings(page);
    const find = settings.locator("[data-chat-settings-find]");
    const search = find.getByRole("searchbox", { name: "Search Chat Settings" });
    await expect(find.getByText("Pin a section with the pin beside its name to keep it here.")).toBeVisible();

    // A setting inside a section that keeps its own open state, reached with the keyboard.
    await search.fill("past reasoning");
    const results = find.getByRole("list", { name: "Settings found" });
    await expect(results.getByRole("button").first()).toContainText("Exclude Past Reasoning");
    await expect(results.getByRole("button").first()).toContainText("Advanced Parameters");
    await search.press("ArrowDown");
    await expect(results.getByRole("button").first()).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(search).toHaveValue("");
    const parameters = settings.locator('[data-chat-settings-section="advanced-parameters"]');
    await expect(drawerToggle(parameters)).toHaveAttribute("aria-expanded", "true");
    const pastReasoning = parameters.getByRole("switch", { name: "Exclude Past Reasoning" });
    await expect(pastReasoning).toBeFocused();
    await expect(parameters.locator("[data-chat-settings-found]")).toContainText("Exclude Past Reasoning");
    await expect(pastReasoning).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath("01-found-setting.png") });

    // A setting that is a field, not a switch: the keyboard lands in its field.
    await search.fill("model language");
    await search.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(
      settings.locator('[data-chat-settings-section="translation"] [data-chat-settings-found] input'),
    ).toBeFocused();
    // Fold it again: the Quick Access chip below opens it from closed.
    const translationToggle = drawerToggle(settings.locator('[data-chat-settings-section="translation"]'));
    await translationToggle.click();
    await expect(translationToggle).toHaveAttribute("aria-expanded", "false");

    // Character recollections sits behind Advanced Memory Recall, which is off: the jump lands on that switch.
    await search.fill("character recollections");
    const recollections = results.getByRole("button").first();
    await expect(recollections).toContainText("Character recollections");
    await expect(recollections).toContainText("Memory Recall");
    await recollections.click();
    const memory = settings.locator('[data-chat-settings-section="roleplay-memory-recall"]');
    await expect(drawerToggle(memory)).toHaveAttribute("aria-expanded", "true");
    await expect(memory.locator("[data-chat-settings-found]")).toContainText("Advanced Memory Recall");
    await expect(memory.getByRole("switch", { name: "Advanced Memory Recall" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await expect(page.getByText("Turn on Advanced Memory Recall to see Character recollections.")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("02-shown-by-switch.png") });

    // Nothing matches, then Escape clears the field and Quick Access is back.
    await search.fill("zzqx");
    await expect(find.getByText("No setting matches. Try another word.")).toBeVisible();
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await expect(find.getByText("Pin a section with the pin beside its name to keep it here.")).toBeVisible();

    // Pin two sections, reorder them, and keep them across a reload.
    const translation = settings.locator('[data-chat-settings-section="translation"]');
    await translation.getByRole("button", { name: "Pin Translation to Quick Access" }).click();
    await memory.getByRole("button", { name: "Pin Memory Recall to Quick Access" }).click();
    await expect(translation.getByRole("button", { name: "Remove Translation from Quick Access" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const quickAccess = find.getByRole("group", { name: "Quick Access" });
    const chips = quickAccess.locator("[data-quick-access]");
    await expect(chips).toHaveText(["Translation", "Memory Recall"]);
    await quickAccess.getByRole("button", { name: "Edit" }).click();
    await quickAccess.getByRole("button", { name: "Move Memory Recall earlier" }).click();
    await expect(chips).toHaveText(["Memory Recall", "Translation"]);
    await quickAccess.getByRole("button", { name: "Move Memory Recall later" }).click();
    await expect(chips).toHaveText(["Translation", "Memory Recall"]);
    // The keyboard stays on the moved chip: its other arrow, now that it is last.
    await expect(quickAccess.getByRole("button", { name: "Move Memory Recall earlier" })).toBeFocused();
    await quickAccess.getByRole("button", { name: "Done" }).click();
    await page.screenshot({ path: testInfo.outputPath("03-quick-access.png") });

    await page.reload();
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    await openChatSettings(page);
    await expect(chips).toHaveText(["Translation", "Memory Recall"]);
    await expect(drawerToggle(translation)).toHaveAttribute("aria-expanded", "false");
    await chips.filter({ hasText: "Translation" }).click();
    await expect(drawerToggle(translation)).toHaveAttribute("aria-expanded", "true");
    await expect(translation.locator(":scope > .mari-drawer__header")).toHaveAttribute("data-chat-settings-found", "");

    // A Conversation chat has its own Memory Recall section, so only the shared Translation pin shows there. Pinned
    // there, Lorebooks lands after Roleplay's Memory Recall; moving it earlier passes over that hidden pin.
    await openChatAfterReload(page, conversation.chatId, "conversation");
    await expect(chips).toHaveText(["Translation"]);
    const lorebooks = settings.locator('[data-chat-settings-section="lorebooks"]');
    await lorebooks.getByRole("button", { name: "Pin Lorebooks to Quick Access" }).click();
    await expect(chips).toHaveText(["Translation", "Lorebooks"]);
    await quickAccess.getByRole("button", { name: "Edit" }).click();
    await quickAccess.getByRole("button", { name: "Move Lorebooks earlier" }).click();
    await expect(chips).toHaveText(["Lorebooks", "Translation"]);
    await openChatAfterReload(page, roleplay.chatId, "roleplay");
    await expect(chips).toHaveText(["Lorebooks", "Memory Recall", "Translation"]);

    await quickAccess.getByRole("button", { name: "Edit" }).click();
    await quickAccess.getByRole("button", { name: "Remove Translation from Quick Access" }).click();
    await expect(chips).toHaveText(["Lorebooks", "Memory Recall"]);
    // Translation was last, so the keyboard moves to the chip before it.
    await expect(quickAccess.getByRole("button", { name: "Remove Memory Recall from Quick Access" })).toBeFocused();
    // Removing the rest leaves the hint in the row's place, and the keyboard in the search field.
    await page.keyboard.press("Enter");
    await expect(chips).toHaveText(["Lorebooks"]);
    await quickAccess.getByRole("button", { name: "Remove Lorebooks from Quick Access" }).click();
    await expect(find.getByText("Pin a section with the pin beside its name to keep it here.")).toBeVisible();
    await expect(search).toBeFocused();
    await expect(translation.getByRole("button", { name: "Pin Translation to Quick Access" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Searching, jumping and pinning left the chat as it was.
    expect(await readMetadata(request, roleplay.chatId)).toEqual(before);
    expect(pageErrors).toEqual([]);
  } finally {
    await removeFixtures(request, [roleplay, conversation]);
  }
});

// A chat control lives in its own window unless docked. Search finds it there: its window opens from the bubble and
// is marked, rather than the jump waiting on a section that never shows.
test("Chat Settings search opens a chat control that lives in its own window", async ({ page, request }, testInfo) => {
  const suffix = testInfo.project.name;
  let roleplay: Fixture | undefined;
  let partner: Fixture | undefined;
  try {
    roleplay = await createChat(request, "roleplay", `Find Cy ${suffix}`);
    partner = await createChat(request, "conversation", `Find Di ${suffix}`);
    const connect = await request.post(`/api/chats/${roleplay.chatId}/connect`, {
      data: { targetChatId: partner.chatId },
    });
    expect(connect.ok()).toBeTruthy();
    await page.route("**/api/app-settings/ui", (route) =>
      route.fulfill({ json: route.request().method() === "GET" ? { value: "" } : { success: true } }),
    );
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
    });
    await page.addInitScript(
      ({ chatId, version }) => {
        localStorage.setItem("marinara:whats-new:seen-version", version);
        localStorage.setItem("marinara-active-chat-id", chatId);
      },
      { chatId: roleplay.chatId, version: APP_VERSION },
    );
    await page.goto("/");
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    // The window, not the bubble it shrinks to (which carries the same attributes).
    const control = page.locator('.mari-window[data-window="control:connected-chat"]');
    await expect(control).toBeHidden();

    const settings = await openChatSettings(page);
    const search = settings.getByRole("searchbox", { name: "Search Chat Settings" });
    await search.fill("connected chat");
    await settings.locator('[data-chat-settings-result="control:connected-chat"]').click();
    await expect(control).toBeVisible();
    await expect(control).toHaveAttribute("data-chat-settings-found", "");
    await expect(control).toBeFocused();
    // A phone shows one sheet at a time: Chat Settings steps aside rather than covering the control's sheet.
    if (testInfo.project.name.includes("mobile")) await expect(settings).toBeHidden();
    else await expect(settings).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("04-control-window.png") });
  } finally {
    await removeFixtures(request, [roleplay, partner]);
  }
});
