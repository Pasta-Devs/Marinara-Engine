import { expect, test, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { waitForSidebar } from "./topbar-navigation.js";
import { prepareApp, type UIStateSeed } from "./ui-state-fixture.js";
import { openChatSettings } from "./chat-settings-tools.js";
import { chooseOption } from "./select-field.js";

const prepare = (page: Page, theme: "dark" | "light", ui: UIStateSeed = {}) =>
  prepareApp(page, { ui: { theme, ...ui } });

async function installKeyboardViewport(page: Page) {
  await page.addInitScript(() => {
    const state = { height: 0, offsetTop: 0 };
    const viewport = new EventTarget();
    Object.defineProperties(viewport, {
      height: { get: () => state.height || window.innerHeight },
      offsetTop: { get: () => state.offsetTop },
      pageTop: { get: () => state.offsetTop },
      scale: { get: () => 1 },
      width: { get: () => window.innerWidth },
    });
    Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport });
    Object.assign(window, {
      __keyboardViewport: (height: number, top: number) => {
        state.height = height;
        state.offsetTop = top;
        viewport.dispatchEvent(new Event("resize"));
        viewport.dispatchEvent(new Event("scroll"));
      },
    });
  });
}

for (const theme of ["dark", "light"] as const) {
  test(`character appearance controls live under Characters and preserve settings (${theme}) @desktop-only`, async ({
    page,
    request,
  }, testInfo) => {
    const characterResponse = await request.post("/api/characters", {
      data: { data: { name: "Appearance fixture", creator_notes: "<style>.message { color: teal; }</style>" } },
    });
    expect(characterResponse.ok()).toBeTruthy();
    const character = await characterResponse.json();
    const groupResponse = await request.post("/api/characters/groups", {
      data: { name: "Appearance folder", characterIds: [character.id] },
    });
    expect(groupResponse.ok()).toBeTruthy();
    const group = await groupResponse.json();
    const response = await request.post("/api/chats", {
      data: { name: "Appearance settings", mode: "roleplay", characterIds: [character.id] },
    });
    expect(response.ok()).toBeTruthy();
    const chat = await response.json();
    let gameId: string | undefined;
    try {
      await request.patch(`/api/chats/${chat.id}/metadata`, {
        data: { colorInlineNames: false, cardCssMode: "exclusive" },
      });
      await prepare(page, theme, { chatSettingsExpandedSections: { "roleplay-characters": true } });
      await page.addInitScript((id) => localStorage.setItem("marinara-active-chat-id", id), chat.id);
      await page.goto("/");
      const settings = await openChatSettings(page);
      const characters = settings.locator('[data-chat-settings-section="roleplay-characters"]');
      await expect(settings.locator('[data-chat-settings-section="roleplay-card-theming"]')).toHaveCount(0);
      const coloring = characters.getByRole("switch", { name: "Color Character Names in Text" });
      await expect(coloring).not.toBeChecked();
      // #8796: folders add from inside the character picker, so the toggle sits below "Add Character".
      const add = characters.getByRole("button", { name: "Add Character", exact: true });
      await expect(add).toBeVisible();
      expect(
        await characters.evaluate((section) => {
          const addButton = Array.from(section.querySelectorAll("button")).find((button) =>
            button.textContent?.includes("Add Character"),
          );
          const toggle = section.querySelector('[role="switch"]');
          return Boolean(
            addButton && toggle && addButton.compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING,
          );
        }),
      ).toBe(true);
      await characters.getByText("Color Character Names in Text", { exact: true }).click();
      await expect(coloring).toBeChecked();
      await expect(characters.getByRole("group", { name: "Card Theming" })).toBeVisible();
      await characters.getByRole("button", { name: "Chat", exact: true }).click();
      await expect(characters.getByRole("button", { name: "Chat", exact: true })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(characters.getByRole("button", { name: "Exclusive", exact: true })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      const metadata = async () => {
        const current = await (await request.get(`/api/chats/${chat.id}`)).json();
        return typeof current.metadata === "string" ? JSON.parse(current.metadata) : current.metadata;
      };
      await expect.poll(async () => (await metadata()).colorInlineNames).toBe(true);
      await expect.poll(async () => (await metadata()).cardCssMode).toBe("chat");
      await testInfo.attach(`characters-${theme}`, { body: await characters.screenshot(), contentType: "image/png" });
      const gameResponse = await request.post("/api/chats", {
        data: { name: "Game appearance settings", mode: "game", characterIds: [character.id] },
      });
      expect(gameResponse.ok()).toBeTruthy();
      gameId = (await gameResponse.json()).id;
      await request.patch(`/api/chats/${gameId}/metadata`, {
        data: {
          gameId: "appearance-fixture",
          gameSessionStatus: "active",
          gameSessionNumber: 1,
          gameIntroPresented: true,
        },
      });
      await request.post(`/api/chats/${gameId}/messages`, {
        data: { role: "assistant", content: "The appearance test begins." },
      });
      await page.evaluate(async (id) => {
        const ui = await import("/src/stores/ui.store.ts" as string);
        ui.useUIStore.getState().setChatSettingsSectionExpanded("game-party", true);
        const chatStore = await import("/src/stores/chat.store.ts" as string);
        chatStore.useChatStore.getState().setActiveChatId(id);
      }, gameId);
      await expect(page.getByRole("textbox", { name: "What do you do?", exact: true })).toBeVisible();
      const gameSettingsButton = page.locator("[data-chat-settings-button]");
      if ((await gameSettingsButton.getAttribute("aria-expanded")) !== "true") await gameSettingsButton.click();
      const gameSettings = page.locator('[data-window="chat-settings"]');
      await expect(
        gameSettings.locator('[data-chat-settings-section="game-party"]').getByRole("group", { name: "Card Theming" }),
      ).toBeVisible();
      await expect(gameSettings.locator('[data-chat-settings-section="game-card-theming"]')).toHaveCount(0);
    } finally {
      if (gameId) await request.delete(`/api/chats/${gameId}`);
      await request.delete(`/api/chats/${chat.id}`);
      await request.delete(`/api/characters/groups/${group.id}`);
      await request.delete(`/api/characters/${character.id}`);
    }
  });

  test(`extension revision retention requires confirmation and persists (${theme})`, async ({
    page,
    request,
  }, testInfo) => {
    // Both mobile projects share one installation; exercise this global setting in WebKit only.
    test.skip(testInfo.project.name === "mobile-chromium", "The mobile WebKit project owns revision retention state.");
    expect(
      (await request.patch("/api/personal-extensions/revision-history", { data: { limit: 10 } })).ok(),
    ).toBeTruthy();
    try {
      await prepare(page, theme, { rightPanelOpen: true, rightPanel: "settings", settingsTab: "addons" });
      await page.goto("/");
      // Settings opens on its topics (#10553).
      await waitForSidebar(page);
      await page.locator("#settings-topic-extension-history").click();
      const limit = page.getByLabel("Previous revisions to keep", { exact: true });
      await expect(limit).toHaveAttribute("data-value", "10");
      await limit.click();
      const limitRows = page
        .getByRole("dialog", { name: "Previous revisions to keep", exact: true })
        .locator("[data-pick-row]");
      await expect(limitRows).toHaveCount(11);
      await page.keyboard.press("Escape");
      await expect(limitRows).toHaveCount(0);
      await chooseOption(page, limit, "2");
      await expect(page.getByText("Remove older extension revisions?", { exact: true })).toBeVisible();
      await waitForPickerWindow(page.getByRole("dialog", { name: "Remove older extension revisions?", exact: true }));
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(limit).toHaveAttribute("data-value", "10");
      expect((await (await request.get("/api/personal-extensions/revision-history")).json()).limit).toBe(10);
      await chooseOption(page, limit, "0");
      await waitForPickerWindow(page.getByRole("dialog", { name: "Remove older extension revisions?", exact: true }));
      await page.getByRole("button", { name: "Remove older revisions", exact: true }).click();
      await expect(limit).toHaveAttribute("data-value", "0");
      await page.reload();
      await waitForSidebar(page);
      await page.locator("#settings-topic-extension-history").click();
      await expect(limit).toHaveAttribute("data-value", "0");
      await testInfo.attach(`retention-${theme}`, {
        body: await limit.locator("xpath=ancestor::section[1]").screenshot(),
        contentType: "image/png",
      });
      await chooseOption(page, limit, "5");
      await expect(limit).toHaveAttribute("data-value", "5");
      await expect(page.getByText("Remove older extension revisions?", { exact: true })).toHaveCount(0);
    } finally {
      await request.patch("/api/personal-extensions/revision-history", { data: { limit: 10 } });
    }
  });

  test(`extension revision retention confirms restored surplus before an increase (${theme})`, async ({
    page,
  }, testInfo) => {
    let storedLimit = 3;
    const changes: Array<{ limit: number; confirmPrune?: boolean }> = [];
    await page.route("**/api/personal-extensions/revision-history", async (route) => {
      if (route.request().method() === "PATCH") {
        const input = route.request().postDataJSON() as { limit: number; confirmPrune?: boolean };
        changes.push(input);
        if (!input.confirmPrune) {
          await route.fulfill({ status: 409, json: { error: "Confirmation required", code: "confirmation_required" } });
          return;
        }
        storedLimit = input.limit;
      }
      await route.fulfill({ json: { limit: storedLimit } });
    });
    await prepare(page, theme, { rightPanelOpen: true, rightPanel: "settings", settingsTab: "addons" });
    await page.goto("/");
    // Settings opens on its topics (#10553).
    await waitForSidebar(page);
    await page.locator("#settings-topic-extension-history").click();
    const limit = page.getByLabel("Previous revisions to keep", { exact: true });
    await expect(limit).toHaveAttribute("data-value", "3");
    await chooseOption(page, limit, "5");
    await expect(page.getByText("Remove older extension revisions?", { exact: true })).toBeVisible();
    await expect(page.locator('.mari-modal[role="dialog"]')).toHaveCSS("opacity", "1");
    await expect(page.locator(".mari-modal-panel")).toHaveCSS("opacity", "1");
    if (testInfo.project.name === "mobile-webkit") {
      await expect(page.locator("html")).toHaveAttribute("data-mari-ios-webkit", "");
      await expect(page.locator(".mari-modal-panel")).toHaveCSS(
        "background-color",
        theme === "dark" ? "rgb(18, 17, 20)" : "rgb(250, 248, 255)",
      );
      await expect(page.locator(".mari-modal-panel")).toHaveCSS("background-image", /linear-gradient\(/);
    }
    await testInfo.attach(`retention-restored-surplus-${theme}`, {
      body: await page.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    });
    await waitForPickerWindow(page.getByRole("dialog", { name: "Remove older extension revisions?", exact: true }));
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(limit).toHaveAttribute("data-value", "3");
    expect(changes).toEqual([{ limit: 5 }]);
    await expect(page.getByText("Could not update extension revision history.", { exact: true })).toHaveCount(0);
    await chooseOption(page, limit, "5");
    await waitForPickerWindow(page.getByRole("dialog", { name: "Remove older extension revisions?", exact: true }));
    await page.getByRole("button", { name: "Remove older revisions", exact: true }).click();
    await expect(limit).toHaveAttribute("data-value", "5");
    expect(changes).toEqual([{ limit: 5 }, { limit: 5 }, { limit: 5, confirmPrune: true }]);
  });

  test(`mobile connection name stays inside the editor after keyboard pan (${theme})`, async ({
    page,
    request,
  }, testInfo) => {
    test.skip(!testInfo.project.name.includes("mobile"), "Software keyboard behavior is a touch-device concern.");
    const created = await request.post("/api/connections", {
      data: { name: "Keyboard fixture", provider: "custom", model: "fixture", baseUrl: "http://127.0.0.1:9/v1" },
    });
    expect(created.ok()).toBeTruthy();
    const connection = await created.json();
    try {
      await prepare(page, theme);
      await installKeyboardViewport(page);
      await page.goto("/");
      await page.evaluate(async (id) => {
        const module = await import("/src/stores/ui.store.ts" as string);
        module.useUIStore.getState().openConnectionDetail(id);
      }, connection.id);
      // The connection editor is the model window since the Connections redesign; its name field is "Model name".
      const name = page
        .getByRole("dialog", { name: "Keyboard fixture", exact: true })
        .getByRole("textbox", { name: "Model name", exact: true });
      await expect(name).toHaveValue("Keyboard fixture");
      await name.focus();
      await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
      const hidden = await name.evaluate((field) => {
        // The window's scrolling body is the field's nearest ancestor that scrolls; mark it for the check below.
        let scroll = field.parentElement;
        while (
          scroll &&
          !(scroll.scrollHeight > scroll.clientHeight && /auto|scroll/u.test(getComputedStyle(scroll).overflowY))
        )
          scroll = scroll.parentElement;
        if (!scroll) throw new Error("The model name field has no scrolling body");
        scroll.dataset.e2eScroller = "";
        // Scroll just past the field, as the keyboard's pan leaves it above the visible body.
        scroll.scrollTop += field.getBoundingClientRect().top - scroll.getBoundingClientRect().top + 10;
        const clipped = field.getBoundingClientRect().top < scroll.getBoundingClientRect().top;
        (window as typeof window & { __keyboardViewport: (height: number, top: number) => void }).__keyboardViewport(
          390,
          100,
        );
        return clipped;
      });
      expect(hidden, "Reproduce the keyboard's initial pan above the inner viewport").toBe(true);
      await expect
        .poll(() =>
          name.evaluate((field) => {
            const rect = field.getBoundingClientRect();
            const scroll = field.closest<HTMLElement>("[data-e2e-scroller]")!.getBoundingClientRect();
            return rect.top >= scroll.top && rect.bottom <= Math.min(scroll.bottom, 490);
          }),
        )
        .toBe(true);
      await name.fill("Visible while typing");
      // The window is titled by the name being typed, so it is found by its new name now.
      const renamed = page
        .getByRole("dialog", { name: "Visible while typing", exact: true })
        .getByRole("textbox", { name: "Model name", exact: true });
      await expect(renamed).toBeFocused();
      await expect(renamed).toHaveValue("Visible while typing");
      await testInfo.attach(`connection-keyboard-${theme}`, {
        body: await page.screenshot(),
        contentType: "image/png",
      });
    } finally {
      await request.delete(`/api/connections/${connection.id}`);
    }
  });
}
