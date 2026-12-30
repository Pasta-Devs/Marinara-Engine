import { chooseOption, pickerLabels } from "./select-field.js";
import { openJobSettings } from "./connections-panel.js";
import { waitForPickerWindow } from "./character-picker.js";
import { chooseFiles } from "./file-chooser.js";
import { expect, test, type Locator, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import { ttsConfigSchema } from "../packages/shared/src/types/tts.js";
import { SETTINGS_SECTION_BY_ID } from "../packages/shared/src/constants/settings-registry.js";
import { pressGlobalSearchShortcut, waitForSidebar } from "./topbar-navigation.js";
import { mockLoopbackAccess, seedUIState } from "./ui-state-fixture.js";

test.use({ serviceWorkers: "block" });
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test.beforeEach(async ({ page }) => {
  await mockLoopbackAccess(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "general",
    roleplayDisplayStyle: "classic",
    roleplayAvatarStyle: "none",
    speechToTextEnabled: false,
  });
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/capability-packages/installed", (route) => route.fulfill({ json: [] }));
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
});

test("Moved settings retain their controls and old section destinations", async ({ page }) => {
  expect(SETTINGS_SECTION_BY_ID.get("text-rules")?.id).toBe("text-scale");
  expect(SETTINGS_SECTION_BY_ID.get("game-playback")?.id).toBe("game-presentation");
  expect(SETTINGS_SECTION_BY_ID.get("profile-marinara")?.id).toBe("backup-export");
  expect(SETTINGS_SECTION_BY_ID.get("conversation-theme")?.id).toBe("chat-display");
  expect(SETTINGS_SECTION_BY_ID.get("image-generation")?.id).toBe("style-profiles");
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("tab", { name: "General", exact: true }).click();
  await expect(pane.locator("#settings-topic-text-rules, #settings-topic-game-playback")).toHaveCount(0);
  await pane.locator("#settings-topic-application").click();
  await expect(pane.locator("#settings-control-load-remote-message-images")).toBeVisible();
  await pane.getByRole("tab", { name: "General", exact: true }).click();
  await pane.locator("#settings-topic-input-editing").click();
  await expect(pane.locator("#settings-control-game-middle-mouse-navigation")).toBeVisible();
  await expect(pane.getByRole("switch", { name: "Double-click edits messages in Roleplay" })).toBeVisible();
  await expect(pane.locator("#settings-control-speech-to-text").getByRole("switch")).not.toBeChecked();
  for (const [query, section, control] of [
    ["Quote style", "text-scale", "quote-style"],
    ["Conversation Display", "chat-display", ""],
    ["Game auto-play segment delay", "game-presentation", "game-auto-play-delay"],
    ["Import profile", "backup-export", ""],
    ["Use drafts to guide replies", "input-editing", "guide-generations"],
    ["Automatic backups", "backup-export", ""],
    ["Optimize avatar storage", "storage-optimization", "avatar-storage-optimization"],
  ] as const) {
    await pane.getByRole("searchbox", { name: "Search all settings", exact: true }).fill(query);
    await pane.locator("#settings-search-results button").first().click();
    await expect(pane.locator(`#settings-section-${section}`)).toBeVisible();
    if (control) await expect(pane.locator(`#settings-control-${control}`)).toBeVisible();
  }
  await pane.getByRole("tab", { name: "Appearance", exact: true }).click();
  await pane.locator("#settings-topic-theme-library").click();
  await expect(pane.locator("#settings-section-theme-library")).toBeVisible();
  await expect(pane.getByRole("button", { name: "Create theme", exact: true })).toBeVisible();
  await pane.getByRole("tab", { name: "Data", exact: true }).click();
  await expect(pane.locator("#settings-topic-backup-export")).toBeVisible();
  await expect(pane.locator("#settings-topic-storage-optimization")).toBeVisible();
});

/**
 * What makes the visible text fields and pickers in `scope` differ from a bare field with the shared class. The search
 * field is skipped: the box around it has the look.
 */
const lookDifferences = (scope: Locator, compact = false) =>
  scope.evaluate((root, compact) => {
    const text =
      "input:not([type='checkbox'], [type='radio'], [type='range'], [type='color'], [type='file']), textarea";
    const look = (field: Element) => {
      const { fontFamily, fontSize, lineHeight, borderTopLeftRadius, borderTopWidth, borderTopColor, backgroundColor } =
        getComputedStyle(field);
      return { fontFamily, fontSize, lineHeight, borderTopLeftRadius, borderTopWidth, borderTopColor, backgroundColor };
    };
    return [...root.querySelectorAll<HTMLElement>(`${text}, button[role="combobox"]`)]
      .filter((field) => field.getClientRects().length > 0 && !field.parentElement!.closest(".mari-chrome-field"))
      .flatMap((field) => {
        const model = root.appendChild(document.createElement(field.tagName));
        model.className = `mari-chrome-field ${compact ? "mari-chrome-field--compact" : ""}`;
        const [shared, own] = [look(model), look(field)];
        model.remove();
        return (Object.keys(shared) as (keyof typeof shared)[])
          .filter((name) => own[name] !== shared[name])
          .map((name) => `${field.ariaLabel || field.id}: ${name} is ${own[name]}, not ${shared[name]}`);
      });
  }, compact);

