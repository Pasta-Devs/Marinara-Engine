import { expect, test, type APIRequestContext, type Page, type Request as PlaywrightRequest } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForSidebar } from "./topbar-navigation.js";
import { chooseCharacter, waitForPickerWindow } from "./character-picker.js";
import { seedUIState } from "./ui-state-fixture.js";

test.use({ actionTimeout: 10000 });

const readMetadata = (chat: any) => (typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : chat.metadata);
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
async function fixture(request: APIRequestContext, mode: "conversation" | "roleplay" | "game", name = "Dottore") {
  const character = await (await request.post("/api/characters", { data: { data: { name, first_mes: "" } } })).json();
  const chat = await (
    await request.post("/api/chats", { data: { name: "The experiment", mode, characterIds: [character.id] } })
  ).json();
  const message = await (
    await request.post(`/api/chats/${chat.id}/messages`, {
      data: {
        role: "assistant",
        characterId: character.id,
        content: "A quiet laboratory. Keep this selected phrase in mind.",
      },
    })
  ).json();
  return {
    chat,
    character,
    message,
    cleanup: async () => {
      await request.delete(`/api/chats/${chat.id}`);
      await request.delete(`/api/characters/${character.id}`);
    },
  };
}
async function open(page: Page, chatId: string, state = {}, waitForComposer = true) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
      appAccentPulseMode: false,
      showQuickReplyPostOnly: true,
      showQuickRepliesMenu: true,
      ...state,
    },
    "if-missing",
  );
  await page.addInitScript(
    ({ chatId, version }) => {
      localStorage.setItem("marinara-active-chat-id", chatId);
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    { chatId, version },
  );
  await page.goto("/");
  if (waitForComposer) await expect(page.locator("textarea[data-chat-composer]")).toBeVisible();
}
test("mobile character reordering keeps Settings still and restores scrolling", async ({
  page,
  request,
  isMobile,
  browserName,
}) => {
  test.skip(!isMobile || browserName !== "chromium", "Uses native Chromium touch input.");
  const data = await fixture(request, "roleplay");
  const cards = [data.character];
  try {
    for (const name of ["Narrator", "Mari", "Collei"]) {
      cards.push(await (await request.post("/api/characters", { data: { data: { name, first_mes: "" } } })).json());
    }
    await request.patch(`/api/chats/${data.chat.id}`, { data: { characterIds: cards.map((card) => card.id) } });
    await open(page, data.chat.id);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const section = page.locator('[data-chat-settings-section="roleplay-characters"]');
    const header = section.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    // 5e6cec22c0 dropped the grip: a long press anywhere on the row picks it up, as in the other sidebar lists.
    const rows = section.locator('[data-drag-kind="chat-settings-character"]');
    const preview = page.locator('body > [data-drag-kind="chat-settings-character"][aria-hidden="true"]');
    const handle = rows.first().locator("[data-drag-surface]");
    await handle.scrollIntoViewIfNeeded();
    const scroller = page.locator(".mari-chat-settings-drawer .overflow-y-auto").first();
    await rows.first().evaluate((el) => el.scrollIntoView({ block: "center" }));
    const startScroll = await scroller.evaluate((el) => el.scrollTop);
    const source = (await handle.boundingBox())!;
    const target = (await rows.nth(1).boundingBox())!;
    const x = source.x + source.width / 2;
    const y = source.y + source.height / 2;
    const endY = target.y + target.height - 4;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await expect(preview).toBeVisible();
    // One move straight to the lower half: on the way, the shared hook's insertion gap opens above the next row and
    // pushes it down under a gliding finger, which would drop the row back where it was.
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: endY }] });
    await expect(rows.nth(1)).toHaveAttribute("data-drag-insert", "after");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect
      .poll(async () => (await (await request.get(`/api/chats/${data.chat.id}`)).json()).characterIds)
      .toEqual([cards[1].id, cards[0].id, cards[2].id, cards[3].id]);
    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(startScroll);
    const edgeHandle = rows.first().locator("[data-drag-surface]");
    await scroller.evaluate((el) => {
      const row = el.querySelector('[data-drag-kind="chat-settings-character"]')!;
      el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - 16;
    });
    const edgeScroll = await scroller.evaluate((el) => el.scrollTop);
    const edge = (await edgeHandle.boundingBox())!;
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: edge.x + edge.width / 2, y: edge.y + edge.height / 2 }],
    });
    await expect(preview).toBeVisible();
    // A fixed wait: the held drag must not scroll Settings in this time.
    await page.waitForTimeout(200);
    expect(
      await scroller.evaluate((el) => el.scrollTop),
      "Active drag near the panel edge must not scroll Settings",
    ).toBe(edgeScroll);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
    await expect(preview).toHaveCount(0);
    const rect = (await scroller.boundingBox())!;
    const sx = rect.x + rect.width - 12;
    const sy = rect.y + rect.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: sx, y: sy }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: sx, y: sy - i * 12 }] });
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(edgeScroll + 20);
    await cdp.detach();
  } finally {
    await data.cleanup();
    for (const card of cards.slice(1)) await request.delete(`/api/characters/${card.id}`);
  }
});

