import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

test("Mari opens the cited section from saved replies and the work timeline", async ({ page, request }, testInfo) => {
  test.setTimeout(90_000);
  await acquireMariThreadLock();
  let chatId: string | undefined;
  try {
    const restart = await request.post("/api/chats/internal/professor-mari/restart?name=Guide%20links");
    expect(restart.ok()).toBeTruthy();
    chatId = (await restart.json()).id;
    const path = "docs/chats/sending-and-streaming.md";
    const heading = "Streaming the reply";
    const text =
      'Your messages stay in the chat.\n\nSource: `docs/chats/managing-chats.md` — "The chat list and mode tabs"; `docs/chats/sending-and-streaming.md` — "Send a message"; `docs/chats/sending-and-streaming.md` — "Streaming the reply".';
    const step = (id: string, name: string, input: object, output: string) => ({
      type: "tool",
      tool: { id, name, status: "done", input, output },
    });
    const trace = [
      step(
        "search",
        "docs_search",
        { query: "streaming" },
        `Canonical documentation matches for: streaming\n\n1. Source: ${path} — Heading: ${heading} — Line: 120\nExcerpt`,
      ),
      step(
        "send",
        "docs_read",
        { path, heading: "Send a message" },
        `Source: ${path}\nHeading: Send a message\nStarts at line: 5`,
      ),
      step("read", "docs_read", { path, heading }, `Source: ${path}\nHeading: ${heading}\nStarts at line: 120`),
      step(
        "manage",
        "docs_read",
        { path: "docs/chats/managing-chats.md" },
        "Source: docs/chats/managing-chats.md\nHeading: The chat list and mode tabs\nStarts at line: 5",
      ),
      { type: "text", content: text },
    ];
    for (const data of [
      { role: "user", content: "How do chats work?" },
      {
        role: "assistant",
        characterId: "professor-mari",
        content: text,
        extra: {
          mariWorkspaceTimeline: trace,
          mariNothingChanged: true,
          mariVoiceDecision: { preset: "raccoon", path: "help" },
        },
      },
    ]) {
      const result = await request.post(`/api/chats/${chatId}/messages`, { data });
      expect(result.ok(), await result.text()).toBeTruthy();
    }
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
    await isolateSyncedUISettings(page);
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: false, sidebarOpen: false });
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    const shortcut = await page.evaluate(async () => {
      const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
      return isApplePlatform() ? "Meta+j" : "Control+j";
    });
    await page.keyboard.press(shortcut);
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    const sources = pane.locator(".mari-doc-sources:not([data-in-step])");
    const links = sources.locator(".mari-doc-source");
    await expect(links).toHaveCount(2, { timeout: 20000 });
    await expect(pane.locator(".mari-answer .mari-story-sprite")).toHaveAttribute("data-appearance-pack", "raccoon");
    await expect(links.first()).toContainText("The chat list and mode tabs");
    await expect(links.first()).toContainText("Managing Your Chat List");
    await expect(pane.getByText("Your messages stay in the chat.", { exact: true })).toBeVisible();
    await expect(pane.locator('.mari-run-outcome > .mari-note[role="status"]')).toHaveCount(0);
    await expect(pane.getByText(/No change was made or held in this reply/)).toHaveCount(0);
    await expect(sources.getByText(/docs\//)).toHaveCount(0);
    await sources.getByRole("button", { name: "Show 1 more source" }).click();
    await expect(links).toHaveCount(3);
    await sources.scrollIntoViewIfNeeded();
    const positions = await links.evaluateAll((items) =>
      items.map((item) => Math.round(item.getBoundingClientRect().left)),
    );
    expect(new Set(positions).size, "the first link clears Mari's floating portrait").toBe(1);
    await expect(sources).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath("expanded-sources.png") });
    const viewer = page.getByRole("dialog", { name: "Documentation" });
    await links.last().click();
    await expect(viewer.getByRole("heading", { name: heading, exact: true })).toBeInViewport();
    await viewer.getByRole("button", { name: /Close Documentation/i }).click();
    await expect(viewer).toHaveCount(0);
    await sources.getByRole("button", { name: "Show fewer sources" }).click();
    await expect(links).toHaveCount(2);
    const run = pane.locator(".mari-run").last();
    if (!(await run.evaluate((el) => el.hasAttribute("open")))) await run.locator(":scope > summary").click();
    const phase = run.locator("details.mari-phase").filter({ hasText: "Looked at" }).first();
    if (!(await phase.evaluate((el) => el.hasAttribute("open")))) await phase.locator(":scope > summary").click();
    const search = phase.locator(".mari-live-work__step-details").first();
    await search.locator("summary .mari-step__verb").click();
    await expect(search.locator(".mari-doc-source")).toHaveCount(1);
    await search.locator(".mari-doc-source").click();
    await expect(viewer.getByRole("heading", { name: heading, exact: true })).toBeInViewport();
    await viewer.getByRole("button", { name: /Close Documentation/i }).click();
    await expect(viewer).toHaveCount(0);
    await search.locator("summary .mari-step__verb").click();
    await search.locator("summary .mari-step-doc").click();
    await expect(viewer.locator("input").first()).toHaveValue("streaming");
    await expect(viewer.locator("input").first()).toBeVisible();
    await viewer.getByRole("button", { name: /Close Documentation/i }).click();
    await expect(viewer).toHaveCount(0);
    const stepLink = phase.getByRole("button", { name: heading, exact: true });
    await expect(stepLink).toBeVisible();
    await sources.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath("sources.png") });
    await stepLink.press("Enter");
    await expect(viewer.getByRole("heading", { name: heading, exact: true })).toBeInViewport();
  } finally {
    try {
      if (chatId) await request.delete(`/api/chats/internal/professor-mari/chats/${chatId}`);
    } finally {
      releaseMariThreadLock();
    }
  }
});
