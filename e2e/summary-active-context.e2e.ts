import { expect, test, type Page } from "@playwright/test";
import { createChatSummaryEntry, DEFAULT_ADVANCED_MEMORY_SETTINGS } from "@marinara-engine/shared";
import { createChat, openChat } from "./chat-fixture.js";
import { chatSettingsDrawer, openChatSettingsTool } from "./chat-settings-tools.js";

// #11136: Active context lists the Chat summary entries the latest Roleplay reply used, like lorebook entries:
// recalled (older) ones above recent ones, with the Vector score, private-note owners and an Open that lands on
// the entry in the Chat summary panel.
test("active context shows the chat summaries the last reply used", async ({ page, request }, info) => {
  test.skip(info.project.name === "mobile-webkit", "Desktop and mobile Chromium cover this panel.");
  const characterIds: string[] = [];
  for (const name of ["Hope", "Fel"]) {
    const response = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
    expect(response.ok()).toBeTruthy();
    characterIds.push(((await response.json()) as { id: string }).id);
  }
  const [hope] = characterIds as [string, string];
  const summaryEntries = [
    createChatSummaryEntry({
      id: "arrival",
      title: "Arrival at the Mansion",
      timeframe: "Day 2",
      content: "Hope and Fel arrived at the mansion in the rain.",
      rangeStartIndex: 1,
      rangeEndIndex: 2,
    }),
    ...Array.from({ length: 11 }, (_, index) =>
      createChatSummaryEntry({
        id: `chapter-${index + 1}`,
        title: `Chapter ${index + 1}`,
        content: `What happened in chapter ${index + 1}.`,
        rangeStartIndex: index * 2 + 3,
        rangeEndIndex: index * 2 + 4,
      }),
    ),
    {
      ...createChatSummaryEntry({
        id: "scratches",
        title: "Scratches on the Walls",
        timeframe: "Day 12",
        content: "Fel found scratches on the cellar walls.",
        rangeStartIndex: 25,
        rangeEndIndex: 26,
      }),
      privateNotes: [{ characterIds: [hope], text: "Hope made the scratches herself." }],
    },
    createChatSummaryEntry({
      id: "danger",
      title: "Danger Room session",
      timeframe: "Day 13",
      content: "They trained in the Danger Room until dawn.",
      rangeStartIndex: 27,
      rangeEndIndex: 28,
    }),
  ];
  const turns = Array.from({ length: 28 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    characterId: index % 2 === 0 ? null : hope,
    content: `Turn ${index + 1}`,
  }));
  const chat = await createChat(request, {
    name: "Summaries in Active context #11136",
    mode: "roleplay",
    characterIds,
    metadata: { summaryEntries },
    messages: [
      ...turns,
      { role: "user", content: "What happened in the cellar?" },
      {
        role: "assistant",
        characterId: hope,
        content: "Nothing you need to worry about.",
        // What a reply records since #11136: Semantic retrieval kept the newest two and recalled the arrival.
        extra: {
          chatSummaryScan: {
            entries: [
              { id: "scratches", reason: "recent" },
              { id: "danger", reason: "recent" },
              { id: "arrival", reason: "recalled", score: 0.312 },
            ],
          },
        },
      },
    ],
  });
  const openActiveContext = async (target: Page) => {
    const drawer = await openChatSettingsTool(target, "active-context");
    const section = drawer.locator('[data-component="ActiveChatSummaryContent"]');
    await expect(section).toBeVisible();
    return { drawer, section };
  };

  try {
    await openChat(page, chat.id);
    const { drawer, section } = await openActiveContext(page);

    // The source row in the top list, and the section's own count line.
    await expect(drawer.getByRole("button", { name: /^Chat summary\s*3 in use$/u })).toBeVisible();
    await expect(section.getByText(/^3 in use • ~[\d,]+ tokens$/u)).toBeVisible();

    // Recalled (older) first, then the recent ones in story order.
    const rows = section.locator("[data-active-summary-id]");
    await expect(rows).toHaveCount(3);
    expect(await rows.evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-active-summary-id")))).toEqual(
      ["arrival", "scratches", "danger"],
    );
    const arrival = section.locator('[data-active-summary-id="arrival"]');
    await expect(arrival.getByText("RECALLED", { exact: true })).toBeVisible();
    await expect(arrival.getByText("Vector 0.312", { exact: true })).toBeVisible();
    await expect(arrival.getByText("Semantic vector match: 0.312", { exact: true })).toBeVisible();
    await expect(arrival.getByText("#1–#2", { exact: true })).toBeVisible();
    await expect(arrival.getByText("Chat summary · semantic · Day 2", { exact: true })).toBeVisible();
    const scratches = section.locator('[data-active-summary-id="scratches"]');
    await expect(scratches.getByText("RECENT", { exact: true })).toBeVisible();
    await expect(scratches.getByText("#25–#26", { exact: true })).toBeVisible();
    await expect(scratches.getByText("Known only to Hope", { exact: true })).toBeVisible();

    // A click opens the summary text and its notes, like a lorebook entry.
    await scratches.getByRole("button", { name: "Scratches on the Walls", exact: true }).click();
    await expect(scratches.getByText("Fel found scratches on the cellar walls.", { exact: true })).toBeVisible();
    await expect(scratches.getByText("Hope made the scratches herself.", { exact: false })).toBeVisible();
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("active-context-summaries.png") });

    // Open goes to that entry in the Chat summary panel, opened: first with the panel closed, then again for a
    // late entry while it is open, when the panel is already mounted and must still scroll to it.
    const summaryDrawer = chatSettingsDrawer(page, "chat-summary");
    await arrival.getByRole("button", { name: "Open Arrival at the Mansion in Chat summary", exact: true }).click();
    const arrivalEntry = summaryDrawer.locator('[data-summary-entry-id="arrival"]');
    await expect(arrivalEntry.getByRole("button", { name: "Collapse summary entry", exact: true })).toBeVisible();
    await expect(arrivalEntry).toBeInViewport();
    await scratches.getByRole("button", { name: "Open Scratches on the Walls in Chat summary", exact: true }).click();
    const entry = summaryDrawer.locator('[data-summary-entry-id="scratches"]');
    await expect(entry.getByRole("button", { name: "Collapse summary entry", exact: true })).toBeVisible();
    await expect(entry).toBeInViewport();
    // Still there once every scroll has settled, so a late section scroll can't have taken it away.
    await page.waitForTimeout(1_000);
    await expect(entry).toBeInViewport();
    await page.screenshot({ path: info.outputPath("open-lands-on-entry.png") });

    // With Chat summary popped out into its own window, Open opens that window at the entry instead.
    const summaryWindowId = "drawer:chat-settings:roleplay-chat-summary";
    const poppedOut = await request.patch(`/api/chats/${chat.id}/metadata`, {
      data: { windowLayout: { version: 1, windows: {}, detached: [summaryWindowId] } },
    });
    expect(poppedOut.ok()).toBeTruthy();
    await page.reload();
    const detachedRows = (await openActiveContext(page)).section;
    await detachedRows
      .locator('[data-active-summary-id="danger"]')
      .getByRole("button", { name: "Open Danger Room session in Chat summary", exact: true })
      .click();
    const summaryWindow = page.locator(`.mari-window[data-window="${summaryWindowId}"]`);
    const danger = summaryWindow.locator('[data-summary-entry-id="danger"]');
    await expect(danger.getByRole("button", { name: "Collapse summary entry", exact: true })).toBeVisible();
    await expect(danger).toBeInViewport();
    await page.screenshot({ path: info.outputPath("open-in-popped-out-window.png") });

    // A reply from before #11136 has no record: every enabled summary, marked as an estimate.
    const older = await request.post(`/api/chats/${chat.id}/messages`, {
      data: { role: "assistant", characterId: hope, content: "An older-style reply." },
    });
    expect(older.ok()).toBeTruthy();
    await page.reload();
    const estimate = (await openActiveContext(page)).section;
    await expect(estimate.getByText("An estimate until the next reply records which summaries it used.")).toBeVisible();
    await expect(estimate.getByText("ALWAYS", { exact: true })).toHaveCount(14);

    // With Advanced Memory on, one line and no rows.
    const patched = await request.patch(`/api/chats/${chat.id}/metadata`, {
      data: { advancedMemory: { ...DEFAULT_ADVANCED_MEMORY_SETTINGS, enabled: true } },
    });
    expect(patched.ok()).toBeTruthy();
    await page.reload();
    const managed = (await openActiveContext(page)).section;
    await expect(
      managed.getByText("Advanced memory manages the summaries in this chat (14) and decides what each reply gets."),
    ).toBeVisible();
    await expect(managed.locator("[data-active-summary-id]")).toHaveCount(0);
    await managed.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("advanced-memory-line.png") });
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
    for (const characterId of characterIds) await request.delete(`/api/characters/${characterId}`);
  }
});