test("Text fields and pickers in Settings and dialogs have the shared look", async ({ page }) => {
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  for (const [tab, topic, field] of [
    ["General", "application", "#settings-docs-language-select"],
    ["Images & video", "style-profiles", "textarea"],
    ["Images & video", "video-generation", "input"],
    ["Advanced", "request-timeouts", "input"],
  ] as const) {
    await pane.getByRole("tab", { name: tab, exact: true }).click();
    await pane.locator(`#settings-topic-${topic}`).click();
    const section = pane.locator(`#settings-section-${topic}`);
    await expect(section.locator(field).first()).toBeVisible();
    await expect.poll(() => lookDifferences(section, true), topic).toEqual([]);
  }

  const openModal = (type: string, props?: Record<string, unknown>) =>
    page.evaluate(
      async ({ type, props }) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().openModal(type, props);
      },
      { type, props },
    );
  const dialog = page.getByRole("dialog").filter({ visible: true });
  await openModal("create-lorebook");
  await expect(dialog.getByRole("combobox")).toBeVisible();
  // The first field has the focus, and its border shows that.
  await dialog.getByRole("textbox").first().blur();
  await expect.poll(() => lookDifferences(dialog)).toEqual([]);

  await openModal("create-connection", { service: "openai" });
  await dialog.locator("summary").click();
  const address = dialog.getByRole("textbox", { name: "Address", exact: true });
  await expect(address).toBeVisible();
  await address.focus();
  await address.blur();
  await expect.poll(() => lookDifferences(dialog)).toEqual([]);
});

test("Images and video remain configurable without Illustrator and prompt lists do not overlap", async ({ page }) => {
  const entries = ["game.video", "game.npcPortrait", "conversation.selfie", "future.customPrompt"];
  await page.route("**/api/prompt-overrides**", (route) => {
    const request = route.request();
    expect(request.method()).toBe("GET");
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/prompt-overrides"))
      return route.fulfill({
        json: entries.map((key) => ({
          key,
          label: key,
          description: "",
          variables: [],
          hasOverride: false,
          enabled: true,
          updatedAt: null,
        })),
      });
    const key = path.split("/")[3];
    return route.fulfill({
      json: path.endsWith("/default")
        ? { key, template: "A scene", exampleContext: {} }
        : { key, label: key, description: "", variables: [], override: null },
    });
  });
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("tab", { name: "Images & video", exact: true }).click();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  for (const id of ["overall-generations", "style-profiles", "image-canvases", "video-generation", "prompt-overrides"])
    await expect(pane.locator(`#settings-section-${id}`)).toBeVisible();
  await expect(pane.locator("#settings-control-image-background-size input").first()).toBeEnabled();
  const overrides = pane.locator("section#settings-section-prompt-overrides[data-settings-section]");
  const video = overrides.getByRole("button", { name: "Video prompt templates", exact: true });
  const image = overrides.getByRole("button", { name: "Image prompt templates", exact: true });
  await expect(video).toHaveAttribute("aria-expanded", "false");
  await expect(image).toHaveAttribute("aria-expanded", "false");
  await video.click();
  await image.click();
  const lists = overrides.getByRole("combobox");
  await expect(lists).toHaveCount(2);
  expect(await pickerLabels(page, lists.nth(0))).toEqual(["game.video"]);
  expect(await pickerLabels(page, lists.nth(1))).toEqual(entries.slice(1));
  await chooseOption(page, lists.nth(1), "future.customPrompt");
  const draft = overrides.locator("textarea").nth(1);
  await expect(draft).toHaveValue("A scene");
  await draft.fill("Keep this draft");
  await pane.getByRole("button", { name: "Topics", exact: true }).click();
  await pane.locator("#settings-topic-prompt-overrides").click();
  await expect(draft).toHaveValue("Keep this draft");
});

