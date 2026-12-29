// Conversation video messages in the Gallery (#7651 follow-ups): the empty Videos tab only offers Video and Animate
// when they exist, and a confirmed prompt review closes before the long clip request. Roleplay and Game scene videos
// run on the default Video model when the chat has none of its own (#12010).
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { chatSettingsDrawer, openChatSettingsTool } from "./chat-settings-tools.js";
import { seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.beforeEach(async ({ page }) => {
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    sidebarOpen: false,
    rightPanelOpen: false,
  });
  await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), APP_VERSION);
});

async function createConversationChat(request: APIRequestContext) {
  const characterResponse = await request.post("/api/characters", {
    data: { data: { name: `Video Fixture ${Date.now().toString(36)}`, first_mes: "" } },
  });
  expect(characterResponse.ok(), await characterResponse.text()).toBeTruthy();
  const characterId = ((await characterResponse.json()) as { id: string }).id;
  const chatResponse = await request.post("/api/chats", {
    data: { name: "Conversation video gallery", mode: "conversation", characterIds: [characterId] },
  });
  expect(chatResponse.ok(), await chatResponse.text()).toBeTruthy();
  return { characterId, chatId: ((await chatResponse.json()) as { id: string }).id };
}

async function mockInstalledIllustrator(page: Page) {
  await page.route("**/api/capability-packages/installed", (route) =>
    route.fulfill({
      json: [
        {
          id: "illustrator",
          version: "1.0.0",
          manifest: {
            schemaVersion: 1,
            id: "illustrator",
            name: "Illustrator",
            version: "1.0.0",
            description: "Conversation video fixture.",
            engine: { min: "2.0.0", maxExclusive: "3.0.0" },
            kind: ["agent"],
            entrypoints: { agents: "agents.json" },
            files: [{ path: "agents.json", sha256: "0".repeat(64), bytes: 1 }],
            permissions: ["agent-runtime"],
            restartRequired: false,
          },
          installedAt: "2026-01-01T00:00:00.000Z",
          status: "active",
          error: null,
          readiness: "ready",
          readinessError: null,
          legacy: false,
        },
      ],
    }),
  );
}

async function openVideosTab(page: Page, chatId: string) {
  await page.addInitScript((id) => localStorage.setItem("marinara-active-chat-id", id), chatId);
  await page.goto("/");
  await openChatSettingsTool(page, "gallery");
  const drawer = chatSettingsDrawer(page, "gallery");
  await drawer.getByRole("tab", { name: /Videos/ }).click();
  return drawer;
}

test("the empty Videos tab offers Video and Animate only when they exist", async ({ page, request }) => {
  const { characterId, chatId } = await createConversationChat(request);
  try {
    let drawer = await openVideosTab(page, chatId);
    await expect(drawer.getByText("No videos yet", { exact: true })).toBeVisible();
    await expect(drawer.getByText("Generated scene videos will appear here", { exact: true })).toBeVisible();
    await expect(drawer.getByText(/Send a video message/)).toHaveCount(0);
    await expect(drawer.getByRole("button", { name: "Video", exact: true })).toHaveCount(0);

    await mockInstalledIllustrator(page);
    drawer = await openVideosTab(page, chatId);
    await expect(drawer.getByRole("button", { name: "Video", exact: true })).toBeVisible();
    await expect(
      drawer.getByText("Send a video message or animate a picture to fill this tab", { exact: true }),
    ).toBeVisible();
    await expect(drawer.getByText("Generated scene videos will appear here", { exact: true })).toHaveCount(0);
  } finally {
    await request.delete(`/api/chats/${chatId}`);
    await request.delete(`/api/characters/${characterId}`);
  }
});

