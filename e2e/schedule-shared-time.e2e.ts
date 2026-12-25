// Shared time (#10508): a schedule links other characters, so Schedule AI plans the week around theirs. The schedule
// editor lists every link once, seen from this character, whichever card stores it; edits go back to that card, new
// links from the character picker go on this one, and the Character Editor's Weekly schedule card names them.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { CONVERSATION_SCHEDULE_DAYS, type ConversationScheduleLink, type WeekSchedule } from "@marinara-engine/shared";
import { waitForPickerWindow } from "./character-picker.js";
import { openEditorSection } from "./editor-sections.js";
import { chooseOption } from "./select-field.js";
import { clickTopbarPanel, waitForSidebar } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;
const schedule: WeekSchedule = {
  weekStart: "2026-01-05T00:00:00.000Z",
  talkativeness: 50,
  inactivityThresholdMinutes: 60,
  days: Object.fromEntries(
    CONVERSATION_SCHEDULE_DAYS.map((day) => [day, [{ time: "00:00-00:00", activity: "Patrol", status: "online" }]]),
  ),
};

/** Create a character and record its id at once, so cleanup also covers it when a later step fails. */
async function createCharacter(
  request: APIRequestContext,
  ids: string[],
  name: string,
  extensions: Record<string, unknown>,
) {
  const response = await request.post("/api/characters", { data: { data: { name, extensions } } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const id = ((await response.json()) as { id: string }).id;
  ids.push(id);
  return id;
}

async function savedLinks(request: APIRequestContext, id: string) {
  const saved = await (await request.get(`/api/characters/${id}`)).json();
  const data = typeof saved.data === "string" ? JSON.parse(saved.data) : saved.data;
  return (data.extensions?.conversationScheduleLinks ?? []) as ConversationScheduleLink[];
}

async function openScheduleEditor(page: Page, prefix: string, name: string) {
  await waitForSidebar(page);
  await page.getByRole("button", { name: "Character Schedule Manager", exact: true }).click();
  const manager = page.getByRole("dialog", { name: "Character schedule manager", exact: true });
  await manager.getByPlaceholder("Search characters", { exact: true }).fill(prefix);
  await manager.getByRole("button", { name: `Edit ${name} schedule`, exact: true }).click();
  const editor = page.getByRole("dialog", { name: `Edit ${name} Schedule`, exact: true });
  await waitForPickerWindow(editor);
  return { manager, editor };
}

test("schedule editor links characters' schedules in Shared time", async ({ page, request }, info) => {
  const prefix = `Shared ${info.project.name} ${Date.now().toString(36)}`;
  const [emma, jean, kitty, logan] = ["Emma", "Jean", "Kitty", "Logan"].map((name) => `${prefix} ${name}`) as [
    string,
    string,
    string,
    string,
  ];
  const ids: string[] = [];
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    const jeanId = await createCharacter(request, ids, jean, { conversationSchedule: schedule });
    const emmaId = await createCharacter(request, ids, emma, {
      conversationSchedule: schedule,
      conversationScheduleLinks: [{ characterId: jeanId, kind: "follows", note: "Same squad" }],
    });
    // Kitty's card holds a link to Emma; Emma's editor shows and edits it there.
    const kittyId = await createCharacter(request, ids, kitty, {
      conversationSchedule: schedule,
      conversationScheduleLinks: [{ characterId: emmaId, kind: "together", note: "Roommates" }],
    });
    const loganId = await createCharacter(request, ids, logan, {});
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: true, rightPanelOpen: false });
    await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), version);
    await page.goto("/");

    const { manager, editor } = await openScheduleEditor(page, prefix, emma);
    const section = editor.locator("details").filter({ has: page.getByText("Shared time", { exact: true }) });
    // Closed, the section names everyone this schedule is linked with.
    await expect(section.locator("summary")).toContainText(jean);
    await expect(section.locator("summary")).toContainText(kitty);
    await section.getByText("Shared time", { exact: true }).click();

    const jeanRow = section.getByRole("listitem").filter({ hasText: jean });
    await expect(jeanRow.getByRole("combobox", { name: "Link type", exact: true })).toHaveAttribute(
      "data-value",
      "follows",
    );
    await expect(jeanRow.getByText(`${emma} fits around ${jean}'s schedule.`, { exact: true })).toBeVisible();
    await expect(jeanRow.getByRole("textbox")).toHaveValue("Same squad");

    // A link stored on Kitty's card shows like Emma's own, editable.
    const kittyRow = section.getByRole("listitem").filter({ hasText: kitty });
    await expect(kittyRow.getByRole("combobox", { name: "Link type", exact: true })).toHaveAttribute(
      "data-value",
      "together",
    );
    await expect(kittyRow.getByRole("textbox")).toHaveValue("Roommates");
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("shared-time-seeded.png"), animations: "disabled" });

    // Add Logan from the character picker; the picker leaves Emma herself out.
    await section.getByRole("button", { name: "Link characters", exact: true }).click();
    const picker = page.getByRole("dialog", { name: /^Link characters( · \d+)?$/ });
    await waitForPickerWindow(picker);
    await picker.getByRole("searchbox").fill(prefix);
    await expect(picker.locator("[data-pick-row]").filter({ hasText: emma })).toHaveCount(0);
    await picker.locator("[data-pick-row]").filter({ hasText: logan }).first().click();
    await picker.press("Escape");
    await expect(picker).toHaveCount(0);

    const loganRow = section.getByRole("listitem").filter({ hasText: logan });
    await expect(loganRow.getByRole("combobox", { name: "Link type", exact: true })).toHaveAttribute(
      "data-value",
      "together",
    );
    await loganRow.getByRole("textbox").fill("Bar on Fridays");
    await chooseOption(page, jeanRow.getByRole("combobox", { name: "Link type", exact: true }), "Leads");
    // Emma follows Kitty now: Kitty's card stores it as Kitty leading Emma.
    await chooseOption(page, kittyRow.getByRole("combobox", { name: "Link type", exact: true }), "Follows");
    await kittyRow.getByRole("textbox").fill("Roommates; Kitty sets the house rules");
    await expect(jeanRow.getByText(`${jean} fits around ${emma}'s schedule.`, { exact: true })).toBeVisible();
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("shared-time-edited.png"), animations: "disabled" });

    await editor.getByRole("button", { name: "Save schedule", exact: true }).click();
    await expect(editor).toBeHidden();
    await expect
      .poll(() => savedLinks(request, emmaId))
      .toEqual([
        { characterId: jeanId, kind: "leads", note: "Same squad" },
        { characterId: loganId, kind: "together", note: "Bar on Fridays" },
      ]);
    // The Kitty edit is saved on Kitty's card, turned around.
    await expect
      .poll(() => savedLinks(request, kittyId))
      .toEqual([{ characterId: emmaId, kind: "leads", note: "Roommates; Kitty sets the house rules" }]);

    // The Character Editor's Weekly schedule card names the linked characters.
    await manager.getByRole("button", { name: "Close Character schedule manager", exact: true }).click();
    await expect(manager).toBeHidden();
    await clickTopbarPanel(page, "characters");
    await page.getByText(emma, { exact: true }).first().click();
    await openEditorSection(page, "Conversation");
    const summary = page.getByText(/^Shared time with /);
    for (const name of [jean, kitty, logan]) await expect(summary).toContainText(name);
    // The section jump scrolls smoothly and can land after a first scroll, so scroll until the card stays in view.
    await expect
      .poll(async () => {
        await summary.scrollIntoViewIfNeeded();
        return summary.evaluate(
          (element) =>
            new Promise<boolean>((resolve) =>
              setTimeout(() => {
                const bounds = element.getBoundingClientRect();
                resolve(bounds.top >= 0 && bounds.bottom <= window.innerHeight);
              }, 300),
            ),
        );
      })
      .toBe(true);
    await page.screenshot({ path: info.outputPath("weekly-schedule-card.png"), animations: "disabled" });

    // The Character Editor opens the same editor and saves links straight to the card: drop Logan there.
    await page.getByRole("button", { name: "Edit schedule", exact: true }).click();
    const cardEditor = page.getByRole("dialog", { name: `Edit ${emma} Schedule`, exact: true });
    await waitForPickerWindow(cardEditor);
    const cardSection = cardEditor.locator("details").filter({ has: page.getByText("Shared time", { exact: true }) });
    await cardSection.getByText("Shared time", { exact: true }).click();
    await cardSection.getByRole("button", { name: `Remove ${logan}`, exact: true }).click();
    await expect(cardSection.getByRole("listitem").filter({ hasText: logan })).toHaveCount(0);
    await cardEditor.getByRole("button", { name: "Save schedule", exact: true }).click();
    await expect(cardEditor).toBeHidden();
    await expect
      .poll(() => savedLinks(request, emmaId))
      .toEqual([{ characterId: jeanId, kind: "leads", note: "Same squad" }]);
    await expect(summary).not.toContainText(logan);
    await expect(summary).toContainText(jean);
  } finally {
    for (const id of ids) await request.delete(`/api/characters/${id}`);
  }
});