test("A template that may be blank saves blank only once it has loaded", async ({ page }) => {
  // #10752: keys marked allowEmpty can be saved blank. If the saved or the built-in template fails to load, a cleared
  // draft could replace a saved template the editor never showed, so Save waits until both loaded.
  let failing: "default" | "detail" | null = "default";
  let failures = 0;
  await page.route("**/api/prompt-overrides**", (route) => {
    const request = route.request();
    expect(request.method()).toBe("GET");
    const path = new URL(request.url()).pathname;
    const entry = { key: "sprites.fullBodyFraming", label: "Full-body sprite framing", description: "" };
    if (path.endsWith("/prompt-overrides"))
      return route.fulfill({
        json: [{ ...entry, variables: [], allowEmpty: true, hasOverride: true, enabled: true, updatedAt: null }],
      });
    const isDefault = path.endsWith("/default");
    if (failing === (isDefault ? "default" : "detail")) {
      failures += 1;
      return route.fulfill({ status: 500, json: { error: "boom" } });
    }
    if (isDefault) return route.fulfill({ json: { key: entry.key, template: "Built-in framing", exampleContext: {} } });
    return route.fulfill({
      json: { ...entry, variables: [], allowEmpty: true, override: { template: "Saved framing", enabled: true } },
    });
  });
  const pane = page.locator(".mari-settings-panel-chrome");
  const overrides = pane.locator("section#settings-section-prompt-overrides[data-settings-section]");
  const save = overrides.getByRole("button", { name: "Save", exact: true });
  const draft = overrides.locator("textarea");
  const openTemplates = async () => {
    await waitForSidebar(page);
    await pane.getByRole("tab", { name: "Images & video", exact: true }).click();
    await pane.locator("#settings-topic-prompt-overrides").click();
    await overrides.getByRole("button", { name: "Image prompt templates", exact: true }).click();
  };

  await page.goto("/");
  for (const next of ["detail", null] as const) {
    await openTemplates();
    // The client retries once; wait until both requests failed and the query settled.
    await expect.poll(() => failures).toBe(2);
    // A fixed wait: the failed query must not fill the draft in this time.
    await page.waitForTimeout(500);
    await expect(draft).not.toHaveValue("Built-in framing");
    await draft.fill("");
    await expect(save).toBeDisabled();
    failing = next;
    failures = 0;
    await page.reload();
  }

  await openTemplates();
  await expect(draft).toHaveValue("Saved framing");
  await expect(save).toBeDisabled();
  await draft.fill("");
  await expect(save).toBeEnabled();
});