test("a confirmed video prompt review closes before the clip is made", async ({ page, request }) => {
  const { characterId, chatId } = await createConversationChat(request);
  let generationStarted = false;
  let finishGeneration = () => {};
  const generationFinished = new Promise<void>((resolve) => (finishGeneration = resolve));
  try {
    await mockInstalledIllustrator(page);
    await page.route("**/api/app-settings/ui", (route) =>
      route.fulfill({
        json: { value: JSON.stringify({ reviewImagePromptsBeforeSend: true, chibiProfessorMariEnabled: false }) },
      }),
    );
    await page.route("**/api/gallery/*/video", async (route) => {
      const body = route.request().postDataJSON() as { previewOnly?: boolean; promptOverride?: string };
      if (body.previewOnly) {
        await route.fulfill({
          json: { prompt: "A wave at the camera.", durationSeconds: 5, aspectRatio: "16:9", resolution: "720p" },
        });
        return;
      }
      expect(body.promptOverride).toBe("A wave at the camera.");
      generationStarted = true;
      await generationFinished;
      await route.fulfill({ json: { messageId: null } });
    });

    const drawer = await openVideosTab(page, chatId);
    await drawer.getByRole("button", { name: "Video", exact: true }).click();
    const review = page.getByRole("dialog").filter({ hasText: "A wave at the camera." });
    await expect(review).toBeVisible();
    await review.getByRole("button", { name: "Generate", exact: true }).click();
    await expect.poll(() => generationStarted).toBe(true);
    // The clip is still being made, and the review window is already closed.
    await expect(review).toHaveCount(0);
    finishGeneration();
    await expect(page.getByText("The video was saved to the Gallery's Videos tab.")).toBeVisible();
  } finally {
    finishGeneration();
    await request.delete(`/api/chats/${chatId}`);
    await request.delete(`/api/characters/${characterId}`);
  }
});

for (const mode of ["roleplay", "game"] as const) {
  test(`Animate illustration in ${mode} uses the default Video model`, async ({ page, request }) => {
    const chatResponse = await request.post("/api/chats", {
      data: { name: `${mode} default video`, mode, characterIds: [] },
    });
    const chatId = ((await chatResponse.json()) as { id: string }).id;
    const saveMetadata = async (data: Record<string, unknown>) =>
      expect((await request.patch(`/api/chats/${chatId}/metadata`, { data })).ok()).toBeTruthy();
    // The list is stubbed: another spec may set a default Video model on the shared server meanwhile.
    let connections: Array<Record<string, unknown>> = [];
    try {
      await saveMetadata({
        enableAgents: true,
        activeAgentIds: ["illustrator"],
        ...(mode === "game" && {
          gameId: "default-video-fixture",
          gameSessionStatus: "active",
          gameSessionNumber: 1,
          gameIntroPresented: true,
          enableSpriteGeneration: true,
          gameSceneVideosEnabled: true,
        }),
      });
      await request.post(`/api/chats/${chatId}/messages`, { data: { role: "assistant", content: "A lantern sways." } });
      const upload = await request.post(`/api/gallery/${chatId}/upload`, {
        multipart: { file: { name: "lantern.png", mimeType: "image/png", buffer: PNG } },
      });
      expect(upload.ok(), await upload.text()).toBeTruthy();
      await mockInstalledIllustrator(page);
      await page.route("**/api/connections", (route) => route.fulfill({ json: connections }));
      const asked: string[] = [];
      await page.route("**/generate-scene-video", async (route) => {
        asked.push(new URL(route.request().url()).pathname);
        await route.fulfill({ status: 400, json: { error: "The fixture makes no clip." } });
      });

      const animate = async () => {
        await page.addInitScript((id) => localStorage.setItem("marinara-active-chat-id", id), chatId);
        await page.goto("/");
        await openChatSettingsTool(page, "gallery");
        const drawer = chatSettingsDrawer(page, "gallery");
        await expect(drawer.getByRole("button", { name: "Download gallery image" })).toHaveCount(1);
        return drawer.getByRole("button", { name: "Animate gallery illustration" });
      };
      // Neither the chat nor the Video job has a model: the message says what is missing and nothing is sent.
      await (await animate()).click({ force: true });
      await expect(page.getByText(/^Choose a (?:Scene Video provider|Video Generation connection)/)).toBeVisible();
      expect(asked).toEqual([]);

      connections = [
        { id: "video", name: "Default", provider: "video_generation", model: "", defaultForAgents: "true" },
      ];
      await (await animate()).click({ force: true });
      await expect
        .poll(() => asked)
        .toEqual([mode === "game" ? "/api/game/generate-scene-video" : "/api/gallery/generate-scene-video"]);

      // "Enable Scene Videos" off, as in a new game: no video buttons, whatever the default is.
      if (mode === "game") {
        await saveMetadata({ gameSceneVideosEnabled: false });
        await expect(await animate()).toHaveCount(0);
      }
    } finally {
      await request.delete(`/api/chats/${chatId}?force=true`);
    }
  });
}