for (const [mode, style] of [
  ["conversation", "classic"],
  ["conversation", "bubble"],
] as const) {
  test(`${mode} ${style}: reply selection, cancellation, post-only persistence and compact actions`, async ({
    page,
    request,
    isMobile,
  }, info) => {
    const data = await fixture(request, mode);
    try {
      await open(page, data.chat.id, { conversationMessageStyle: style });
      const row = page.locator(`[data-message-id="${data.message.id}"]`).first();
      if (isMobile) await row.getByText(/A quiet laboratory/).click();
      else await row.hover();
      const reply = row.getByRole("button", { name: "Reply", exact: true });
      if (mode === "conversation" && !isMobile) {
        await page.mouse.move(0, 0);
        await row.focus();
        for (let step = 0; step < 8; step++) {
          await page.keyboard.press("Tab");
          if (await reply.evaluate((button) => button === document.activeElement)) break;
        }
        await expect(reply).toBeFocused();
      }
      await reply.click();
      await expect(page.locator("[data-message-reply]")).toContainText("A quiet laboratory");
      await page.getByRole("button", { name: "Cancel reply", exact: true }).click();
      await expect(page.locator("[data-message-reply]")).toHaveCount(0);
      for (const fromElement of [true, false]) {
        if (!isMobile) await row.hover();
        await row.evaluate((element, fromElement) => {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const text = walker.currentNode.textContent ?? "";
            const index = text.indexOf("selected phrase");
            if (index < 0) continue;
            const range = document.createRange();
            range.setStart(fromElement ? element : walker.currentNode, fromElement ? 0 : index);
            range.setEnd(walker.currentNode, index + "selected phrase".length);
            window.getSelection()?.removeAllRanges();
            window.getSelection()?.addRange(range);
            break;
          }
        }, fromElement);
        await reply.click();
        await expect(page.locator("[data-message-reply]")).toContainText("selected phrase");
        await expect(page.locator("[data-message-reply]")).not.toContainText("in mind");
        if (fromElement) await page.getByRole("button", { name: "Cancel reply", exact: true }).click();
        else await expect(page.locator("[data-message-reply]")).not.toContainText("A quiet laboratory");
      }
      await page.locator("textarea[data-chat-composer]").fill("I remember.");
      if (isMobile && mode === "conversation") {
        await page.getByRole("button", { name: "Emoji, GIFs, stickers & tools", exact: true }).click();
        await page.getByRole("tab", { name: "Tools", exact: true }).click();
      }
      const quick = page.getByRole("button", { name: "Quick replies", exact: true });
      if (await quick.isVisible()) {
        await quick.click();
        await page.getByRole("menuitem", { name: /Post only/ }).click();
      } else await page.getByRole("button", { name: /^Post only/ }).click();
      await expect(page.getByRole("button", { name: "Cancel reply", exact: true })).toHaveCount(0);
      await expect
        .poll(async () => {
          const messages = await (await request.get(`/api/chats/${data.chat.id}/messages`)).json();
          return messages.find((item: any) => item.role === "user")?.content;
        })
        .toBe("I remember.");
      await page.reload();
      const quote = page.locator("[data-message-reply]");
      await expect(quote).toContainText("selected phrase");
      await expect(quote).toContainText("Dottore");
      await row.hover();
      if (!isMobile) {
        await expect(row.locator(".mari-message-actions")).toHaveCSS("opacity", "1");
        const positions = await row.locator(".mari-message-actions > button").evaluateAll((buttons) =>
          buttons.slice(0, 3).map((button) => {
            const b = button.getBoundingClientRect();
            return { x: b.x, width: b.width };
          }),
        );
        expect(positions.length).toBeGreaterThan(1);
        expect(positions[1]!.x - positions[0]!.x).toBeLessThan(positions[0]!.width + 25);
      }
      await page.screenshot({ path: info.outputPath(`${mode}-${style}-reply.png`), fullPage: true });
      await info.attach("Reply preview and action spacing", {
        path: info.outputPath(`${mode}-${style}-reply.png`),
        contentType: "image/png",
      });
    } finally {
      await data.cleanup();
    }
  });
}

