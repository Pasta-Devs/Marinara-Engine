// #11134: Open on an Active Context row lands on that entry, and an editor that is already open moves to the next one.
import { test, expect, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { openChatSettingsTool } from "./chat-settings-tools.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

async function addEntries(request: APIRequestContext, bookId: string, prefix: string) {
  // Enough entries that a late one sits below the fold unless the editor scrolls to it.
  const entries: Array<{ id: string; name: string }> = [];
  for (let index = 1; index <= 30; index++) {
    const name = `${prefix} ${String(index).padStart(2, "0")}`;
    entries.push(
      await (
        await request.post(`/api/lorebooks/${bookId}/entries`, {
          data: { name, content: "Short.", constant: true, order: index },
        })
      ).json(),
    );
  }
  return entries;
}

/** Asks the open editor for an entry the way every opener does, or for a field as the reply checkup does. */
async function requestEntry(page: Page, bookId: string, entryId: string) {
  await openLorebook(page, bookId, { initialTab: "entries", entryId });
}

async function openLorebook(page: Page, bookId: string, options: Record<string, string>) {
  await page.evaluate(
    async (args) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openLorebookDetail(args.bookId, args.options);
    },
    { bookId, options },
  );
}

const CONTENT_PLACEHOLDER = "The content that will be injected into the prompt when this entry activates…";

/**
 * Edits an open entry while its saves fail, asks for another entry, and expects the editor to stay on the edited one
 * with the text still there. Saves work again afterwards.
 */
async function expectEditHeld(page: Page, bookId: string, entryId: string, text: string, ask: () => Promise<void>) {
  const row = page.locator(`[data-lorebook-entry-row-id="${entryId}"]`);
  const content = row.getByPlaceholder(CONTENT_PLACEHOLDER, { exact: true });
  const url = `**/api/lorebooks/${bookId}/entries/${entryId}`;
  let failedSaves = 0;
  await page.route(url, (route) => {
    if (route.request().method() !== "PATCH") return route.continue();
    failedSaves++;
    return route.fulfill({ status: 500, json: { error: "Save failed" } });
  });
  await content.fill(text);
  await ask();
  await expect.poll(() => failedSaves).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  await expect(row.getByRole("button", { name: "Collapse entry", exact: true })).toBeVisible();
  await expect(content).toHaveValue(text);
  await page.unroute(url);
}

async function savedContent(request: APIRequestContext, bookId: string, entryId: string) {
  const saved = (await (await request.get(`/api/lorebooks/${bookId}/entries`)).json()) as Array<{
    id: string;
    content: string;
  }>;
  return saved.find((entry) => entry.id === entryId)?.content;
}

async function expectEntryOpen(page: Page, entryId: string) {
  const row = page.locator(`[data-lorebook-entry-row-id="${entryId}"]`);
  await expect(row).toBeInViewport();
  await expect(row.getByRole("button", { name: "Collapse entry", exact: true })).toBeVisible();
}

for (const mode of ["roleplay", "conversation"] as const) {
  test(`${mode} Active Context opens the lorebook at the entry`, async ({ page, request }, testInfo) => {
    const book = await (await request.post("/api/lorebooks", { data: { name: "Open entry lore" } })).json();
    const other = await (await request.post("/api/lorebooks", { data: { name: "Other lore" } })).json();
    const entries = await addEntries(request, book.id, "Fact");
    const otherEntries = await addEntries(request, other.id, "Rumor");
    const target = entries[27]!;
    const next = entries[2]!;
    const chat = await (
      await request.post("/api/chats", { data: { name: "Open entry chat", mode, characterIds: [] } })
    ).json();
    try {
      expect(
        (await request.patch(`/api/chats/${chat.id}/metadata`, { data: { activeLorebookIds: [book.id] } })).ok(),
      ).toBeTruthy();
      await request.post(`/api/chats/${chat.id}/messages`, { data: { role: "assistant", content: "A quiet square." } });
      await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
      await seedUIState(page, {
        hasCompletedOnboarding: true,
        sidebarOpen: false,
        rightPanelOpen: false,
        chatHelpSeenModes: [mode],
      });
      await page.addInitScript(
        ({ id, version }) => {
          localStorage.setItem("marinara-active-chat-id", id);
          localStorage.setItem("marinara:whats-new:seen-version", version);
        },
        { id: chat.id, version },
      );
      await page.goto("/");

      const drawer = await openChatSettingsTool(page, "active-context");
      const open = drawer.getByRole("button", { name: `Open ${target.name} in Open entry lore`, exact: true });
      await open.scrollIntoViewIfNeeded();
      await open.click();
      await expectEntryOpen(page, target.id);
      await page.screenshot({ path: testInfo.outputPath(`active-context-open-entry-${mode}.png`) });

      // The editor stays mounted, so a later request (from any opener) has to move it: in this lorebook,
      await requestEntry(page, book.id, next.id);
      await expectEntryOpen(page, next.id);
      // the same entry again after it was collapsed,
      await page
        .locator(`[data-lorebook-entry-row-id="${next.id}"]`)
        .getByRole("button", { name: "Collapse entry", exact: true })
        .click();
      await requestEntry(page, book.id, next.id);
      await expectEntryOpen(page, next.id);
      // An open entry whose edits don't save stays open with them instead of losing them to the jump,
      await expectEditHeld(page, book.id, next.id, "Edited before the jump", () =>
        requestEntry(page, book.id, target.id),
      );
      // and once they save, the jump goes ahead.
      await requestEntry(page, book.id, target.id);
      await expectEntryOpen(page, target.id);
      await expect.poll(() => savedContent(request, book.id, next.id)).toBe("Edited before the jump");
      // An entry in another lorebook waits for the open entry's edits the same way.
      await expectEditHeld(page, book.id, target.id, "Edited before leaving", () =>
        requestEntry(page, other.id, otherEntries[26]!.id),
      );
      await requestEntry(page, other.id, otherEntries[26]!.id);
      await expectEntryOpen(page, otherEntries[26]!.id);
      await expect.poll(() => savedContent(request, book.id, target.id)).toBe("Edited before leaving");
      // The reply checkup's "lorebook budget" link moves the open editor to the Token Budget field.
      await openLorebook(page, book.id, { initialTab: "overview", field: "token-budget" });
      await expect(page.locator('[data-lorebook-field="token-budget"]')).toBeInViewport();
    } finally {
      await page.close();
      await request.delete(`/api/chats/${chat.id}?force=true`).catch(() => undefined);
      await request.delete(`/api/lorebooks/${book.id}`).catch(() => undefined);
      await request.delete(`/api/lorebooks/${other.id}`).catch(() => undefined);
    }
  });
}
