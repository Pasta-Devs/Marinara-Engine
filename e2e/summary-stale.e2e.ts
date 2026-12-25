import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createChatSummaryEntry, type ChatSummaryEntry } from "@marinara-engine/shared";
import { waitForPickerWindow } from "./character-picker.js";
import { seedUIState } from "./ui-state-fixture.js";
import { openChatSettingsTool } from "./chat-settings-tools.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

// #10996: a summary whose messages were edited, swiped or deleted since it was written shows "Messages changed",
// with Re-summarize and Keep as is. Re-summarizing a summary edited by hand asks first.
test("chat summary marks entries whose messages changed", async ({ page, request }, info) => {
  test.skip(info.project.name === "mobile-webkit", "Desktop and mobile Chromium cover these controls.");
  const character = await request.post("/api/characters", { data: { data: { name: "Maukie", first_mes: "" } } });
  expect(character.ok()).toBeTruthy();
  const characterId = ((await character.json()) as { id: string }).id;
  const created = await request.post("/api/chats", {
    data: { name: "Stale summaries #10996", mode: "roleplay", characterIds: [characterId] },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  const readEntries = async () =>
    ((await (await request.get(`/api/chats/${id}`)).json()).metadata.summaryEntries ?? []) as ChatSummaryEntry[];
  try {
    const messageIds: string[] = [];
    for (const [index, content] of [
      "Maukie reaches the harbor at dawn.",
      "The harbor master waves her through.",
      "At the market Maukie haggles for rope.",
      "She pays double and leaves.",
    ].entries()) {
      const response = await request.post(`/api/chats/${id}/messages`, {
        data: { role: index % 2 ? "assistant" : "user", characterId: index % 2 ? characterId : null, content },
      });
      expect(response.ok()).toBeTruthy();
      messageIds.push(((await response.json()) as { id: string }).id);
    }
    const entries = [
      createChatSummaryEntry({
        id: "harbor",
        title: "The harbor",
        content: "Maukie arrives at the harbor.",
        rangeStartIndex: 1,
        rangeEndIndex: 2,
        messageIds: messageIds.slice(0, 2),
        messageCount: 2,
      }),
      {
        ...createChatSummaryEntry({
          id: "market",
          title: "The market",
          content: "Maukie buys rope, fixed by hand.",
          rangeStartIndex: 3,
          rangeEndIndex: 4,
          messageIds: messageIds.slice(2, 4),
          messageCount: 2,
        }),
        editedByHand: true,
      },
    ];
    expect((await request.patch(`/api/chats/${id}/metadata`, { data: { summaryEntries: entries } })).ok()).toBeTruthy();
    // Entries from before this feature start being tracked on the first check; edits after it show.
    const first = await request.get(`/api/chats/${id}/summary-entries/stale`);
    expect(await first.json()).toEqual({ staleEntryIds: [] });
    for (const [messageId, content] of [
      [messageIds[1]!, "The harbor master turns her away."],
      [messageIds[3]!, "She steals the rope instead."],
    ] as const) {
      expect((await request.patch(`/api/chats/${id}/messages/${messageId}`, { data: { content } })).ok()).toBeTruthy();
    }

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

    const harbor = panel.locator('[data-summary-entry-id="harbor"]');
    const market = panel.locator('[data-summary-entry-id="market"]');
    for (const row of [harbor, market]) {
      await expect(row.getByText("Messages changed", { exact: true })).toBeVisible();
    }
    const resummarizeMarket = market.getByRole("button", { name: "Re-summarize The market", exact: true });
    if (info.project.name.startsWith("mobile")) {
      // Phone tap targets: at least 44px tall.
      expect((await resummarizeMarket.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await market.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("messages-changed.png") });

    // Keep as is: the badge goes, the text stays.
    await harbor.getByRole("button", { name: "Keep The harbor as is", exact: true }).click();
    await expect(harbor.getByText("Messages changed", { exact: true })).toHaveCount(0);
    expect((await readEntries()).find((entry) => entry.id === "harbor")?.content).toBe("Maukie arrives at the harbor.");
    expect(await (await request.get(`/api/chats/${id}/summary-entries/stale`)).json()).toEqual({
      staleEntryIds: ["market"],
    });

    // Re-summarize on a summary edited by hand asks first; Cancel sends nothing.
    let resummarizeRequests = 0;
    await page.route(`**/api/chats/${id}/summary-entries/market/resummarize`, async (route) => {
      resummarizeRequests += 1;
      // Stands in for the model: Keep makes the entry current on the server, then the new text is saved there too,
      // so the chat refetch after Re-summarize reads what the reply said.
      expect(
        (
          await request.patch(`/api/chats/${id}/summary-entries`, { data: { operation: "keep", entryId: "market" } })
        ).ok(),
      ).toBeTruthy();
      const rewritten = (await readEntries()).map((entry) =>
        entry.id === "market" ? { ...entry, content: "Maukie steals the rope.", editedByHand: undefined } : entry,
      );
      expect(
        (await request.patch(`/api/chats/${id}/metadata`, { data: { summaryEntries: rewritten } })).ok(),
      ).toBeTruthy();
      await route.fulfill({ json: await (await request.get(`/api/chats/${id}`)).json() });
    });
    await resummarizeMarket.click();
    // The Chat Settings window is a dialog too, so the confirm is picked by its question.
    const dialog = page.getByRole("dialog").filter({ hasText: "Re-summarize “The market”?" });
    await expect(dialog.getByText("Re-summarize “The market”?", { exact: true })).toBeVisible();
    await expect(dialog.getByText(/edits made to it by hand are replaced/u)).toBeVisible();
    await page.screenshot({ path: info.outputPath("resummarize-confirm.png") });
    await waitForPickerWindow(dialog);
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(resummarizeRequests).toBe(0);

    await resummarizeMarket.click();
    await waitForPickerWindow(dialog);
    await dialog.getByRole("button", { name: "Re-summarize", exact: true }).click();
    await expect.poll(() => resummarizeRequests).toBe(1);
    await expect(market.getByText("Messages changed", { exact: true })).toHaveCount(0);
    await market.getByRole("button", { name: "Expand summary entry", exact: true }).click();
    await expect(market.getByText("Maukie steals the rope.", { exact: true })).toBeVisible();
    await market.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("after-resummarize.png") });
  } finally {
    await request.delete(`/api/chats/${id}?force=true`);
    await request.delete(`/api/characters/${characterId}`);
  }
});
