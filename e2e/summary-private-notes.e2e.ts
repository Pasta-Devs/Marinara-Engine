import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createChatSummaryEntry, type ChatSummaryEntry } from "@marinara-engine/shared";
import { seedUIState } from "./ui-state-fixture.js";
import { openChatSettingsTool } from "./chat-settings-tools.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

// #10960: summaries keep private notes that only the named characters read. The panel shows them under their
// entry, edits their text and who knows them, and offers the setting as a global default with a per-chat override.
test("chat summary shows, edits and toggles private notes", async ({ page, request }, info) => {
  test.skip(info.project.name === "mobile-webkit", "Desktop and mobile Chromium cover these controls.");
  const priorGlobalResp = await request.get("/api/app-settings/chat-summary-prompts");
  const priorGlobalValue = priorGlobalResp.ok() ? ((await priorGlobalResp.json()).value ?? "") : "";
  const characterIds: string[] = [];
  for (const name of ["Maukie", "Pantalone"]) {
    const response = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
    expect(response.ok()).toBeTruthy();
    characterIds.push(((await response.json()) as { id: string }).id);
  }
  const [maukie, pantalone] = characterIds as [string, string];
  const created = await request.post("/api/chats", {
    data: { name: "Private notes #10960", mode: "roleplay", characterIds },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  const readEntries = async () =>
    ((await (await request.get(`/api/chats/${id}`)).json()).metadata.summaryEntries ?? []) as ChatSummaryEntry[];
  try {
    await request.put("/api/app-settings/chat-summary-prompts", {
      data: { value: JSON.stringify({ templates: [], activeTemplateId: null, privateNotes: false }) },
    });
    const entries = [
      createChatSummaryEntry({
        id: "ledger",
        title: "The ledger",
        content: "Maukie and Pantalone argued over the guild ledger.",
        rangeStartIndex: 1,
        rangeEndIndex: 10,
      }),
    ].map((entry) => ({
      ...entry,
      privateNotes: [{ characterIds: [maukie], text: "Maukie tore a page out of the ledger." }],
    }));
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

    // An opened entry shows its note under the summary, with who knows it.
    const ledger = panel.locator('[data-summary-entry-id="ledger"]');
    await ledger.getByRole("button", { name: "Expand summary entry", exact: true }).click();
    await expect(ledger.getByText("Known only to Maukie", { exact: true })).toBeVisible();
    await expect(ledger.getByText("Maukie tore a page out of the ledger.", { exact: true })).toBeVisible();
    await ledger.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("private-note-view.png") });

    // Edit: Pantalone learns it too, the text changes, and a second note is added for Pantalone alone.
    await ledger.getByRole("button", { name: "Edit summary entry", exact: true }).click();
    const noteText = ledger.getByLabel("What only these characters know", { exact: true });
    await expect(noteText).toHaveCount(1);
    await ledger.getByRole("button", { name: "Pantalone", exact: true }).first().click();
    await noteText.fill("Maukie tore a page out of the ledger, and Pantalone saw it.");
    await ledger.getByRole("button", { name: "Add private note", exact: true }).click();
    const saveButton = ledger.getByRole("button", { name: "Save", exact: true });
    await noteText.nth(1).fill("Pantalone kept the torn page.");
    // A note that names no one cannot be saved.
    await expect(ledger.getByText("Pick at least one character for each private note.", { exact: true })).toBeVisible();
    await expect(saveButton).toBeDisabled();
    await ledger.getByRole("button", { name: "Pantalone", exact: true }).nth(1).click();
    await expect(saveButton).toBeEnabled();
    await ledger.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("private-note-editor.png") });
    await saveButton.click();
    await expect
      .poll(async () => (await readEntries())[0]?.privateNotes)
      .toEqual([
        { characterIds: [maukie, pantalone], text: "Maukie tore a page out of the ledger, and Pantalone saw it." },
        { characterIds: [pantalone], text: "Pantalone kept the torn page." },
      ]);
    await expect(ledger.getByText("Known only to Maukie, Pantalone", { exact: true })).toBeVisible();

    // Deleting every note in Edit clears them on the server.
    await ledger.getByRole("button", { name: "Edit summary entry", exact: true }).click();
    await ledger.getByRole("button", { name: "Delete private note", exact: true }).first().click();
    await ledger.getByRole("button", { name: "Delete private note", exact: true }).first().click();
    await ledger.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(async () => (await readEntries())[0]?.privateNotes).toBeUndefined();

    // The setting: off by default, a chat can turn it on, and Save as default promotes that.
    const toggle = panel.getByLabel("Private notes", { exact: true });
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).not.toBeChecked();
    await toggle.check();
    await expect
      .poll(async () => (await (await request.get(`/api/chats/${id}`)).json()).metadata.summaryPrivateNotes)
      .toBe(true);
    await page.screenshot({ path: info.outputPath("private-notes-setting.png") });
    const toggleBlock = toggle.locator("xpath=../following-sibling::div[1]");
    await toggleBlock.getByRole("button", { name: "Save as default", exact: true }).click();
    await expect(toggleBlock.getByText("Using global default (on)", { exact: true })).toBeVisible();
    await expect
      .poll(async () => {
        const resp = await request.get("/api/app-settings/chat-summary-prompts");
        return JSON.parse((await resp.json()).value).privateNotes;
      })
      .toBe(true);
    await expect
      .poll(async () => (await (await request.get(`/api/chats/${id}`)).json()).metadata.summaryPrivateNotes ?? null)
      .toBeNull();

    // With notes on, the Summary Prompt card shows their prompt: edited in place, then reset to the built-in text.
    const readNotesPrompt = async () => {
      const resp = await request.get("/api/app-settings/chat-summary-prompts");
      return JSON.parse((await resp.json()).value).privateNotesPrompt ?? "";
    };
    const notesTab = panel.getByRole("tab", { name: "Private notes", exact: true });
    await notesTab.scrollIntoViewIfNeeded();
    await notesTab.click();
    await expect(panel.getByText("Using built-in default", { exact: true })).toBeVisible();
    await expect(panel.getByText(/Private notes: some events in the log/u)).toBeVisible();
    await notesTab
      .locator("xpath=ancestor::div[.//button[normalize-space()='Edit']][1]")
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    const promptField = panel.getByLabel("Private notes prompt", { exact: true });
    await promptField.fill("Write each note as the knower's own first-person recollection.");
    await panel.getByRole("button", { name: "Done", exact: true }).click();
    await expect.poll(readNotesPrompt).toBe("Write each note as the knower's own first-person recollection.");
    await expect(panel.getByText("Custom override", { exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("private-notes-prompt.png") });
    await panel.getByRole("button", { name: "Reset to default", exact: true }).click();
    await expect.poll(readNotesPrompt).toBe("");
    await expect(panel.getByText("Using built-in default", { exact: true })).toBeVisible();
  } finally {
    await request.put("/api/app-settings/chat-summary-prompts", { data: { value: priorGlobalValue } });
    await request.delete(`/api/chats/${id}?force=true`);
    for (const characterId of characterIds) await request.delete(`/api/characters/${characterId}`);
  }
});
