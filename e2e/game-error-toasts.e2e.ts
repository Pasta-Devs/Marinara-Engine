import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture";

// #10587: a failed portrait used to toast "Internal Server Error". The server now sends a code the client explains
// (generation_timeout), and a bare 500 shows the screen's own fallback instead of the generic text.
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

async function openGameWithUnportraitedNpc(page: Page, request: APIRequestContext) {
  const created = await request.post("/api/chats", {
    data: { name: "Error toasts", mode: "game", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const chat = await created.json();
  const saved = await request.patch(`/api/chats/${chat.id}/metadata`, {
    data: {
      gameId: chat.id,
      gameSessionStatus: "active",
      gameIntroPresented: true,
      gameImageAutoGenerationEnabled: false,
      // Portrait generation is on: the requests themselves are answered by page.route below.
      enableSpriteGeneration: true,
      gameImageConnectionId: "e2e-image-connection",
      gameNpcs: [
        { id: "guide", name: "Guide", description: "Campaign guide", location: "Bridge", reputation: 0, notes: [] },
      ],
    },
  });
  expect(saved.ok()).toBeTruthy();
  expect(
    (
      await request.post(`/api/chats/${chat.id}/messages`, {
        data: { role: "assistant", content: "[Guide]: The bridge is safe." },
      })
    ).ok(),
  ).toBeTruthy();
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.addInitScript(
    ({ id, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { id: chat.id, appVersion: version },
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    gameInstantTextReveal: true,
  });
  await page.goto("/");
  const panel = page.locator('[data-component="GameNarration.ActivePanel"]');
  await expect(panel).toContainText("The bridge is safe.", { timeout: 30_000 });
  return { chatId: chat.id as string, panel };
}

async function generatePortrait(page: Page, panel: ReturnType<Page["locator"]>) {
  const button = panel.getByTitle("Generate NPC portrait").first();
  // Desktop shows it on hover; phones show it after a tap on the portrait.
  if (!(await button.isVisible())) await panel.getByTitle("Upload or replace NPC portrait").first().click();
  await button.click({ force: true });
}

function answerAssetRequests(page: Page, status: number, body: unknown) {
  return page.route(/\/api\/game\/generate-assets(\/preview)?(\?.*)?$/, (route) =>
    route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) }),
  );
}

test("a timed-out portrait says what took too long and opens the setting that fixes it", async ({ page, request }) => {
  const { chatId, panel } = await openGameWithUnportraitedNpc(page, request);
  try {
    await answerAssetRequests(page, 504, {
      error: "Game dynamic portrait image prompt timed out after 45 seconds",
      code: "generation_timeout",
      params: { seconds: 45, task: "imagePrompt", setting: "imagePrompt" },
    });
    await generatePortrait(page, panel);

    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Writing the image prompt" });
    await expect(toast).toContainText(
      "Writing the image prompt took longer than 45 seconds. Try a faster model, or allow more time.",
    );
    await expect(page.getByText("Internal Server Error")).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("timeout-toast.png") });

    await toast.getByRole("button", { name: "Open setting" }).click();
    await expect(page.getByText("Game image prompts").first()).toBeVisible({ timeout: 15_000 });
    await page.screenshot({ path: test.info().outputPath("request-timeouts.png") });
  } finally {
    // A game campaign needs force to be hard-deleted.
    expect((await request.delete(`/api/chats/${chatId}?force=true`)).ok()).toBeTruthy();
  }
});

test("a bare server error shows the screen's own message, not Internal Server Error", async ({ page, request }) => {
  const { chatId, panel } = await openGameWithUnportraitedNpc(page, request);
  try {
    await answerAssetRequests(page, 500, { error: "Internal Server Error" });
    await generatePortrait(page, panel);

    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "portrait" })).toContainText(
      "Failed to generate Guide portrait.",
    );
    await expect(page.getByText("Internal Server Error")).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("fallback-toast.png") });
  } finally {
    // A game campaign needs force to be hard-deleted.
    expect((await request.delete(`/api/chats/${chatId}?force=true`)).ok()).toBeTruthy();
  }
});
