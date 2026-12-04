import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { ttsConfigSchema, type TTSSource } from "../packages/shared/src/types/tts.js";
import { mockLoopbackAccess, seedUIState } from "./ui-state-fixture.js";

test.use({ serviceWorkers: "block" });

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const extensionAdvice = JSON.parse(
  readFileSync(new URL("../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
)["settings.personalExtensions.empty.description"];
const illustrator = {
  id: "illustrator",
  name: "Illustrator",
  description: "Preview fixture",
  author: "Preview",
  phase: "post_processing",
  execution: "feature",
  enabledByDefault: false,
  category: "misc",
  modeAllowlist: ["conversation", "roleplay", "game"],
  defaultPromptTemplate: "",
};
const installedIllustrator = {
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
};

test.beforeEach(async ({ page }) => {
  await mockLoopbackAccess(page);
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
});

test("Focused sections keep one title and restore section headings in Show all", async ({ page }) => {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "general",
  });
  await page.goto("/");
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.locator("#settings-topic-application").click();
  await expect(pane.getByText("App Behavior", { exact: true })).toHaveCount(1);
  await expect(pane.locator("#settings-section-application button").first()).toBeVisible();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  await expect(pane.locator("#settings-section-application").getByText("App Behavior", { exact: true })).toBeVisible();
  await pane.getByRole("tab", { name: "Data", exact: true }).click();
  await pane.locator("#settings-topic-backup-export").click();
  await expect(pane.getByText("Backup & Export", { exact: true })).toHaveCount(1);
  await expect(pane.locator("#settings-section-backup-export button").first()).toBeVisible();
});

test("Empty Personal Extensions shows its guidance once and retains External Extensions", async ({ page }) => {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "addons",
  });
  await page.route("**/api/personal-extensions", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/personal-extensions/policy", (route) =>
    route.fulfill({ json: { externalExtensionsEnabled: true, externalExtensionsEnvEnabled: true } }),
  );
  await page.goto("/");
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.locator("#settings-topic-personal-extensions").click();
  await expect(pane.getByText(extensionAdvice, { exact: true })).toHaveCount(1);
  await expect(pane.locator("#settings-section-external-extensions")).toBeVisible();
  await expect(pane.locator("#settings-section-external-extensions button").first()).toBeVisible();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  await expect(pane.getByText(extensionAdvice, { exact: true })).toHaveCount(1);
});

test("One voice refresh serves both assignment modes and narrator voices for every source", async ({ page }) => {
  test.setTimeout(120_000);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "general",
  });
  let saved = ttsConfigSchema.parse({});
  let rejectSave = false;
  const events: string[] = [];
  await page.route("**/api/tts/config", async (route) => {
    if (route.request().method() === "PUT") {
      events.push("save");
      if (rejectSave) return route.fulfill({ status: 500, json: { error: "Preview save blocked" } });
      saved = ttsConfigSchema.parse(route.request().postDataJSON());
      return route.fulfill({ json: {} });
    }
    return route.fulfill({ json: saved });
  });
  await page.route("**/api/tts/voices", (route) => {
    events.push("voices");
    return route.fulfill({
      json: {
        source: saved.source,
        fromProvider: true,
        voices: ["alloy", "nova"],
        voiceOptions: [
          { id: "alloy", name: "Alloy" },
          { id: "nova", name: "Nova" },
        ],
      },
    });
  });
  await page.route("**/api/tts/models", (route) => {
    events.push("models");
    return route.fulfill({
      json: { source: saved.source, fromProvider: true, models: [{ id: "fixture-model", name: "Fixture model" }] },
    });
  });
  for (const source of ["openai", "elevenlabs", "pockettts", "xai"] satisfies TTSSource[]) {
    saved = ttsConfigSchema.parse({
      enabled: false,
      source,
      baseUrl: "http://127.0.0.1:9",
      apiKey: "fixture-key",
      voice: "alloy",
      narratorVoice: "nova",
      narratorVoiceEnabled: true,
      voiceAssignments: [{ characterId: "fixture-character", characterName: "Preview", voice: "alloy" }],
    });
    await page.goto("/");
    const card = page.locator('[data-component="TTSConfigCard"]');
    const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
    await search.fill("Text to Speech");
    await search.press("Enter");
    await expect(card).toBeVisible();
    const refresh = card.getByRole("button", { name: "Refresh voices from provider", exact: true });
    for (const mode of ["single", "per-character"]) {
      await card.getByLabel("Voice option", { exact: true }).selectOption(mode);
      if (mode === "per-character") await expect.poll(() => saved.voiceMode).toBe(mode);
      await expect(refresh).toHaveCount(1);
      await expect(refresh).toBeEnabled();
      await expect(card.getByLabel("Use separate narrator voice", { exact: true })).toBeChecked();
      await expect(
        card.getByText(mode === "single" ? "Shared voice" : "Character and persona voices", { exact: true }),
      ).toBeVisible();
      if (mode === "per-character") await expect(card.getByTitle("Remove voice", { exact: true })).toBeVisible();
      events.length = 0;
      const reloaded = page.waitForResponse(
        (response) => response.url().endsWith("/api/tts/config") && response.request().method() === "GET",
      );
      await refresh.click();
      await reloaded;
      await expect.poll(() => events.includes("voices")).toBe(true);
      expect(events[0]).toBe("save");
      if (source === "elevenlabs") await expect.poll(() => events.includes("models")).toBe(true);
      else expect(events).not.toContain("models");
      await expect(refresh).toBeEnabled();
      for (const checked of [false, true]) {
        const persisted = page.waitForResponse(
          (response) => response.url().endsWith("/api/tts/config") && response.request().method() === "GET",
        );
        await card.getByLabel("Use separate narrator voice", { exact: true }).setChecked(checked);
        await persisted;
        await expect.poll(() => saved.narratorVoiceEnabled).toBe(checked);
        await expect(card.getByLabel("Use separate narrator voice", { exact: true })).toBeChecked({ checked });
        await expect(refresh).toHaveCount(1);
      }
    }
  }
  rejectSave = true;
  events.length = 0;
  await page
    .locator('[data-component="TTSConfigCard"]')
    .getByRole("button", { name: "Refresh voices from provider", exact: true })
    .click();
  await expect(page.getByText("Preview save blocked", { exact: true })).toBeVisible();
  expect(events).toEqual(["save"]);
});