test("TTS search opens its existing Connections control without changing configuration", async ({ page }) => {
  const writes: string[] = [];
  await page.route("**/api/tts/config", async (route) => {
    if (route.request().method() !== "GET") writes.push(route.request().method());
    await new Promise((resolve) => setTimeout(resolve, 200));
    return route.fulfill({ json: ttsConfigSchema.parse({}) });
  });
  await page.goto("/");
  const topic = page.locator("#settings-topic-application");
  await waitForSidebar(page);
  await topic.click();
  const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("text to speech");
  const result = page.locator("#settings-search-results button").first();
  await expect(result).toContainText("Connections");
  await search.press("Enter");
  const voiceSettings = page.getByRole("dialog", { name: "Voice settings", exact: true });
  await expect(voiceSettings).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(voiceSettings).toBeHidden();
  await expect(search).toHaveValue("text to speech");
  await expect(result).toBeVisible();
  await result.click();
  await waitForPickerWindow(voiceSettings);
  await voiceSettings.getByRole("button", { name: "Choose a model", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Model for Voice", exact: true });
  await expect(picker).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await expect(result).toBeVisible();
  await search.press("Escape");
  await expect(topic).toBeVisible();
  expect(writes).toEqual([]);
});

test("Choosing a Voice model from Jobs discards the draft only after confirmation", async ({ page, request }) => {
  const created = await request.post("/api/connections", {
    data: {
      name: "Voice settings draft fixture",
      provider: "audio",
      audioSource: "openai",
      baseUrl: "http://127.0.0.1:9/v1",
      model: "test-tts",
      audioVoice: "saved-voice",
    },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = (await created.json()) as { id: string };
  await page.route("**/api/tts/config", (route) =>
    route.fulfill({ json: ttsConfigSchema.parse({ enabled: false, connectionId: id }) }),
  );

  try {
    await page.goto("/");
    await openJobSettings(page, "voice");
    const voice = page.getByRole("dialog", { name: "Voice settings", exact: true });
    const defaultVoice = voice
      .locator('[data-connection-part="voice"]')
      .getByRole("textbox", { name: /^Default voice/i });
    await expect(defaultVoice).toHaveValue("saved-voice");
    await defaultVoice.fill("unsaved-voice");
    const choose = voice.getByRole("button", { name: "Choose a model", exact: true });
    const confirmation = page.getByRole("dialog", { name: "Unsaved changes", exact: true });
    await choose.click();
    await waitForPickerWindow(confirmation);
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(defaultVoice).toHaveValue("unsaved-voice");
    await choose.click();
    await waitForPickerWindow(confirmation);
    await confirmation.getByRole("button", { name: "Discard", exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Model for Voice", exact: true });
    await expect(picker).toBeVisible();
    await expect(voice).toBeHidden();
    await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await openJobSettings(page, "voice");
    await expect(defaultVoice).toHaveValue("saved-voice");
  } finally {
    await request.delete(`/api/connections/${id}`);
  }
});

test("Prerequisite hints appear only while relevant and global defaults remain editable", async ({ page }) => {
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("tab", { name: "Appearance", exact: true }).click();
  await pane.locator("#settings-topic-roleplay-messages").click();
  const hint = pane.getByText("Requires Visual novel display.", { exact: true });
  await expect(hint).toHaveCount(1);
  await expect(pane.locator("#settings-control-roleplay-vn-portrait-scale input")).toBeEnabled();
  await expect(pane.locator("#settings-control-roleplay-avatar-scale input")).toBeEnabled();
  // An opened topic takes the focus a moment later. Focus the switch after that, or Space scrolls the page.
  await expect(pane.locator("#settings-section-roleplay-messages")).toBeFocused();
  await pane.locator("#settings-control-roleplay-vn-display").getByRole("switch").focus();
  await page.keyboard.press("Space");
  await expect(hint).toHaveCount(0);
});

test("Data keeps backup settings and storage cleanup confirmation", async ({ page }) => {
  let backup = {
    enabled: true,
    frequency: "daily",
    retentionCount: 3,
    lastBackupAt: null,
    lastError: null,
    nextBackupAt: null,
    backupExists: false,
  };
  let cleanupRequests = 0;
  let backupDeletes = 0;
  const archive = "marinara-backup-test.zip";
  await page.route("**/api/backup", (route) =>
    route.fulfill({ json: backupDeletes ? [] : [{ name: archive, createdAt: "2026-12-11T00:00:00Z", path: archive }] }),
  );
  await page.route(`**/api/backup/${archive}`, (route) => {
    expect(route.request().method()).toBe("DELETE");
    backupDeletes++;
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/backup/automatic", (route) => {
    if (route.request().method() === "PUT") backup = { ...backup, ...route.request().postDataJSON() };
    return route.fulfill({ json: backup });
  });
  await page.route("**/api/admin/avatar-storage/abandoned", (route) =>
    route.fulfill({ json: { files: 2, bytes: 1024, minimumAgeMinutes: 60 } }),
  );
  await page.route("**/api/admin/avatar-storage/cleanup", (route) => {
    cleanupRequests++;
    return route.fulfill({ json: {} });
  });
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("tab", { name: "Data", exact: true }).click();
  await pane.locator("#settings-topic-backup-export").click();
  await expect(pane.getByLabel("Number of automatic backups kept")).toHaveValue("3");
  const retentionHelp = pane
    .locator("#settings-control-automatic-backups-kept")
    .getByRole("button", { name: "Show help" });
  await retentionHelp.click();
  await expect(
    page.getByText("Keeps the most recent 1–9999 automatic backups. Marinara keeps all manual backups."),
  ).toBeVisible();
  await retentionHelp.press("Escape");
  await pane.getByRole("button", { name: "Weekly", exact: true }).click();
  await expect.poll(() => backup.frequency).toBe("weekly");
  const deleteBackup = pane.getByRole("button", { name: "Delete backup", exact: true });
  const backupPrompt = page.getByRole("dialog", { name: "Delete backup", exact: true });
  await deleteBackup.click();
  // A phone shows each of these prompts as a sheet, which takes a press only once it has slid up.
  await waitForPickerWindow(backupPrompt);
  await expect(backupPrompt).toContainText(archive);
  await backupPrompt.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(backupDeletes).toBe(0);
  await deleteBackup.click();
  await waitForPickerWindow(backupPrompt);
  await backupPrompt.getByRole("button", { name: "Delete", exact: true }).click();
  await expect.poll(() => backupDeletes).toBe(1);
  await expect(deleteBackup).toBeHidden();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  const storage = pane.locator("#settings-section-storage-optimization");
  await storage.getByRole("button", { name: "Check avatar storage", exact: true }).click();
  await storage.getByRole("button", { name: "Delete abandoned avatars", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await waitForPickerWindow(dialog);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  expect(cleanupRequests).toBe(0);
});

test("An import that did not finish leads to its safety copy, and Undo and Delete name that copy", async ({ page }) => {
  const copy = "marinara-before-import-2026-12-23T02-43-55-723Z-31eeb49e.zip";
  const newer = "marinara-before-import-2026-12-23T02-50-00-000Z-0f0f0f0f.zip";
  let newest = copy;
  const asked: string[] = [];
  await page.route("**/api/backup/import-profile/undo*", (route) => {
    const method = route.request().method();
    if (method === "GET") {
      const json = { available: true, savedAt: "2026-12-23T02:43:55.869Z", copy: newest, unfinished: newest === copy };
      return route.fulfill({ json });
    }
    asked.push(`${method} ${new URL(route.request().url()).search}`);
    if (method === "POST") return route.fulfill({ status: 409, json: { code: "PROFILE_IMPORT_RUNNING", error: "" } });
    if (newest === newer) return route.fulfill({ json: { success: true } });
    newest = newer;
    return route.fulfill({ status: 409, json: { code: "SAFETY_COPY_CHANGED", error: "" } });
  });
  await page.goto("/");
  await expect(page.getByText("The last profile import or undo did not finish", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Open Backup & restore", exact: true }).click();
  const pane = page.locator(".mari-settings-panel-chrome");
  const unfinished = pane.getByText(/The last import or undo did not finish/);
  await expect(unfinished).toBeVisible();
  await waitForSidebar(page);

  const answer = async (name: string) => {
    await pane.getByRole("button", { name, exact: true }).click();
    const dialog = page.getByRole("dialog", { name, exact: true });
    await waitForPickerWindow(dialog);
    await dialog.getByRole("button", { name, exact: true }).click();
  };
  await answer("Undo last import");
  await expect(page.getByText(/An import or undo is still running/).first()).toBeVisible();
  await answer("Delete safety copy");
  await expect(page.getByText(/The safety copy changed after this page showed it/).first()).toBeVisible();
  // The refusal reads the newest copy again, so the next click names that one.
  await expect(unfinished).toBeHidden();
  await answer("Delete safety copy");
  await expect
    .poll(() => asked)
    .toEqual([`POST ?copy=${copy}`, `DELETE ?copy=${copy}&unfinished=true`, `DELETE ?copy=${newer}`]);
});

// Import profile and its Undo answer over one open connection. These tests run them on the real Engine and take the
// answer away from the page (#11574).
const importedPicture = "sprites/import-lost-answer.gif";
const pictureOf = (red: number) => {
  const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  gif[13] = red;
  return gif;
};
const profileWithPicture = (red: number, tables: Record<string, unknown> = {}) => {
  const picture = pictureOf(red);
  const file = {
    path: `game-assets/${importedPicture}`,
    size: picture.length,
    data: picture.toString("base64"),
  };
  return {
    type: "marinara_profile",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: { fileStorage: { version: 1, tables, files: [file] } },
  };
};
const currentPicture = async (page: Page) =>
  (await page.request.get(`/api/game-assets/file/${importedPicture}`)).body();
const isImport = (url: URL) => url.pathname === "/api/backup/import-profile" && !url.searchParams.has("preview");
const undoOffer = "**/api/backup/import-profile/undo";

/** Opens Backup & restore on an install that already has a picture and the safety copy of an earlier import. */
async function openImportOverPicture(page: Page) {
  const earlier = await page.request.post("/api/backup/import-profile", { data: profileWithPicture(1) });
  expect(earlier.ok()).toBeTruthy();
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("tab", { name: "Data", exact: true }).click();
  await pane.locator("#settings-topic-backup-export").click();
  const status = pane.locator('[role="status"][aria-live="polite"]').filter({ hasText: /import|undo|connection/i });
  return { pane, status };
}

async function importProfileFile(page: Page, profile: unknown) {
  await chooseFiles(page.getByRole("button", { name: "Import profile (JSON/ZIP)", exact: true }), {
    name: "import-lost-answer.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(profile)),
  });
  const dialog = page.getByRole("dialog", { name: "Import profile", exact: true });
  await waitForPickerWindow(dialog);
  await dialog.getByRole("button", { name: "Import", exact: true }).click();
}

/** Lets the Engine finish, then hands the page its answer without the closing `done` event. */
async function loseDone(route: Route) {
  const answer = await route.fetch();
  const body = await answer.text();
  const done = body.indexOf('data: {"type":"done"');
  expect(done, body).toBeGreaterThan(0);
  await route.fulfill({ response: answer, body: body.slice(0, done) });
}

async function removeImportLeftovers(page: Page) {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await page.request.delete(`/api/game-assets/file/${importedPicture}`);
  const { copy } = (await (await page.request.get("/api/backup/import-profile/undo")).json()) as { copy?: string };
  if (copy) await page.request.delete(`/api/backup/import-profile/undo?copy=${encodeURIComponent(copy)}`);
}

test("An import and an undo that finished without the page's connection are shown as finished", async ({ page }) => {
  try {
    const { pane, status } = await openImportOverPicture(page);
    await page.route(isImport, loseDone);
    await importProfileFile(page, profileWithPicture(2));
    await expect.poll(() => currentPicture(page)).toEqual(pictureOf(2));
    await expect(status).toContainText("The import finished, but its summary did not arrive");
    await expect(page.getByText(/Import failed|Profile import failed/)).toHaveCount(0);

    // The way back is still to the data from before that import.
    let undoAnswer = "";
    await page.route(`${undoOffer}?*`, async (route) => {
      undoAnswer = await (await route.fetch()).text();
      // What the phone app answers when it loses the Engine before the stream begins.
      await route.fulfill({ status: 502, json: { error: "The network connection was lost." } });
    });
    await pane.getByRole("button", { name: "Undo last import", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Undo last import", exact: true });
    await waitForPickerWindow(dialog);
    await dialog.getByRole("button", { name: "Undo last import", exact: true }).click();
    await expect(status).toContainText("Last import undone.");
    expect(undoAnswer).toContain('"type":"done"');
    expect(await currentPicture(page)).toEqual(pictureOf(1));
    await expect(page.getByText(/Undo failed/)).toHaveCount(0);
    await expect(pane.getByRole("button", { name: "Undo last import", exact: true })).toHaveCount(0);
  } finally {
    await removeImportLeftovers(page);
  }
});

test("An import that still runs when its connection breaks is waited for", async ({ page }) => {
  let importSent = false;
  let running = true;
  let asked = 0;
  try {
    const { pane, status } = await openImportOverPicture(page);
    await page.route(isImport, async (route) => {
      const finished = route.fetch();
      importSent = true;
      await route.abort("connectionreset");
      await finished;
    });
    // The real import is over at once, so the Engine's answer is held at "running" until the test lets it go.
    await page.route(undoOffer, async (route) => {
      const answer = await route.fetch();
      const json = (await answer.json()) as { unfinished?: boolean; running?: boolean };
      if (importSent) asked += 1;
      await route.fulfill({ json: importSent && running ? { ...json, unfinished: false, running: true } : json });
    });
    await importProfileFile(page, profileWithPicture(2));
    await expect(status).toContainText("Connection lost. Checking whether this finished...");
    await expect.poll(() => asked).toBeGreaterThan(1);
    await expect(status).toContainText("Connection lost. Checking whether this finished...");
    await expect(pane.getByRole("button", { name: "Undo last import", exact: true })).toBeDisabled();
    await expect(page.getByText(/Import failed|Profile import failed/)).toHaveCount(0);

    running = false;
    await expect(status).toContainText("The import finished, but its summary did not arrive");
    expect(await currentPicture(page)).toEqual(pictureOf(2));
  } finally {
    await removeImportLeftovers(page);
  }
});

const mayHaveFinished = "This may have finished anyway, so check your data before you try again.";

test("An import the Engine refuses or never got is shown as failed", async ({ page }) => {
  try {
    const { status } = await openImportOverPicture(page);
    // An Engine on the same device answers without a network too.
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await importProfileFile(page, profileWithPicture(2, { characters: [{ data: "{}" }] }));
    await expect(status).toContainText("Profile import failed");
    await expect(status).toContainText("Profile table characters contains a row without id.");
    await expect(status).not.toContainText(mayHaveFinished);

    await page.route(isImport, (route) => route.abort("connectionreset"));
    await importProfileFile(page, profileWithPicture(2));
    // The Engine answers that no import ran and no new safety copy is there, so this one did fail.
    await expect(status).toContainText("Profile import failed");
    await expect(status).not.toContainText("without id");
    await expect(status).not.toContainText(mayHaveFinished);
    expect(await currentPicture(page)).toEqual(pictureOf(1));
  } finally {
    await removeImportLeftovers(page);
  }
});

test("An import nobody can say the end of is shown as failed, with a warning to check first", async ({ page }) => {
  try {
    const { pane, status } = await openImportOverPicture(page);
    await page.route(isImport, loseDone);
    // It only adds what is missing, so it saves no safety copy to tell it by.
    const keep = pane.getByRole("switch", { name: "Keep my current versions" });
    await keep.click();
    await importProfileFile(page, profileWithPicture(2));
    await expect(status).toContainText("Profile import failed");
    await expect(status).toContainText(mayHaveFinished);
    await keep.click();

    // The import finishes, and then the Engine can't be reached.
    await page.unroute(isImport);
    await page.route(isImport, async (route) => {
      await page.route(undoOffer, (offer) => offer.abort("connectionrefused"));
      await loseDone(route);
    });
    await importProfileFile(page, profileWithPicture(2));
    await expect(status).toContainText("Connection lost. Checking whether this finished...");
    await expect(status).toContainText(mayHaveFinished, { timeout: 30_000 });
    await expect(status).toContainText("Profile import failed");
    expect(await currentPicture(page)).toEqual(pictureOf(2));
  } finally {
    await removeImportLeftovers(page);
  }
});

test("A theme draft stays in its topic and survives a topic change", async ({ page }) => {
  await page.goto("/");
  await waitForSidebar(page);
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("tab", { name: "Appearance", exact: true }).click();
  await pane.locator("#settings-topic-theme-library").click();
  await expect(pane.getByText("Imported themes stay inactive until you select one.", { exact: true })).toBeVisible();
  await expect(pane.getByText(/CSS themes can override/)).toHaveCount(0);
  await pane.getByRole("button", { name: "Create theme", exact: true }).click();
  const reference = pane.locator("details").filter({ hasText: "CSS variable reference" });
  await expect(reference).not.toHaveAttribute("open");
  await reference.locator("summary").click();
  await expect(reference).toContainText("--marinara-chat-chrome-surface-bg");
  await expect(reference).toContainText('{ "name": "...", "css": "..." }');
  const css = pane.getByPlaceholder("/* Enter your CSS here... */");
  const preview = page.locator("#marinara-css-editor-preview");
  const draft = ":root { --settings-test-preview: 1; }";
  await css.fill(draft);
  await expect(page.locator("html")).toHaveCSS("--settings-test-preview", "1");
  await pane.getByRole("button", { name: "Back to topics", exact: true }).click();
  await pane.locator("#settings-topic-app-style").click();
  await expect(css).toBeHidden();
  await expect(preview).toHaveCount(0);
  await pane.getByRole("button", { name: "Back to topics", exact: true }).click();
  await pane.locator("#settings-topic-theme-library").click();
  await expect(css).toHaveValue(draft);
  await expect(page.locator("html")).toHaveCSS("--settings-test-preview", "1");
});

test("Settings search focuses each field, including an anchor on the field itself", async ({ page }) => {
  await page.goto("/");
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  for (const [query, id, field] of [
    ["Chat font size", "chat-font-size", "input"],
    ["Display size", "display-size", '[role="combobox"]'],
    ["Chat list backgrounds", "chat-list-backgrounds", ""],
    ["Google Fonts", "google-fonts", "input"],
    ["Background blur", "background-blur", "input"],
    ["Conversation background image opacity", "conversation-background-image-opacity", "input"],
    ["Conversation gradient", "conversation-gradient", "button[aria-pressed]"],
    ["Conversation Theme", "conversation-gradient", "button[aria-pressed]"],
    ["Custom bubble width", "conversation-bubble-width", '[role="switch"]'],
    ["Custom message box width", "conversation-message-box-width", '[role="switch"]'],
    ["Speech-to-text", "speech-to-text", '[role="switch"]'],
  ] as const) {
    await search.fill(query);
    await search.press("Enter");
    const target = pane.locator("#settings-control-" + id);
    const control = field ? target.locator(field).first() : target;
    await expect(control).toBeFocused();
    if (!field) await expect(control).not.toHaveAttribute("tabindex", "-1");
    if (id === "conversation-bubble-width" || id === "conversation-message-box-width") {
      await control.click();
      await search.fill(query);
      await search.press("Enter");
      await expect(control).toBeChecked();
      await expect(control).toBeFocused();
    }
  }
});

/**
 * Holds the page's animation frames back, as WebKit can (CI run 49056629554). The function it returns lets them run and
 * waits until a Settings search jump, which takes two, has landed.
 */
async function holdFrames(page: Page) {
  await page.evaluate(() => {
    const held = new Map<number, FrameRequestCallback>();
    let next = -1;
    const { requestAnimationFrame: request, cancelAnimationFrame: cancel } = window;
    window.requestAnimationFrame = (callback) => {
      held.set(next, callback);
      return next--;
    };
    window.cancelAnimationFrame = (id) => {
      if (!held.delete(id)) cancel(id);
    };
    Object.assign(window, {
      releaseFrames: () => {
        window.requestAnimationFrame = request;
        window.cancelAnimationFrame = cancel;
        for (const callback of held.values()) request(callback);
      },
    });
  });
  return () =>
    page.evaluate(async () => {
      (window as typeof window & { releaseFrames: () => void }).releaseFrames();
      for (let frame = 0; frame < 3; frame += 1) await new Promise((resolve) => requestAnimationFrame(resolve));
    });
}

test("A field reached before the Settings search jump lands keeps focus and all that is typed", async ({ page }) => {
  await page.goto("/");
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.getByRole("searchbox", { name: "Search all settings", exact: true }).fill("request timeouts");
  const releaseFrames = await holdFrames(page);
  await pane.getByRole("button", { name: /Advanced › Request timeouts/u }).click();
  const limit = pane.getByRole("textbox", { name: "Text generation", exact: true });
  await expect(limit).toHaveValue(/\d/u);
  await limit.click();
  await limit.fill("12");
  await releaseFrames();
  await page.keyboard.type("34");
  await expect(limit).toBeFocused();
  await expect(limit).toHaveValue("1234");
  await limit.blur();
  await expect(pane.getByRole("button", { name: "Save timeouts", exact: true })).toBeEnabled();
});

for (const openShortcuts of [false, true]) {
  const name = openShortcuts
    ? "Keyboard Shortcuts keeps focus when video settings finish loading"
    : "Settings search focuses video fields once their settings load";
  test(name, async ({ page }) => {
    let finishLoading = () => {};
    const waiting = new Promise<void>((resolve) => {
      finishLoading = resolve;
    });
    await page.route("**/api/app-settings/video-generation", async (route) => {
      await waiting;
      return route.fulfill({ json: { value: null } });
    });
    try {
      await page.goto("/");
      const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
      await search.fill("Conversation call clips");
      // The search jump's frames came after the settings had loaded and Keyboard Shortcuts had taken focus.
      const releaseFrames = openShortcuts ? await holdFrames(page) : undefined;
      await search.press("Enter");
      await expect(page.locator('#settings-section-video-generation [aria-busy="true"]')).toBeVisible();
      const clips = page.locator("#settings-control-video-call-clips");
      if (openShortcuts) {
        await page.getByRole("button", { name: "Back to search results", exact: true }).focus();
        await page.keyboard.press("?");
        const shortcuts = page.getByRole("dialog", { name: "Keyboard shortcuts", exact: true });
        await expect(shortcuts).toBeVisible();
        finishLoading();
        await expect(clips).toBeAttached();
        await releaseFrames!();
        await expect(clips).not.toHaveAttribute("data-settings-search-target", "true");
        await expect.poll(() => shortcuts.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
      } else {
        finishLoading();
        await expect(clips).toHaveAttribute("data-settings-search-target", "true");
        await expect(clips.getByRole("textbox").first()).toBeFocused();
      }
    } finally {
      finishLoading();
    }
  });
}

test("Global Search has one voice result and keeps inline toggles and Settings navigation", async ({ page }) => {
  await page.route("**/api/tts/config", (route) => route.fulfill({ json: ttsConfigSchema.parse({}) }));
  await page.goto("/");
  await expect(page.getByRole("searchbox", { name: "Search all settings", exact: true })).toBeVisible();
  await waitForSidebar(page);
  await page.getByRole("button", { name: "All settings", exact: true }).click();
  await pressGlobalSearchShortcut(page);
  const dialog = page.locator('[data-component="GlobalOmnibar"]');
  const search = dialog.getByRole("searchbox", { name: "Search Marinara", exact: true });
  // The omnibar focuses its search box and selects the kept query a frame after it opens. A late frame would take
  // focus from the switch below, and Space would then replace the query.
  await expect(search).toBeFocused();
  await search.fill("text to speech");
  await expect(dialog.locator('[data-result-id="settings-control:text-to-speech"]')).toBeVisible();
  await expect(dialog.locator('[data-result-id="tts-settings"]')).toHaveCount(0);
  await search.press("Enter");
  const voiceSetup = page.getByRole("dialog", { name: "Voice settings", exact: true });
  await expect(voiceSetup).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(voiceSetup).toBeHidden();
  for (const [query, id, oldId] of [
    ["Speech-to-text", "speech-to-text", "speechToTextEnabled"],
    ["Music player", "music-player", "musicPlayerEnabled"],
    ["Play sounds when Marinara is focused", "notification-unfocused-only", "notificationSoundsOnlyWhenUnfocused"],
    ["Show notifications when Marinara is focused", "notifications-when-focused", "notificationsWhenFocused"],
    ["Show message timestamps", "show-message-timestamps", "showTimestamps"],
    ["Show model name", "show-model-name", "showModelName"],
    ["Show token usage", "show-token-usage", "showTokenUsage"],
    ["Reduced effects", "reduce-ambient-effects", "reduceAmbientEffects"],
  ] as const) {
    await pressGlobalSearchShortcut(page);
    await expect(search).toBeFocused();
    await search.fill(query);
    const row = dialog.locator('[data-result-id="settings-control:' + id + '"]');
    await expect(row).toHaveCount(1);
    await expect(dialog.locator('[data-result-id="control:' + oldId + '"]')).toHaveCount(0);
    const toggle = row.getByRole("switch");
    const before = await toggle.isChecked();
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toBeChecked({ checked: !before });
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toBeChecked({ checked: before });
    await search.focus();
    await search.press("Shift+Enter");
    await expect(dialog).toHaveCount(0);
    const target = page.locator("#settings-control-" + id);
    await expect(target).toHaveAttribute("data-settings-search-target", "true");
    if (id === "speech-to-text") {
      await expect(target.getByRole("switch")).toBeFocused();
      await page.getByRole("button", { name: "Back to all settings", exact: true }).click();
      await expect(page.locator(".mari-settings-panel-chrome")).toHaveAttribute("data-settings-view", "all");
    }
  }
});