test("Roleplay omits Reply from message actions and keeps the restored DM control in Connected Chats", async ({
  page,
  request,
  isMobile,
}) => {
  const data = await fixture(request, "roleplay");
  try {
    await open(page, data.chat.id);
    const row = page.locator(`[data-message-id="${data.message.id}"]`).first();
    if (isMobile) await row.getByText(/A quiet laboratory/).click();
    else await row.hover();
    await expect(row.getByRole("button", { name: "Reply", exact: true })).toHaveCount(0);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const connected = page.locator('[data-chat-settings-section="roleplay-connected-chats"]');
    const header = connected.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const toggle = connected.getByRole("switch", { name: /^Allow character DMs/ });
    const label = connected.locator(`label[for="${await toggle.getAttribute("id")}"]`).first();
    await expect(toggle).not.toBeChecked();
    await label.click();
    await expect(toggle).toBeChecked();
    await expect
      .poll(
        async () =>
          readMetadata(await (await request.get(`/api/chats/${data.chat.id}`)).json()).roleplayCommandToggles.dm,
      )
      .toBe(true);
    await label.click();
    await expect(toggle).not.toBeChecked();
    await expect
      .poll(
        async () =>
          readMetadata(await (await request.get(`/api/chats/${data.chat.id}`)).json()).roleplayCommandToggles.dm,
      )
      .toBe(false);
    expect(readMetadata(await (await request.get(`/api/chats/${data.chat.id}`)).json()).roleplayCommandsEnabled).toBe(
      true,
    );
  } finally {
    await data.cleanup();
  }
});

test("Roleplay streaming applies matching regex immediately and keeps incomplete fragments @desktop-only", async ({
  page,
  request,
}) => {
  const data = await fixture(request, "roleplay");
  const regex = await (
    await request.post("/api/regex-scripts", {
      data: {
        name: "Streaming cleanup",
        findRegex: "\\[secret:[^\\]]*\\]",
        replaceString: "",
        placement: ["ai_output"],
        targetCharacterIds: [data.character.id],
      },
    })
  ).json();
  try {
    await request.patch(`/api/chats/${data.chat.id}/metadata`, { data: { scopedRegexMode: "exclusive" } });
    await open(page, data.chat.id);
    const stream = async (text: string) =>
      page.evaluate(
        async ({ text, chatId, characterId }) => {
          const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
          const store = useChatStore.getState();
          store.setStreamingCharacterId(characterId);
          store.setStreamBuffer(text, chatId);
          store.setStreaming(true, chatId);
        },
        { text, chatId: data.chat.id, characterId: data.character.id },
      );
    const row = page.locator('[data-message-id="__streaming__"]');
    await stream("Visible [secret:partial");
    await expect(row).toContainText("[secret:partial");
    await stream("Visible [secret:partial] remains.");
    await expect(row).toContainText("Visible");
    await expect(row).toContainText("remains.");
    await expect(row).not.toContainText("secret:");
  } finally {
    await request.delete(`/api/regex-scripts/${regex.id}`);
    await data.cleanup();
  }
});

test("4K maximum display and chat font keep the composer and scrolling usable", async ({
  page,
  request,
  isMobile,
}, info) => {
  test.skip(isMobile, "4K desktop viewport proof");
  const data = await fixture(request, "roleplay");
  try {
    await page.setViewportSize({ width: 3840, height: 2160 });
    for (let i = 0; i < 16; i++)
      await request.post(`/api/chats/${data.chat.id}/messages`, {
        data: {
          role: i % 2 ? "assistant" : "user",
          characterId: i % 2 ? data.character.id : null,
          content: `Experiment ${i}. A longer message keeps the transcript scrollable at large text sizes.`,
        },
      });
    await open(page, data.chat.id, { fontSize: 34, chatFontSize: 72 });
    await expect.poll(() => page.locator("html").evaluate((el) => getComputedStyle(el).fontSize)).toBe("34px");
    const input = page.locator("textarea[data-chat-composer]");
    await input.fill("Still within reach.");
    await expect(input).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    const scrollable = page.locator("[data-message-id]").last();
    await scrollable.scrollIntoViewIfNeeded();
    await expect(input).toBeInViewport();
    await page.screenshot({ path: info.outputPath("4k-maximum-size.png") });
    await info.attach("4K maximum sizes", { path: info.outputPath("4k-maximum-size.png"), contentType: "image/png" });
  } finally {
    await data.cleanup();
  }
});

test("Game setup offers library cards in both the GM and party pickers @desktop-only", async ({
  page,
  request,
}, info) => {
  // A name of its own: the pickers list the whole library, which may hold another spec's leftover Dottore.
  const name = `Dottore ${Date.now()}`;
  const data = await fixture(request, "game", name);
  try {
    // A new game deliberately starts with no active party.
    expect((await request.patch(`/api/chats/${data.chat.id}`, { data: { characterIds: [] } })).ok()).toBeTruthy();
    await open(page, data.chat.id, {}, false);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: /Character GM/ }).click();
    // #8763: the GM and party fields are CharacterSelect pickers over the whole library.
    const wizard = page.locator('[data-component="GameSetupWizard"]');
    const party = wizard.getByRole("button", { name: "Choose a character", exact: true });
    await chooseCharacter(page, party, "Characters", name);
    await expect(wizard.getByText("Party Members (1 selected)", { exact: true })).toBeVisible();
    const gm = wizard.getByText("GM Character", { exact: true }).locator("..").getByRole("button");
    await chooseCharacter(page, gm, "Characters", name);
    await expect(gm).toContainText(name);
    await expect(page.getByText("No characters found.", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("game-library-pickers.png") });
  } finally {
    await data.cleanup();
  }
});

