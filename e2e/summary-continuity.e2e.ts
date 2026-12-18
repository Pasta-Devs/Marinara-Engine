import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createChatSummaryEntry } from "@marinara-engine/shared";
import { seedUIState } from "./ui-state-fixture.js";
import { openChatSettingsTool } from "./chat-settings-tools.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

// #10925: the interval counts messages, Read behind waits for replies, entries carry a timeframe, and summary
// headers follow a global default with a per-chat override.
test("chat summary shows Read behind, timeframes and the summary headers setting", async ({ page, request }, info) => {
  test.skip(info.project.name === "mobile-webkit", "Desktop and mobile Chromium cover these controls.");
  const priorGlobalResp = await request.get("/api/app-settings/chat-summary-prompts");
  const priorGlobalValue = priorGlobalResp.ok() ? ((await priorGlobalResp.json()).value ?? "") : "";
  const created = await request.post("/api/chats", { data: { name: "Summary continuity #10925", mode: "roleplay" } });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  try {
    await request.put("/api/app-settings/chat-summary-prompts", {
      data: { value: JSON.stringify({ templates: [], activeTemplateId: null, includeSummaryHeaders: false }) },
    });
    const entries = [
      createChatSummaryEntry({
        id: "harbor",
        title: "Locked out and let in",
        timeframe: "Day 1, 9 PM",
        content: "Mari was locked out and let in.",
        rangeStartIndex: 1,
        rangeEndIndex: 10,
      }),
      createChatSummaryEntry({
        id: "market",
        title: "Market day",
        content: "They went to market.",
        rangeStartIndex: 11,
        rangeEndIndex: 20,
      }),
    ];
    expect((await request.patch(`/api/chats/${id}/metadata`, { data: { summaryEntries: entries } })).ok()).toBeTruthy();
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
    });
    await page.addInitScript(
      ({ id, version }) => {
        localStorage.setItem("marinara-active-chat-id", id);
        localStorage.setItem("marinara:whats-new:seen-version", version);
      },
      { id, version },
    );
    await page.goto("/");
    const panel = await openChatSettingsTool(page, "chat-summary");

    // The row shows the timeframe next to the range.
    const harbor = panel.locator('[data-summary-entry-id="harbor"]');
    await expect(harbor.getByText(/Day 1, 9 PM/).first()).toBeVisible();

    // Summary headers: off by default, a chat can turn them on, and Save as default promotes that.
    const headers = panel.getByLabel("Summary headers & present range", { exact: true });
    const headerSettings = headers.locator("xpath=../following-sibling::div[1]");
    await headers.scrollIntoViewIfNeeded();
    await expect(headers).not.toBeChecked();
    await expect(headerSettings.getByText("Using global default (off)", { exact: true })).toBeVisible();
    await headers.check();
    await expect(headerSettings.getByText("This chat only", { exact: true })).toBeVisible();
    await expect
      .poll(async () => (await (await request.get(`/api/chats/${id}`)).json()).metadata.summaryIncludeHeaders)
      .toBe(true);
    await page.screenshot({ path: info.outputPath("summary-headers-override.png") });
    await headerSettings.getByRole("button", { name: "Reset (off)", exact: true }).click();
    await expect(headers).not.toBeChecked();
    await headers.check();
    await headerSettings.getByRole("button", { name: "Save as default", exact: true }).click();
    await expect(headerSettings.getByText("Using global default (on)", { exact: true })).toBeVisible();
    await expect
      .poll(async () => {
        const resp = await request.get("/api/app-settings/chat-summary-prompts");
        return JSON.parse((await resp.json()).value).includeSummaryHeaders;
      })
      .toBe(true);

    // Read behind sits under the interval, which counts messages.
    const readBehind = panel.getByText("Read behind", { exact: true });
    await readBehind.scrollIntoViewIfNeeded();
    await expect(readBehind).toBeVisible();
    await page.screenshot({ path: info.outputPath("summary-read-behind.png") });

    // The editor sets a timeframe.
    const market = panel.locator('[data-summary-entry-id="market"]');
    await market.getByRole("button", { name: "Edit summary entry", exact: true }).click();
    const timeframe = panel.getByPlaceholder("Story timeframe (optional), e.g. Day 1, evening", { exact: true });
    await timeframe.fill("Day 2, morning");
    await page.screenshot({ path: info.outputPath("summary-timeframe-editor.png") });
    await panel.getByRole("button", { name: "Save", exact: true }).click();
    // The row reads the saved entry back from the server.
    await expect(market.getByText(/Day 2, morning/).first()).toBeVisible();
  } finally {
    await request.put("/api/app-settings/chat-summary-prompts", { data: { value: priorGlobalValue } });
    await request.delete(`/api/chats/${id}?force=true`);
  }
});