// Saving a changed schedule that others plan around offers to redraft them (the editor keeps the edited character fixed).
test("saving a changed schedule offers to redraft the characters that follow it", async ({ page, request }, info) => {
  const prefix = `Redraft ${info.project.name} ${Date.now().toString(36)}`;
  const [lead, follower] = ["Lead", "Follower"].map((name) => `${prefix} ${name}`) as [string, string];
  const ids: string[] = [];
  const generated: Array<{ characterIds: string[]; forceRefresh: boolean }> = [];
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await page.route("**/api/conversation/schedule/generate", async (route) => {
      const body = route.request().postDataJSON() as { characterIds: string[]; forceRefresh: boolean };
      generated.push(body);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await route.fulfill({ json: { results: { [body.characterIds[0]!]: { status: "generated" } } } });
    });
    const leadId = await createCharacter(request, ids, lead, { conversationSchedule: schedule });
    const followerId = await createCharacter(request, ids, follower, {
      conversationSchedule: schedule,
      conversationScheduleLinks: [{ characterId: leadId, kind: "follows" }],
    });
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: true, rightPanelOpen: false });
    await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), version);
    await page.goto("/");

    const { editor } = await openScheduleEditor(page, prefix, lead);
    await editor
      .locator("section")
      .filter({ hasText: /^Monday/ })
      .getByRole("button")
      .first()
      .click();
    await editor.getByRole("textbox", { name: "Monday block activity", exact: true }).fill("New patrol route");
    await editor.getByRole("button", { name: "Save schedule", exact: true }).click();

    await expect(editor.getByText(`${follower} plans around this schedule.`, { exact: true })).toBeVisible();
    await expect(editor.getByRole("button", { name: "Save schedule", exact: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("redraft-panel.png"), animations: "disabled" });
    await editor.getByRole("button", { name: "Redraft 1 linked schedule", exact: true }).click();
    await expect(editor.getByRole("button", { name: "Stop", exact: true })).toBeVisible();
    await page.screenshot({ path: info.outputPath("redraft-panel-running.png"), animations: "disabled" });
    await expect(editor.getByRole("button", { name: "Done", exact: true })).toBeVisible();
    expect(generated).toEqual([{ characterIds: [followerId], forceRefresh: true, timeZone: expect.anything() }]);
    await editor.getByRole("button", { name: "Done", exact: true }).click();
    await expect(editor).toBeHidden();
  } finally {
    for (const id of ids) await request.delete(`/api/characters/${id}`);
  }
});