test("Character-sheet resolution migrates once and remains independent after a saved edit", async ({
  page,
  request,
}, info) => {
  const data = await fixture(request, "conversation");
  try {
    await page.route("**/api/capability-packages/installed", (route) =>
      route.fulfill({
        json: [
          {
            id: "illustrator",
            version: "1.0.0",
            status: "active",
            readiness: "ready",
            manifest: {
              schemaVersion: 1,
              id: "illustrator",
              name: "Illustrator",
              version: "1.0.0",
              engine: { min: "2.0.0", maxExclusive: "3.0.0" },
              kind: ["agent"],
              entrypoints: { agents: "agents.json" },
              permissions: ["agent-runtime"],
              files: [],
            },
          },
        ],
      }),
    );
    await open(page, data.chat.id, { imageBackgroundWidth: 1536, imageBackgroundHeight: 1024 });
    await page.addInitScript(() => {
      if (sessionStorage.getItem("sheet-migration-seeded")) return;
      const old = JSON.parse(localStorage.getItem("marinara-engine-ui")!);
      old.version = 99;
      delete old.state.imageCharacterSheetWidth;
      delete old.state.imageCharacterSheetHeight;
      localStorage.setItem("marinara-engine-ui", JSON.stringify(old));
      // A v99 Engine never saved the host-only copy, which would otherwise win over an older blob.
      localStorage.removeItem("marinara-engine-ui:host");
      sessionStorage.setItem("sheet-migration-seeded", "true");
    });
    await page.reload();
    const openImageSettings = async () => {
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        const ui = useUIStore.getState();
        ui.openRightPanel("settings");
        ui.setSettingsTab("generations");
        ui.setSettingsTargetControlId("image-character-sheet-size");
      });
      await waitForSidebar(page);
    };
    await openImageSettings();
    const sheets = page.locator("#settings-control-image-character-sheet-size input");
    await expect(sheets.nth(0)).toHaveValue("1536");
    await expect(sheets.nth(1)).toHaveValue("1024");
    // Click before filling so edits start in the viewport after the Settings focus jump.
    await sheets.nth(0).click();
    await sheets.nth(0).fill("768");
    await expect(sheets.nth(0)).toHaveValue("768");
    await sheets.nth(1).click();
    await sheets.nth(1).fill("1152");
    await expect(sheets.nth(1)).toHaveValue("1152");
    await sheets.nth(1).blur();
    const backgrounds = page.locator("#settings-control-image-background-size input");
    await expect(backgrounds.nth(0)).toHaveValue("1536");
    await expect(backgrounds.nth(1)).toHaveValue("1024");
    await backgrounds.nth(0).click();
    await backgrounds.nth(0).fill("2048");
    await expect(backgrounds.nth(0)).toHaveValue("2048");
    await backgrounds.nth(0).blur();
    await page.reload();
    await openImageSettings();
    await expect(sheets.nth(0)).toHaveValue("768");
    await expect(sheets.nth(1)).toHaveValue("1152");
    await expect(backgrounds.nth(0)).toHaveValue("2048");
    await sheets.nth(0).scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("independent-character-sheet-size.png") });
    const saved = await page.evaluate(async () => {
      const { pickSyncedSettings, useUIStore } = await import("/src/stores/ui.store.ts" as string);
      const state = pickSyncedSettings(useUIStore.getState());
      return [state.imageCharacterSheetWidth, state.imageCharacterSheetHeight, state.imageBackgroundWidth];
    });
    expect(saved).toEqual([768, 1152, 2048]);
  } finally {
    await data.cleanup();
  }
});

test("Conversation Help explains the Reply action", async ({ page, request, isMobile }) => {
  const data = await fixture(request, "conversation");
  try {
    await open(page, data.chat.id);
    await page.evaluate(async () => {
      const { requestChatHelp } = await import("/src/lib/chat-help-events.ts" as string);
      requestChatHelp("conversation");
    });
    const messagesHelp = page.getByRole("button", { name: /^Messages: Read the chat/ });
    if (isMobile) await messagesHelp.click();
    else await messagesHelp.hover();
    await expect(page.getByText("Reply to this message or a selected passage.", { exact: true })).toBeVisible();
  } finally {
    await data.cleanup();
  }
});

