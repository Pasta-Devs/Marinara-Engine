import { expect, test, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { chooseFiles } from "./file-chooser.js";
import { openLibraryImport } from "./library-toolbar.js";
import { APP_VERSION, seedUIState } from "./ui-state-fixture.js";

/** Opens an import window from the store, as every Import button does. */
async function openImport(page: Page, modal: string, title: string) {
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
  await page.goto("/");
  await page.evaluate(async (type) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().openModal(type);
  }, modal);
  const sheet = page.getByRole("dialog", { name: title, exact: true });
  await waitForPickerWindow(sheet);
  return sheet;
}

const card = (name: string) => ({
  name: `${name}.json`,
  mimeType: "application/json",
  buffer: Buffer.from(
    JSON.stringify({
      spec: "chara_card_v2",
      spec_version: "2.0",
      data: { name, description: "Keeps the ledger.", tags: [] },
    }),
  ),
});

// #11687: a finished import that stayed open read as one that had not worked.
for (const [library, modal, title] of [
  ["character", "import-character", "Import character"],
  ["persona", "import-persona", "Import persona"],
] as const) {
  test(`a ${library} import closes its sheet when all came in and stays open when one failed`, async ({
    page,
    request,
  }, info) => {
    const names = ["Ada", "Bram", "Cato"].map((name) => `${name} ${library} ${info.project.name} ${Date.now()}`);
    const ids: string[] = [];
    page.on("response", async (response) => {
      if (!new URL(response.url()).pathname.endsWith("/import/st-character/batch")) return;
      const { results } = (await response.json()) as { results: Array<{ characterId?: string }> };
      ids.push(...results.flatMap((result) => result.characterId ?? []));
    });
    try {
      const sheet = await openImport(page, modal, title);
      const drop = sheet.getByText("Drop one or more files here or click to browse", { exact: true });
      const toast = page.locator("[data-sonner-toast]");

      await chooseFiles(drop, [card(names[0]!), { ...card("broken"), buffer: Buffer.from("{ not json") }]);
      await expect(sheet.getByText(`Imported "${names[0]}"`, { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(sheet.getByText("broken.json", { exact: true })).toBeVisible();
      await expect(sheet.getByText(/1\s+succeeded,\s+1\s+failed/u)).toBeVisible();
      await expect(toast.filter({ hasText: "Imported" })).toHaveCount(0);

      // One file is named, several are counted. Each choice imports once.
      await chooseFiles(drop, [card(names[1]!)]);
      await expect(toast.filter({ hasText: `Imported "${names[1]}"` })).toBeVisible({ timeout: 20_000 });
      await expect(sheet).toHaveCount(0);

      await openImport(page, modal, title);
      await chooseFiles(drop, [card(names[2]!), card(`${names[2]} twin`)]);
      await expect(toast.filter({ hasText: "Imported 2 items" })).toBeVisible({ timeout: 20_000 });
      await expect(sheet).toHaveCount(0);
      expect(ids).toHaveLength(4);
    } finally {
      const route = library === "persona" ? "/api/characters/personas/" : "/api/characters/";
      for (const id of ids) await request.delete(route + id);
    }
  });
}

test("a lorebook import closes its sheet, and stays open when entries had to move", async ({ page }) => {
  let notes: unknown[] = [{ kind: "positionMoved", from: "authorsNote", count: 2 }];
  await page.route("**/api/import/st-lorebook", (route) =>
    route.fulfill({ json: { success: true, name: "The Hold", entriesImported: 3, notes } }),
  );
  const sheet = await openImport(page, "import-lorebook", "Import lorebook");
  const drop = sheet.getByRole("button", { name: /^Drop one or more lorebook files/u });
  const file = { name: "hold.json", mimeType: "application/json", buffer: Buffer.from('{"entries":{}}') };
  await chooseFiles(drop, file);
  await expect(sheet.getByText('Imported "The Hold"', { exact: true })).toBeVisible();
  await expect(sheet.getByText(/2 entries set Before\/After Author's Note/u)).toBeVisible();

  notes = [];
  await chooseFiles(drop, file);
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: 'Imported "The Hold"' });
  await expect(toast).toContainText("Imported 3 entries.");
  await expect(sheet).toHaveCount(0);
});

test("a tools import lists every entry it left out, and closes its sheet when all came in", async ({
  page,
  request,
}, info) => {
  const id = `${info.project.name.replaceAll("-", "_")}_${Date.now()}`;
  const tool = (name: string) => ({ name, description: "Reads the ledger.", staticResult: "ok" });
  const file = (functions: unknown[]) => ({
    name: "tools.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ functions })),
  });
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
  try {
    await page.goto("/");
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openRightPanel("presets");
    });
    await page
      .getByRole("group", { name: "Presets", exact: true })
      .getByRole("button", { name: "Tools", exact: true })
      .click();
    const sheet = await openLibraryImport(page, "Import / Export tools", "Import tools from ZIP or JSON");
    const drop = sheet.getByRole("button", { name: /^Drop one or more tool files/u });

    await chooseFiles(drop, file([tool(`first_${id}`), { name: "undescribed" }, tool(`first_${id}`)]));
    await expect(sheet.getByText(`Imported "first_${id}"`, { exact: true })).toBeVisible();
    await expect(sheet.getByRole("listitem")).toHaveText([
      `• Entry 3 (first_${id}): A tool named "first_${id}" already exists.`,
      "• Entry 2: missing name or description.",
    ]);

    await chooseFiles(drop, file([tool(`second_${id}`)]));
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: `Imported "second_${id}"` })).toBeVisible();
    await expect(sheet).toHaveCount(0);
  } finally {
    const tools = (await (await request.get("/api/custom-tools")).json()) as Array<{ id: string; name: string }>;
    for (const made of tools.filter(({ name }) => name.endsWith(id))) {
      await request.delete(`/api/custom-tools/${made.id}`);
    }
  }
});

