import { chatSettingsDrawer, drawerToggle, openChatSettings } from "./chat-settings-tools.js";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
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
  await expect(pane.getByRole("heading", { name: "Backup & Restore", exact: true })).toBeVisible();
  const backup = pane.locator("#settings-section-backup-export");
  for (const name of ["Download Backup", "Export Profile", "Import Profile (JSON/ZIP)"]) {
    await expect(backup.getByRole("button", { name, exact: true })).toBeVisible();
    await expect(pane.getByRole("button", { name, exact: true })).toHaveCount(1);
  }
  await expect(backup.getByRole("switch", { name: "Keep my current versions, only add what's missing" })).toBeVisible();
  await expect(backup.locator(":scope > div").first()).toHaveClass(/mari-settings-section__content/);
  await pane.getByRole("button", { name: "Back to topics", exact: true }).click();
  await expect(pane.locator("#settings-topic-profile-marinara")).toHaveCount(0);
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
        await openChatSettings(page);
        const drawer = chatSettingsDrawer(page, "agents");
        const agents = drawerToggle(drawer);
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