for (const mode of ["roleplay", "conversation"] as const) {
  test(`${mode}: native text selection pauses automatic scrolling and touch shortcuts`, async ({
    page,
    request,
    isMobile,
  }, info) => {
    const data = await fixture(request, mode);
    const landingChat = await (
      await request.post("/api/chats", {
        data: { name: "Before opening selected history", mode, characterIds: [] },
      })
    ).json();
    try {
      for (let index = 0; index < 8; index++) {
        const response = await request.post(`/api/chats/${data.chat.id}/messages`, {
          data: {
            role: "assistant",
            characterId: data.character.id,
            content: `Selection history ${index}. ${"A quiet laboratory. ".repeat(12)}`,
          },
        });
        expect(response.ok()).toBeTruthy();
      }
      await open(page, landingChat.id, {
        editMessageOnDoubleClick: true,
        intuitiveSwipeNavigation: true,
        streamingSpeed: 100,
      });
      // An existing browser selection must delay, rather than consume, the
      // incoming chat's one-time initial scroll to its latest message.
      await page.evaluate(async (chatId) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        const marker = document.createElement("span");
        marker.id = "native-selection-fixture";
        marker.style.position = "fixed";
        marker.textContent = "Selection while opening chat";
        document.body.append(marker);
        const range = document.createRange();
        range.selectNodeContents(marker);
        document.getSelection()!.removeAllRanges();
        document.getSelection()!.addRange(range);
        useChatStore.getState().setActiveChatId(chatId);
      }, data.chat.id);
      const transcript = page.locator("[data-chat-scroll]:visible").first();
      const composer = page.locator("textarea[data-chat-composer]:visible");
      const lastRow = transcript.locator("[data-message-id]").last();
      await expect(lastRow).toContainText("Selection history 7");
      await expect.poll(() => transcript.evaluate((el) => el.scrollTop)).toBe(0);
      await page.evaluate(() => {
        document.getSelection()?.removeAllRanges();
        document.getElementById("native-selection-fixture")?.remove();
      });
      await expect
        .poll(() => transcript.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
        .toBeLessThan(3);
      const row = transcript.locator(`[data-message-id="${await lastRow.getAttribute("data-message-id")}"]`);
      await page.evaluate(async (chatId) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore.getState().setStreaming(true, chatId);
        useChatStore.getState().setStreamBuffer("A new turn begins.", chatId);
      }, data.chat.id);
      await expect(transcript.getByText("A new turn begins.", { exact: true })).toBeVisible();
      await expect
        .poll(() => transcript.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
        .toBeLessThan(3);

      for (const selectionTarget of ["message", "composer"] as const) {
        if (selectionTarget === "message") {
          await row.evaluate((el) => {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
              const index = walker.currentNode.textContent?.indexOf("quiet laboratory") ?? -1;
              if (index < 0) continue;
              const range = document.createRange();
              range.setStart(walker.currentNode, index);
              range.setEnd(walker.currentNode, index + "quiet laboratory".length);
              document.getSelection()!.removeAllRanges();
              document.getSelection()!.addRange(range);
              break;
            }
          });
          await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("quiet laboratory");
          if (isMobile) {
            // Native selection handles are OS UI. These events exercise the app's
            // competing handlers while a real browser Selection remains active.
            await row.dispatchEvent("click", { clientX: 80, clientY: 250 });
            await row.dispatchEvent("click", { clientX: 80, clientY: 250 });
            await row.dispatchEvent("dblclick", { clientX: 80, clientY: 250 });
            await expect(page.locator("[data-chat-message-editor]")).toHaveCount(0);
            await expect.poll(() => page.evaluate(() => document.getSelection()?.toString())).toBe("quiet laboratory");
          }
        } else {
          await composer.fill("Keep this selected draft text.");
          await composer.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(5, 18));
          const shell = composer.locator("..");
          await shell.dispatchEvent("pointerdown", { pointerType: "touch", bubbles: true });
          await expect
            .poll(() =>
              composer.evaluate((el: HTMLTextAreaElement) => el.value.slice(el.selectionStart, el.selectionEnd)),
            )
            .toBe("this selected");
        }
        const before = await transcript.evaluate((el) => el.scrollTop);
        const nextText = `A new turn begins. ${selectionTarget} continuation. ${"More narrative arrives while text is selected. ".repeat(selectionTarget === "message" ? 8 : 16)}`;
        await page.evaluate(
          async ({ chatId, text }) => {
            const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
            useChatStore.getState().setStreamBuffer(text, chatId);
          },
          { chatId: data.chat.id, text: nextText },
        );
        await expect(transcript.getByText(nextText, { exact: true })).toBeVisible();
        // Allow both scheduled bottom-follow frames to run after the DOM paint.
        await page.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        );
        expect(Math.abs((await transcript.evaluate((el) => el.scrollTop)) - before)).toBeLessThan(3);
        await info.attach(`${mode}-${selectionTarget}-selection-${info.project.name}.png`, {
          body: await page.screenshot({ path: info.outputPath(`${mode}-${selectionTarget}-selection.png`) }),
          contentType: "image/png",
        });
        await page.evaluate(() => {
          document.getSelection()?.removeAllRanges();
          const el = document.activeElement;
          if (el instanceof HTMLTextAreaElement) el.setSelectionRange(el.value.length, el.value.length);
        });
        await transcript.evaluate((el) => {
          el.scrollTop = el.scrollHeight;
        });
      }
      await composer.blur();
      await transcript.evaluate(
        (el) =>
          new Promise<void>((resolve) => {
            el.scrollTop = el.scrollHeight;
            // The scroll listener must observe the user's return before the next token.
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          }),
      );
      await page.evaluate(async (chatId) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore
          .getState()
          .setStreamBuffer(`Normal following resumes. ${"Continue the scene. ".repeat(80)}`, chatId);
      }, data.chat.id);
      await expect
        .poll(() => transcript.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
        .toBeLessThan(3);
    } finally {
      await data.cleanup();
      await request.delete(`/api/chats/${landingChat.id}`);
    }
  });
}