test("Chat Image and Video shortcuts open their specific generation topics", async ({ page, request }) => {
  test.setTimeout(120_000);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
  });
  await page.route("**/api/capability-packages/agents", (route) => route.fulfill({ json: [illustrator] }));
  await page.route("**/api/capability-packages/installed", (route) => route.fulfill({ json: [installedIllustrator] }));
  await page.route("**/api/agents", (route) => route.fulfill({ json: [] }));
  const created: string[] = [];
  try {
    for (const mode of ["conversation", "game"]) {
      const response = await request.post("/api/chats", {
        data: { name: "Settings shortcut fixture", mode, characterIds: [] },
      });
      expect(response.ok()).toBeTruthy();
      const { id } = await response.json();
      created.push(id);
      expect(
        (
          await request.patch(`/api/chats/${id}/metadata`, {
            data: {
              enableAgents: true,
              activeAgentIds: ["illustrator"],
              gameId: "settings-shortcut-fixture",
              gameSessionStatus: "active",
              gameSessionNumber: 1,
              gameIntroPresented: true,
              gameSceneVideosEnabled: true,
            },
          })
        ).ok(),
      ).toBeTruthy();
      if (mode === "game")
        expect(
          (
            await request.post(`/api/chats/${id}/messages`, {
              data: { role: "assistant", content: "Settings shortcut fixture." },
            })
          ).ok(),
        ).toBeTruthy();
      await page.addInitScript((chatId) => localStorage.setItem("marinara-active-chat-id", chatId), id);
      for (const topic of mode === "game" ? ["image", "video"] : ["image"]) {
        await page.goto("/");
        await page.getByRole("button", { name: "Chat Settings", exact: true }).click();
        const drawer = page.locator(".mari-chat-settings-drawer");
        const agents = drawer.locator('[role="button"][aria-expanded]').filter({ hasText: /^Agents/ });
        if ((await agents.getAttribute("aria-expanded")) !== "true") await agents.click();
        const card = drawer.locator(`#chat-settings-agent-menu-${id}-illustrator`);
        const toggle = card.locator("button[aria-expanded]").first();
        await expect(toggle).toBeVisible();
        if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
        await expect(
          card
            .getByRole("button")
            .filter({ hasText: topic === "image" ? "Image generation settings" : "Video generation settings" }),
        ).toBeVisible();
        await card
          .getByRole("button")
          .filter({ hasText: topic === "image" ? "Image generation settings" : "Video generation settings" })
          .click();
        const pane = page.locator(".mari-settings-panel-chrome");
        await expect(pane.locator(`#settings-section-${topic}-generation`)).toBeVisible();
        await expect(
          pane.locator(`#settings-section-${topic === "image" ? "video" : "image"}-generation`),
        ).toBeHidden();
        await expect(pane.getByRole("button", { name: "Back to topics", exact: true })).toBeVisible();
      }
    }
  } finally {
    for (const id of created)
      expect((await request.delete(`/api/chats/${id}?force=true`, { timeout: 10000 })).ok()).toBeTruthy();
  }
});