test("a SillyTavern import whose result cannot be read says so and can be closed", async ({ page }) => {
  const nothing = { characters: 0, chats: 0, groupChats: 0, presets: 0, lorebooks: 0, backgrounds: 0, personas: 0 };
  const ada = { id: "ada", path: "/made-up/ada.json", name: "Ada", modifiedAt: null, format: "json" };
  const unreadable = "The import ended, but its result could not be read.";
  let job: unknown = { id: "other", running: true, progress: null, result: null };
  let result: unknown = null;
  await page.route("**/api/import/st-bulk/status", (route) => route.fulfill({ json: { job } }));
  await page.route("**/api/import/st-bulk/scan", (route) =>
    route.fulfill({
      json: {
        success: true,
        dataDir: "/made-up",
        ...Object.fromEntries(Object.keys(nothing).map((kind) => [kind, []])),
        characters: [ada],
      },
    }),
  );
  await page.route("**/api/import/st-bulk/run", (route) =>
    route.fulfill({ contentType: "text/event-stream", body: `event: done\ndata: ${JSON.stringify(result)}\n\n` }),
  );

  // A window opened during an import follows it to its end.
  const sheet = await openImport(page, "st-bulk-import", "Import from SillyTavern");
  await expect(sheet.getByText("Importing your data...", { exact: true })).toBeVisible();
  job = { id: "other", running: false, progress: null, result: { success: true } };
  const close = sheet.getByRole("button", { name: "Close Import from SillyTavern", exact: true });
  await expect(sheet.getByText(unreadable)).toBeVisible();
  await expect(close).toBeEnabled();

  // So does the window that started one, and the import can be run again from there.
  job = null;
  await sheet.getByPlaceholder("/path/to/SillyTavern").fill("/made-up");
  await sheet.getByRole("button", { name: "Scan folder", exact: true }).click();
  const run = sheet.getByRole("button", { name: "Import selected", exact: true });
  await run.click();
  await expect(sheet.getByText(unreadable)).toBeVisible();
  await expect(close).toBeEnabled();

  result = { success: true, imported: { ...nothing, characters: 1 }, errors: [] };
  await run.click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: 'Imported "Ada"' })).toBeVisible();
  await expect(sheet).toHaveCount(0);
});