test("Echo Chamber rejects malformed saved and live reactions without crashing the chat @desktop-only", async ({
  page,
  request,
}) => {
  const data = await fixture(request, "roleplay");
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    expect(
      (
        await request.patch(`/api/chats/${data.chat.id}/metadata`, {
          data: { enableAgents: true, activeAgentIds: ["echo-chamber"] },
        })
      ).ok(),
    ).toBeTruthy();
    await page.route(`**/api/agents/echo-messages/${data.chat.id}`, (route) =>
      route.fulfill({
        json: [
          null,
          { reaction: "No name" },
          { characterName: 123, reaction: "Invalid name" },
          { characterName: "Reader", reaction: { text: "Invalid reaction" } },
          { characterName: "Reader", reaction: "Valid saved reaction", timestamp: 1 },
        ],
      }),
    );
    await open(page, data.chat.id, { echoChamberOpen: true });
    const echo = page.locator('[data-roleplay-agent-window="echo"]');
    await expect(echo.getByText("Valid saved reaction", { exact: true })).toBeVisible();
    await page.evaluate(async () => {
      const { useAgentStore } = await import("/src/stores/agent.store.ts" as string);
      const store = useAgentStore.getState();
      store.enqueueEchoMessages([
        null,
        { reaction: "Missing name" },
        { characterName: "Reader", reaction: "Valid live reaction" },
      ]);
      store.revealNextEchoMessage();
    });
    await expect(echo.getByText("Valid live reaction", { exact: true })).toBeVisible();
    await expect(page.locator("textarea[data-chat-composer]")).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    await data.cleanup();
  }
});

const echoResult = (chatId: string, reaction: string, messageId?: string, swipeIndex?: number) => ({
  type: "agent_result",
  data: {
    agentType: "echo-chamber",
    agentName: "Echo Chamber",
    resultType: "echo_message",
    data: { reactions: [{ characterName: "Reader", reaction }] },
    success: true,
    error: null,
    durationMs: 10,
    chatId,
    messageId,
    swipeIndex,
    generationId: "echo-7592-generation",
  },
});
const sseBody = (events: unknown[]) => events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
const readEchoReactions = (page: Page) =>
  page.evaluate(async () => {
    const { useAgentStore } = await import("/src/stores/agent.store.ts" as string);
    return (useAgentStore.getState().echoMessages as Array<{ reaction: string }>).map((m) => m.reaction);
  });
// Agent results the client turns away are logged with console.debug, so a dropped batch can be traced.
const collectSkippedAgentLogs = (page: Page) => {
  const logs: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "debug" && message.text().includes("Skipped")) logs.push(message.text());
  });
  return logs;
};

