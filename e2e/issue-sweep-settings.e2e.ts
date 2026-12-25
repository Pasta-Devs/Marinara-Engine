import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForSidebar } from "./topbar-navigation.js";
import { chooseOption } from "./select-field.js";
import { ONE_THEME, seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

for (const mode of ["conversation", "roleplay"] as const) {
  test(`${mode} reasoning history limit and prefill placeholder persist @desktop-only`, async ({
    page,
    request,
  }, testInfo) => {
    const connectionResponse = await request.post("/api/connections", {
      data: {
        name: "Reasoning history fixture",
        provider: "custom",
        model: "local-fixture",
        baseUrl: "http://127.0.0.1:9/v1",
        apiKey: "",
      },
    });
    expect(connectionResponse.ok()).toBeTruthy();
    const connection = await connectionResponse.json();
    const created = await request.post("/api/chats", {
      data: { name: "Reasoning history settings", mode, characterIds: [], connectionId: connection.id },
    });
    expect(created.ok()).toBeTruthy();
    const chat = await created.json();
    try {
      await request.patch(`/api/chats/${chat.id}/metadata`, { data: { conversationSetupComplete: true } });
      for (const content of ["first", "second", "third"]) {
        expect(
          (
            await request.post(`/api/chats/${chat.id}/messages`, {
              data: { role: "user", content: `Question ${content}` },
            })
          ).ok(),
        ).toBeTruthy();
        expect(
          (
            await request.post(`/api/chats/${chat.id}/messages`, {
              data: { role: "assistant", content: `Answer ${content}`, extra: { thinking: `Reasoning ${content}` } },
            })
          ).ok(),
        ).toBeTruthy();
      }
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
      await seedUIState(page, {
        hasCompletedOnboarding: true,
        rightPanelOpen: false,
        sidebarOpen: false,
        chatHelpSeenModes: ["conversation", "roleplay", "game"],
      });
      await page.addInitScript(
        ({ chatId, appVersion }) => {
          localStorage.setItem("marinara-active-chat-id", chatId);
          localStorage.setItem("marinara:whats-new:seen-version", appVersion);
        },
        { chatId: chat.id, appVersion: version },
      );
      const openSettings = async () => {
        await page.getByRole("button", { name: "Chat Settings", exact: true }).filter({ visible: true }).click();
        await page
          .locator('.mari-chat-settings-drawer [data-chat-settings-section="advanced-parameters"]')
          .getByText("Advanced Parameters", { exact: true })
          .click();
      };
      const section = page.locator('[data-chat-settings-section="advanced-parameters"]');
      const exclusion = section.getByRole("switch", { name: "Exclude Past Reasoning" });
      const limit = section.getByRole("textbox", { name: "Past reasoning blocks", exact: true });
      const prefill = section.getByPlaceholder("Understood. I will now proceed with the output.", { exact: true });
      const readMeta = async () => {
        const saved = await (await request.get(`/api/chats/${chat.id}`)).json();
        return typeof saved.metadata === "string" ? JSON.parse(saved.metadata) : saved.metadata;
      };
      const previewReasoning = async () => {
        const response = await request.post("/api/generate/dryRun", { data: { chatId: chat.id, returnPrompt: true } });
        expect(response.ok()).toBeTruthy();
        const result = await response.json();
        return result.prompt.messages.flatMap((message: { providerMetadata?: { reasoning_content?: string } }) =>
          message.providerMetadata?.reasoning_content ? [message.providerMetadata.reasoning_content] : [],
        );
      };
      await page.goto("/");
      await openSettings();
      await expect(prefill).toHaveValue("");
      await expect(exclusion).toBeChecked();
      await expect(limit).toHaveCount(0);
      expect(await previewReasoning()).toEqual([]);
      await section
        .locator(`label[for="${await exclusion.getAttribute("id")}"]`)
        .first()
        .click();
      await expect.poll(async () => (await readMeta()).excludePastReasoning).toBe(false);
      await expect(limit).toHaveValue("1");
      expect(await previewReasoning()).toEqual(["Reasoning third"]);
      for (const count of [2, 0]) {
        await limit.fill(String(count));
        await limit.blur();
        await expect.poll(async () => (await readMeta()).pastReasoningLimit).toBe(count);
        expect(await previewReasoning()).toEqual(
          count === 2
            ? ["Reasoning second", "Reasoning third"]
            : ["Reasoning first", "Reasoning second", "Reasoning third"],
        );
      }
      await page.reload();
      await openSettings();
      await expect(limit).toHaveValue("0");
      await expect(exclusion).not.toBeChecked();
      await prefill.fill("My saved prefill.");
      await prefill.blur();
      await expect
        .poll(async () => (await readMeta()).chatParameters?.assistantReasoningPrefill)
        .toBe("My saved prefill.");
      await page.reload();
      await openSettings();
      await expect(prefill).toHaveValue("My saved prefill.");
      await testInfo.attach("reasoning-settings", { body: await section.screenshot(), contentType: "image/png" });
      await section
        .locator(`label[for="${await exclusion.getAttribute("id")}"]`)
        .first()
        .click();
      await expect.poll(async () => (await readMeta()).excludePastReasoning).toBe(true);
      await expect(limit).toHaveCount(0);
      expect(await previewReasoning()).toEqual([]);
      expect((await readMeta()).pastReasoningLimit, "hiding the field must retain its saved choice").toBe(0);
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
      await request.delete(`/api/connections/${connection.id}`);
    }
  });
}

for (const theme of ONE_THEME) {
  test(`Game Assets search reaches existing controls (${theme})`, async ({ page }, testInfo) => {
    await seedUIState(page, {
      theme,
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "settings",
      settingsTab: "general",
    });
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
    await page.goto("/");
    await waitForSidebar(page);
    await page.getByRole("searchbox", { name: "Search all settings", exact: true }).fill("assets");
    await page.locator("#settings-search-results button").filter({ hasText: "Game Assets" }).first().click();
    const section = page.locator("#settings-section-game-assets");
    await expect(section).toBeInViewport();
    await expect(section.getByRole("button", { name: "Asset Browser", exact: true })).toBeVisible();
    await expect(section.getByRole("button", { name: "Rescan", exact: true })).toBeVisible();
    // The picker's input exists only once Choose Files opens it.
    const assetPicker = page.waitForEvent("filechooser");
    await section.getByRole("button", { name: "Choose Files", exact: true }).click();
    expect((await assetPicker).isMultiple()).toBe(true);
    const type = section.getByRole("combobox", { name: "Type", exact: true });
    const folder = section.getByRole("textbox", { name: "Folder", exact: true });
    const example = "Use state/genre/intensity, like exploration/fantasy/calm.";
    for (const [name, help] of [
      ["Sprites", "PNG / JPG / JPEG / GIF / WebP / AVIF / SVG"],
      ["Music", "MP3 / OGG / WAV / FLAC / M4A / AAC / WebM"],
      ["Ambient", "MP3 / OGG / WAV / FLAC / M4A / AAC / WebM"],
      ["Sound Effects", "MP3 / OGG / WAV / FLAC / M4A / AAC / WebM"],
      ["Backgrounds", "PNG / JPG / JPEG / GIF / WebP / AVIF"],
    ] as const) {
      await chooseOption(page, type, name);
      if (name === "Music") await expect(folder).toHaveAccessibleDescription(example);
      else await expect(section.getByText(example, { exact: true })).toHaveCount(0);
      await expect(type).toHaveAccessibleDescription(help);
      await expect(section.getByText(help, { exact: true })).toBeVisible();
    }
    await testInfo.attach(`assets-${theme}`, { body: await page.screenshot(), contentType: "image/png" });
    await section.getByRole("button", { name: "Asset Browser", exact: true }).click();
    if (testInfo.project.name.includes("mobile"))
      await page.getByRole("button", { name: "Search in folder", exact: true }).click();
    await expect(page.getByRole("searchbox", { name: "Search in folder", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  });

  for (const channel of ["stable", "staging"] as const) {
    test(`Home identifies the installed ${channel} channel (${theme})`, async ({ page }, testInfo) => {
      await seedUIState(page, {
        theme,
        hasCompletedOnboarding: true,
        sidebarOpen: false,
        rightPanelOpen: false,
      });
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
      await page.route("**/api/updates/channel", (route) => route.fulfill({ json: { channel } }));
      await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
      await page.goto("/");
      const label = `v${version}${channel === "staging" ? " (STAGING)" : ""}`;
      await expect(
        page.locator('[data-component="HomeBrowserHub.HomePage"]').getByText(label, { exact: true }),
      ).toBeVisible();
      const header = page.locator('[data-component="HomeBrowserHub.Brand"]').getByText(label, { exact: true });
      await expect(header).toHaveCount(1);
      if (testInfo.project.name === "desktop-chromium") await expect(header).toBeVisible();
      if (channel === "stable") await expect(page.getByText(/\(STAGING\)/)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
      await testInfo.attach(`home-${channel}-${theme}`, { body: await page.screenshot(), contentType: "image/png" });
    });
  }
}

for (const theme of ["dark", "light"] as const) {
  test(`Home keeps its page color while the main pane loads (${theme})`, async ({ page }) => {
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false, theme });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/chat\/ChatArea\.tsx(?:\?|$)/u, async (route) => {
      await gate;
      await route.continue();
    });

    const loading = page.locator('[data-component="Home.Loading"]');
    let color: string;
    try {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await expect(loading).toBeVisible();
      color = await loading.evaluate((element) => getComputedStyle(element).backgroundColor);
    } finally {
      release();
    }
    await expect(page.locator(".mari-home-page")).toHaveCSS("background-color", color);
    await expect(loading).toHaveCount(0);
  });
}