test("the link picker lists the open chat's characters first", async ({ page, request }, info) => {
  const prefix = `Pinned ${info.project.name} ${Date.now().toString(36)}`;
  const [host, guest, stranger] = ["Host", "Guest", "Stranger"].map((name) => `${prefix} ${name}`) as [
    string,
    string,
    string,
  ];
  const ids: string[] = [];
  let chatId: string | null = null;
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    const hostId = await createCharacter(request, ids, host, { conversationSchedule: schedule });
    const guestId = await createCharacter(request, ids, guest, {});
    await createCharacter(request, ids, stranger, {});
    const chatResponse = await request.post("/api/chats", {
      data: { name: `${prefix} chat`, mode: "conversation", characterIds: [hostId, guestId] },
    });
    expect(chatResponse.ok(), await chatResponse.text()).toBeTruthy();
    chatId = ((await chatResponse.json()) as { id: string }).id;
    // When this is the server's only Conversation chat, its first-visit Help opens over the schedule editor
    // unless the mode's Help counts as seen.
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: true,
      rightPanelOpen: false,
      chatHelpSeenModes: ["conversation"],
    });
    await page.addInitScript(
      ({ chatId, version }) => {
        localStorage.setItem("marinara-active-chat-id", chatId);
        localStorage.setItem("marinara:whats-new:seen-version", version);
      },
      { chatId, version },
    );
    await page.goto("/");

    const { editor } = await openScheduleEditor(page, prefix, host);
    const section = editor.locator("details").filter({ has: page.getByText("Shared time", { exact: true }) });
    await section.getByText("Shared time", { exact: true }).click();
    await section.getByRole("button", { name: "Link characters", exact: true }).click();
    const picker = page.getByRole("dialog", { name: /^Link characters( · \d+)?$/ });
    await waitForPickerWindow(picker);
    await picker.getByRole("searchbox").fill(prefix);

    // The chat's other character sits in "In this chat" on top, once; everyone else follows.
    await expect(picker.getByText("In this chat", { exact: true })).toBeVisible();
    const rows = picker.locator("[data-pick-row]");
    await expect(rows.first()).toContainText(guest);
    await expect(rows.filter({ hasText: guest })).toHaveCount(1);
    await expect(rows.filter({ hasText: stranger })).toHaveCount(1);
    await expect(rows.filter({ hasText: host })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("link-picker-in-this-chat.png"), animations: "disabled" });
  } finally {
    if (chatId) await request.delete(`/api/chats/${chatId}`);
    for (const id of ids) await request.delete(`/api/characters/${id}`);
  }
});