test("Echo Chamber shows reactions that arrive before a held new reply joins the chat (#7592)", async ({
  page,
  request,
}) => {
  const data = await fixture(request, "roleplay");
  const skipped = collectSkippedAgentLogs(page);
  try {
    expect(
      (
        await request.patch(`/api/chats/${data.chat.id}/metadata`, {
          data: { enableAgents: true, activeAgentIds: ["echo-chamber"] },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (await request.patch(`/api/chats/${data.chat.id}`, { data: { connectionId: "echo-7592-connection" } })).ok(),
    ).toBeTruthy();
    await page.route(`**/api/agents/echo-messages/${data.chat.id}`, (route) => route.fulfill({ json: [] }));
    const replyId = "__echo_7592_reply__";
    const content = "The lab door creaks open.";
    // Prose Guardian holds the saved reply out of the message list until the stream's cleanup,
    // so the parallel Echo Chamber results reach the client first.
    await page.route("**/api/generate", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: sseBody([
          { type: "token", data: content },
          {
            type: "message_saved",
            data: {
              id: replyId,
              chatId: data.chat.id,
              role: "assistant",
              characterId: data.character.id,
              content,
              activeSwipeIndex: 0,
              extra: { postProcessingPending: { agentType: "prose-guardian" } },
              createdAt: new Date().toISOString(),
            },
          },
          { type: "agent_start", data: { phase: "parallel" } },
          echoResult(data.chat.id, "Reaction to the new reply", replyId, 0),
          echoResult(data.chat.id, "Reaction to another swipe", replyId, 1),
          echoResult(data.chat.id, "Reaction to another reply", "__echo_7592_other__", 0),
          {
            type: "text_rewrite",
            data: { editedText: content, rewriteApplied: false, originalText: content, agentType: "prose-guardian" },
          },
          { type: "done", data: {} },
        ]),
      }),
    );
    await open(page, data.chat.id, { echoChamberOpen: true, enableStreaming: true });
    await page.locator("textarea[data-chat-composer]").fill("Open the door.");
    await page.locator("button.mari-chat-send-btn").click();

    await expect.poll(() => readEchoReactions(page)).toContain("Reaction to the new reply");
    await expect
      .poll(() =>
        page.evaluate(async (chatId) => {
          const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
          return Boolean(useChatStore.getState().abortControllers.get(chatId));
        }, data.chat.id),
      )
      .toBe(false);
    // The whole stream has run, so the other swipe's and the other reply's reactions were turned away.
    expect(await readEchoReactions(page)).toEqual(["Reaction to the new reply"]);
    await expect
      .poll(() => skipped)
      .toEqual([
        expect.stringContaining(`[Agent] Skipped Echo Chamber (echo-chamber): reply ${replyId} swipe 1 `),
        expect.stringContaining("[Agent] Skipped Echo Chamber (echo-chamber): reply __echo_7592_other__ swipe 0 "),
      ]);
    await page.evaluate(async () => {
      const { useAgentStore } = await import("/src/stores/agent.store.ts" as string);
      useAgentStore.getState().revealNextEchoMessage();
    });
    const echo = page.locator('[data-roleplay-agent-window="echo"]');
    await expect(echo.getByText("Reaction to the new reply", { exact: true })).toBeVisible();

    // A manual rerun turns away a result for a swipe that is not on screen and logs it the same way.
    await page.route("**/api/generate/retry-agents", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/event-stream",
        body: sseBody([
          echoResult(data.chat.id, "Rerun reaction to another swipe", data.message.id, 1),
          echoResult(data.chat.id, "Rerun reaction", data.message.id, 0),
          { type: "done", data: {} },
        ]),
      }),
    );
    await echo.getByRole("button", { name: "Re-run Echo Chamber" }).click();
    await expect.poll(() => readEchoReactions(page)).toContain("Rerun reaction");
    expect(await readEchoReactions(page)).not.toContain("Rerun reaction to another swipe");
    await expect
      .poll(() => skipped.slice(2))
      .toEqual([
        expect.stringContaining(`[Retry Agent] Skipped Echo Chamber (echo-chamber): reply ${data.message.id} swipe 1 `),
      ]);
  } finally {
    await data.cleanup();
  }
});

test("Agent results for a reply deleted while its stream is live stay turned away (#7592)", async ({
  page,
  request,
  isMobile,
}) => {
  const data = await fixture(request, "conversation");
  const skipped = collectSkippedAgentLogs(page);
  let releaseReload = () => {};
  try {
    expect(
      (
        await request.patch(`/api/chats/${data.chat.id}/metadata`, {
          data: { enableAgents: true, activeAgentIds: ["echo-chamber"] },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (await request.patch(`/api/chats/${data.chat.id}`, { data: { connectionId: "echo-7592-connection" } })).ok(),
    ).toBeTruthy();
    // Control only the generation stream, so the reply can be deleted between its save and its agent results.
    await page.addInitScript(() => {
      const nativeFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (new URL(url, location.origin).pathname !== "/api/generate") return nativeFetch(input, init);
        return new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              Object.assign(window, { echoStream: controller });
            },
          }),
          { headers: { "Content-Type": "text/event-stream" } },
        );
      };
    });
    const emit = (...events: unknown[]) =>
      page.evaluate((body) => {
        const stream = (window as unknown as { echoStream: ReadableStreamDefaultController }).echoStream;
        stream.enqueue(new TextEncoder().encode(body));
      }, sseBody(events));
    await open(page, data.chat.id, { enableStreaming: true });
    await page.locator("textarea[data-chat-composer]").fill("Open the door.");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect.poll(() => page.evaluate(() => "echoStream" in window)).toBe(true);

    const reply = await (
      await request.post(`/api/chats/${data.chat.id}/messages`, {
        data: { role: "assistant", characterId: data.character.id, content: "The lab door creaks open." },
      })
    ).json();
    await emit({ type: "token", data: reply.content }, { type: "message_saved", data: reply });
    const row = page.locator(`[data-message-id="${reply.id}"]`);
    await expect(row).toBeVisible();
    // Hold the transcript reload the delete starts: until a reload lands, the deleted reply is only hidden on read
    // and is still in the cache, which is the window the checks must cover. (The saved part below cancels this
    // reload, so none lands before the stream's end.)
    const transcript = `/api/chats/${data.chat.id}/messages`;
    const reloadHeld = new Promise<void>((resolve) => (releaseReload = resolve));
    const heldReloads: PlaywrightRequest[] = [];
    await page.route(
      (url) => url.pathname === transcript,
      async (route) => {
        if (route.request().method() === "GET") {
          heldReloads.push(route.request());
          await reloadHeld;
        }
        await route.fallback();
      },
    );
    const deleted = page.waitForResponse(
      (response) =>
        response.request().method() === "DELETE" && new URL(response.url()).pathname === `${transcript}/${reply.id}`,
    );
    if (isMobile) await row.click({ position: { x: 80, y: 24 } });
    else await row.hover();
    await row.getByRole("button", { name: "Delete" }).click();
    await waitForPickerWindow(page.getByRole("dialog", { name: "Delete message" }));
    await page
      .getByRole("dialog", { name: "Delete message" })
      .getByRole("button", { name: "Delete message", exact: true })
      .click();
    expect((await deleted).ok()).toBeTruthy();
    await expect(row).toHaveCount(0);
    const addMessage = async (content: string) =>
      (
        await request.post(`/api/chats/${data.chat.id}/messages`, {
          data: { role: "assistant", characterId: data.character.id, content },
        })
      ).json();
    // Another saved part rewrites the cached transcript before any reload lands: the deleted reply stays hidden.
    const followUp = await addMessage("The hinges settle.");
    await emit({ type: "message_saved", data: followUp });
    await expect(page.locator(`[data-message-id="${followUp.id}"]`)).toBeVisible();
    await expect(row).toHaveCount(0);

    // The stream is still live, but the deleted reply is no longer on screen, so its result is turned away.
    // The result with no reply is applied, which shows the one before it was handled.
    await emit(
      echoResult(data.chat.id, "Reaction to the deleted reply", reply.id, 0),
      echoResult(data.chat.id, "Reaction with no reply"),
    );
    await expect.poll(() => readEchoReactions(page)).toContain("Reaction with no reply");
    expect(await readEchoReactions(page)).toEqual(["Reaction with no reply"]);
    await expect
      .poll(() => skipped)
      .toEqual([expect.stringContaining(`[Agent] Skipped Echo Chamber (echo-chamber): reply ${reply.id} swipe 0 `)]);
    // Let the held reloads go and settle (the app cancelled them), so none reaches the server after the note below.
    expect(heldReloads.length).toBeGreaterThan(0);
    releaseReload();
    await Promise.all(heldReloads.map((held) => held.response()));

    // The stream's end writes its saved parts back and refreshes the chat. The deleted reply must stay off screen:
    // a note saved only on the server shows when that refresh has landed. This checks the screen only; keeping the
    // reply out of the cache itself (use-generate.ts) is not visible here.
    const note = await addMessage("Footsteps fade down the hall.");
    await emit({ type: "done", data: {} });
    await page.evaluate(() =>
      (window as unknown as { echoStream: ReadableStreamDefaultController }).echoStream.close(),
    );
    await expect(page.locator(`[data-message-id="${note.id}"]`)).toBeVisible();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect(row).toHaveCount(0);
  } finally {
    releaseReload();
    await data.cleanup();
  }
});

test("Roleplay recipient actions share the tray and keep their menus visible", async ({
  page,
  request,
  isMobile,
}, info) => {
  const data = await fixture(request, "roleplay");
  const narrator = await (await request.post("/api/characters", { data: { data: { name: "Narrator" } } })).json();
  try {
    expect(
      (
        await request.patch(`/api/chats/${data.chat.id}`, { data: { characterIds: [data.character.id, narrator.id] } })
      ).ok(),
    ).toBeTruthy();
    await open(page, data.chat.id);
    const row = page.locator(`[data-message-id="${data.message.id}"]`).first();
    const actions = row.locator(".mari-message-actions");
    const hide = actions.getByRole("button", { name: "Choose who to hide this from", exact: true });
    const start = actions.getByRole("button", { name: "Mark as new start", exact: true });
    const menu = page.getByRole("menu", { name: "Choose which characters cannot see this message" });
    if (isMobile) {
      // A tap on the hidden bar only reveals it; the button under the finger must not run.
      await expect(actions).toHaveCSS("opacity", "0");
      await hide.tap();
      await expect(actions).toHaveCSS("opacity", "1");
      await expect(menu).toHaveCount(0);
    } else await row.hover();
    for (const button of [hide, start]) {
      expect(
        await button.evaluate((element) => element.parentElement?.classList.contains("mari-message-actions")),
      ).toBe(true);
    }
    if (isMobile) await hide.tap();
    else await hide.click();
    await expect(menu).toBeVisible();
    await menu.getByRole("menuitemcheckbox", { name: "Hide from Narrator", exact: true }).click();
    await expect(menu.getByRole("menuitemcheckbox", { name: "Hide from Narrator", exact: true })).toBeChecked();
    if (isMobile) await expect(actions).toHaveCSS("opacity", "1");
    await expect(menu).toBeInViewport();
    await menu.screenshot({ path: info.outputPath("recipient-menu.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(actions.getByRole("button", { name: "Change who this is hidden from" })).toBeFocused();
    await start.click();
    const startMenu = page.getByRole("menu", { name: "Choose whose context starts at this message", exact: true });
    await expect(startMenu).toBeVisible();
    await page.locator("textarea[data-chat-composer]").click();
    await expect(startMenu).toHaveCount(0);
  } finally {
    await data.cleanup();
    await request.delete(`/api/characters/${narrator.id}`);
  }
});
