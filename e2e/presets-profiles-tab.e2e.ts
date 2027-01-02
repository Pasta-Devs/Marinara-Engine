// #9260: the Presets panel's Profiles tab lists settings profiles and opens them in the center editor, which saves on
// Back; Create picks the mode with pills. The Prompts tab's select mode gains Select all. The profile editor is an editor
// shell page: sections, save state, and Where it applies in place of the old second dialog.
// Failed follow-up requests (making the profile the default, the list refresh, a save on Back) keep the page and
// what was saved.
// Every test keeps its page off the UI settings synced to the shared server: settings an earlier spec left there
// would replace the state seeded here, and unfinished onboarding opens the first-run tutorial over the editor.
import { readFileSync } from "node:fs";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";
import { openEditorSection } from "./editor-sections.js";
import { clickTopbarPanel, waitForSidebar } from "./topbar-navigation.js";
import { chooseMoreAction } from "./library-toolbar.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

type Profile = { id: string; name: string; mode: string };

async function listProfiles(request: APIRequestContext) {
  return (await (await request.get("/api/chat-presets")).json()) as Profile[];
}

/** On a phone, Back from a center editor already reopens the panel; the topbar button would toggle it shut. */
async function openProfilesTab(page: Page) {
  const tab = page.getByRole("button", { name: "Profiles", exact: true });
  if (!(await tab.isVisible())) await clickTopbarPanel(page, "presets");
  await waitForSidebar(page);
  await tab.click();
}

test("the Profiles tab edits and creates settings profiles in the center editor", async ({
  page,
  request,
}, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now().toString(36)}`;
  const original = `Tab profile ${suffix}`;
  const renamed = `Tab profile renamed ${suffix}`;
  const created = `Tab profile new ${suffix}`;
  const response = await request.post("/api/chat-presets", {
    data: { name: original, mode: "roleplay", settings: {} },
  });
  expect(response.ok()).toBeTruthy();
  const profile = (await response.json()) as Profile;

  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["roleplay", "conversation", "game"],
  });
  await page.addInitScript((seen) => localStorage.setItem("marinara:whats-new:seen-version", seen), version);
  try {
    await page.goto("/");
    const skip = page.getByRole("button", { name: "Skip", exact: true });
    if (await skip.isVisible()) await skip.click();
    await clickTopbarPanel(page, "presets");

    // Prompts: Select all ticks every listed preset. Select is in the More actions menu and Select all in the
    // selection bar since #10442.
    await chooseMoreAction(page, "Select presets");
    const selectAllPresets = page
      .locator(".mari-selection-action-bar")
      .getByRole("checkbox", { name: "Select all", exact: true });
    await selectAllPresets.check();
    await expect(selectAllPresets).toBeChecked();
    await chooseMoreAction(page, "Exit preset selection mode");

    // Profiles: open the profile, rename it, and Back saves the rename.
    await openProfilesTab(page);
    // The row's hover actions sit over its middle in a narrow panel, so click the name side.
    await page
      .getByRole("button", { name: new RegExp(original) })
      .first()
      .click({ position: { x: 24, y: 24 } });
    const title = page.locator(".mari-editor-title-input");
    await expect(title).toHaveValue(original);
    const back = page.locator('.mari-editor-header button[aria-label^="Back to"]');
    // An empty name refuses the leave and says why, keeping the draft open.
    await title.fill("");
    await back.click();
    await expect(page.getByText("Give the profile a name before leaving.")).toBeVisible();
    await expect(title).toBeVisible();
    await title.fill(renamed);
    await back.click();
    await expect(title).toBeHidden();
    await expect.poll(async () => (await listProfiles(request)).find((p) => p.id === profile.id)?.name).toBe(renamed);

    // Create: the mode pills choose the new profile's mode, and Done closes the editor.
    await openProfilesTab(page);
    await page.getByRole("button", { name: "Create settings profile" }).first().click();
    await expect(title).toBeVisible();
    await page
      .locator(".mari-editor-shell")
      .getByRole("group", { name: "Chat mode" })
      .getByRole("button", { name: "Conversation" })
      .click();
    await title.fill(created);
    // The page has no second step: Save keeps the editor open and "Where it applies" is a section of it.
    await page.locator(".mari-editor-header").getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator(".mari-editor-status")).toHaveAttribute("data-state", "saved");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.locator('.mari-editor-header button[aria-label^="Back to"]').click();
    await expect(title).toBeHidden();
    await expect
      .poll(async () => (await listProfiles(request)).find((p) => p.name === created)?.mode)
      .toBe("conversation");
  } finally {
    for (const p of await listProfiles(request)) {
      if (p.name.includes(suffix)) await request.delete(`/api/chat-presets/${p.id}`);
    }
  }
});

test("the profile editor shows its sections, save state and where the profile applies", async ({
  page,
  request,
}, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now().toString(36)}`;
  const name = `Sections profile ${suffix}`;
  const chatName = `Sections chat ${suffix}`;
  const response = await request.post("/api/chat-presets", { data: { name, mode: "roleplay", settings: {} } });
  expect(response.ok()).toBeTruthy();
  const profile = (await response.json()) as Profile;
  const chatResponse = await request.post("/api/chats", {
    data: { name: chatName, mode: "roleplay", characterIds: [] },
  });
  expect(chatResponse.ok()).toBeTruthy();
  const chat = (await chatResponse.json()) as { id: string };

  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["roleplay", "conversation", "game"],
  });
  await page.addInitScript((seen) => localStorage.setItem("marinara:whats-new:seen-version", seen), version);
  try {
    await page.goto("/");
    const skip = page.getByRole("button", { name: "Skip", exact: true });
    if (await skip.isVisible()) await skip.click();
    await clickTopbarPanel(page, "presets");
    await page.getByRole("button", { name: "Profiles", exact: true }).click();
    await page
      .getByRole("button", { name: new RegExp(name) })
      .first()
      .click({ position: { x: 24, y: 24 } });

    const shell = page.locator(".mari-editor-shell");
    const title = page.locator(".mari-editor-title-input");
    const status = page.locator(".mari-editor-status");
    const header = page.locator(".mari-editor-header");
    const save = header.getByRole("button", { name: "Save", exact: true });
    const revert = header.getByRole("button", { name: "Revert", exact: true });
    await expect(title).toHaveValue(name);

    // One section per group, and Where it applies lives on the page, not in a second dialog.
    for (const id of ["chat", "story", "pictures", "behind", "where"]) {
      await expect(shell.locator(`[data-editor-section="${id}"]`)).toHaveCount(1);
    }
    // Its heading is on the page; a phone keeps the section list, which names it too, in a closed drawer (#10218).
    await expect(shell.getByRole("heading", { name: "Where it applies", exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Clean: nothing to save, and Apply works on the saved profile once a chat is ticked.
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(save).toBeDisabled();
    const apply = shell.getByRole("button", { name: /^Apply/ });
    await expect(apply).toBeDisabled();
    await shell.getByRole("checkbox", { name: new RegExp(chatName) }).check();
    await expect(apply).toBeEnabled();

    // Unsaved changes refuse Apply: it uses the saved profile, so the page says to save first.
    await title.fill(`${name} edited`);
    await expect(status).toHaveAttribute("data-state", "dirty");
    await expect(save).toBeEnabled();
    await expect(apply).toBeDisabled();
    await expect(shell.getByText("Save your changes first.")).toBeVisible();

    // Revert asks first, then restores the saved name and Apply returns.
    await revert.click();
    await waitForPickerWindow(page.getByRole("dialog").filter({ hasText: "Discard your changes?" }));
    await page
      .getByRole("dialog")
      .filter({ hasText: "Discard your changes?" })
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    await expect(title).toHaveValue(name);
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(apply).toBeEnabled();

    // "Use for new chats" is part of the draft: it makes the page dirty, Revert unticks it, and Save makes the profile active.
    const useForNew = shell.getByRole("checkbox", { name: /New roleplay chats/ });
    await expect(useForNew).not.toBeChecked();
    await useForNew.check();
    await expect(status).toHaveAttribute("data-state", "dirty");
    await expect(apply).toBeDisabled();
    await revert.click();
    await waitForPickerWindow(page.getByRole("dialog").filter({ hasText: "Discard your changes?" }));
    await page
      .getByRole("dialog")
      .filter({ hasText: "Discard your changes?" })
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    await expect(useForNew).not.toBeChecked();
    await expect(status).toHaveAttribute("data-state", "clean");
    await useForNew.check();
    await save.click();
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect
      .poll(
        async () =>
          (await (await request.get("/api/chat-presets")).json()).find((p: { id: string }) => p.id === profile.id)
            ?.isActive,
      )
      .toBe(true);
    await expect(useForNew).toBeChecked();
    await expect(useForNew).toBeDisabled();
    await expect(apply).toBeEnabled();

    // Ctrl+S saves the draft and the page stays open.
    await title.fill(`${name} kept`);
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect(title).toHaveValue(`${name} kept`);
    await expect
      .poll(async () => (await listProfiles(request)).find((p) => p.id === profile.id)?.name)
      .toBe(`${name} kept`);
    await expect(apply).toBeEnabled();
  } finally {
    for (const p of await listProfiles(request)) {
      if (p.name.includes(suffix)) await request.delete(`/api/chat-presets/${p.id}`);
    }
    await request.delete(`/api/chats/${chat.id}`);
  }
});

test("a new profile page locks its mode while saving, then becomes the saved profile", async ({
  page,
  request,
}, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now().toString(36)}`;
  const created = `Created profile ${suffix}`;
  const chatName = `Created chat ${suffix}`;
  const chatResponse = await request.post("/api/chats", {
    data: { name: chatName, mode: "conversation", characterIds: [] },
  });
  expect(chatResponse.ok()).toBeTruthy();
  const chat = (await chatResponse.json()) as { id: string };

  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["roleplay", "conversation", "game"],
  });
  await page.addInitScript((seen) => localStorage.setItem("marinara:whats-new:seen-version", seen), version);
  // Hold the create request open so the page is still saving while the test pokes at it.
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/chat-presets", async (route) => {
    if (route.request().method() === "POST") await gate;
    await route.continue();
  });
  try {
    await page.goto("/");
    const skip = page.getByRole("button", { name: "Skip", exact: true });
    if (await skip.isVisible()) await skip.click();
    await clickTopbarPanel(page, "presets");
    await page.getByRole("button", { name: "Profiles", exact: true }).click();
    const create = page.getByRole("button", { name: "Create settings profile" }).first();
    await create.click();

    const title = page.locator(".mari-editor-title-input");
    const header = page.locator(".mari-editor-header");
    const status = page.locator(".mari-editor-status");
    const modes = page.locator(".mari-editor-shell").getByRole("group", { name: "Chat mode" });
    await expect(title).toHaveValue("New profile");
    // The mode is profile-wide, so the picker sits above the sections, not inside the first one.
    await expect(
      page.locator('.mari-editor-shell [data-editor-section="chat"]').getByRole("group", { name: "Chat mode" }),
    ).toHaveCount(0);

    await title.fill(created);
    await modes.getByRole("button", { name: "Conversation" }).click();
    // Tick a chat and move to its section: the save must keep both (the builder is not remounted, the page not rescrolled).
    await openEditorSection(page, "Where it applies");
    const tickedChat = page.locator(".mari-editor-shell").getByRole("checkbox", { name: new RegExp(chatName) });
    await tickedChat.check();
    await header.getByRole("button", { name: "Save", exact: true }).click();
    // While the create request is pending the other mode can't be picked.
    await expect(modes.getByRole("button", { name: "Roleplay" })).toBeDisabled();
    release();
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect
      .poll(async () => (await listProfiles(request)).find((p) => p.name === created)?.mode)
      .toBe("conversation");
    // Once saved the page is that profile: the mode picker is gone and the name stays.
    await expect(modes).toHaveCount(0);
    await expect(title).toHaveValue(created);
    await expect(tickedChat).toBeChecked();
    // The save didn't rescroll the form to the top: the section the user was in is still in view.
    await expect(page.locator('.mari-editor-shell [data-editor-section="where"]')).toBeInViewport();
    await expect(page.locator('.mari-editor-shell [data-editor-section="chat"]')).not.toBeInViewport();

    // Back from the saved page returns to where the page was opened from: the Presets panel on a phone.
    await page.locator('.mari-editor-header button[aria-label^="Back to"]').click();
    await expect(title).toBeHidden();
    if (testInfo.project.name.startsWith("mobile")) {
      await expect(page.getByRole("button", { name: "Profiles", exact: true })).toBeVisible();
    }

    // New afterwards starts a blank profile instead of continuing the one just created.
    if (!(await create.isVisible())) await clickTopbarPanel(page, "presets");
    await create.click();
    await expect(title).toHaveValue("New profile");
  } finally {
    release();
    for (const p of await listProfiles(request)) {
      if (p.name.includes(suffix)) await request.delete(`/api/chat-presets/${p.id}`);
    }
    await request.delete(`/api/chats/${chat.id}`);
  }
});

const fixtureFailure = { status: 500, json: { error: "Fixture failure" } };

test("a failed default request keeps the saved profile, and a failed save on Back says Not saved", async ({
  page,
  request,
}, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now().toString(36)}`;
  const name = `Failing profile ${suffix}`;
  const response = await request.post("/api/chat-presets", { data: { name, mode: "roleplay", settings: {} } });
  expect(response.ok()).toBeTruthy();
  const profile = (await response.json()) as Profile;

  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["roleplay", "conversation", "game"],
  });
  await page.addInitScript((seen) => localStorage.setItem("marinara:whats-new:seen-version", seen), version);
  const failing = { setActive: true, settings: false };
  await page.route("**/api/chat-presets/*/set-active", (route) =>
    failing.setActive ? route.fulfill(fixtureFailure) : route.continue(),
  );
  await page.route("**/api/chat-presets/*/settings", (route) =>
    failing.settings ? route.fulfill(fixtureFailure) : route.continue(),
  );
  try {
    await page.goto("/");
    const skip = page.getByRole("button", { name: "Skip", exact: true });
    if (await skip.isVisible()) await skip.click();
    await openProfilesTab(page);
    await page
      .getByRole("button", { name: new RegExp(name) })
      .first()
      .click({ position: { x: 24, y: 24 } });

    const shell = page.locator(".mari-editor-shell");
    const title = page.locator(".mari-editor-title-input");
    const status = page.locator(".mari-editor-status");
    const header = page.locator(".mari-editor-header");
    const banner = page.locator(".mari-editor-save-banner");
    await expect(title).toHaveValue(name);

    // The rename saves but "Use for new chats" fails: only that request stays unsaved, so Revert keeps the new name.
    await title.fill(`${name} B`);
    await shell.getByRole("checkbox", { name: /New roleplay chats/ }).check();
    await header.getByRole("button", { name: "Save", exact: true }).click();
    await expect(status).toHaveAttribute("data-state", "failed");
    await expect(banner).toBeVisible();
    await expect
      .poll(async () => (await listProfiles(request)).find((p) => p.id === profile.id)?.name)
      .toBe(`${name} B`);
    await header.getByRole("button", { name: "Revert", exact: true }).click();
    await waitForPickerWindow(page.getByRole("dialog").filter({ hasText: "Discard your changes?" }));
    await page
      .getByRole("dialog")
      .filter({ hasText: "Discard your changes?" })
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    await expect(title).toHaveValue(`${name} B`);
    await expect(shell.getByRole("checkbox", { name: /New roleplay chats/ })).not.toBeChecked();
    await expect(status).toHaveAttribute("data-state", "clean");

    // A save on Back that fails keeps the page open and shows the same failure as a failed Save.
    failing.setActive = false;
    failing.settings = true;
    await title.fill(`${name} C`);
    const back = page.locator('.mari-editor-header button[aria-label^="Back to"]');
    await back.click();
    await expect(status).toHaveAttribute("data-state", "failed");
    await expect(banner).toBeVisible();
    await expect(title).toHaveValue(`${name} C`);
    // The settings save first, so their failure leaves the name unchanged too and a retry still renames.
    expect((await listProfiles(request)).find((p) => p.id === profile.id)?.name).toBe(`${name} B`);
    failing.settings = false;
    await back.click();
    await expect(title).toBeHidden();
  } finally {
    for (const p of await listProfiles(request)) {
      if (p.name.includes(suffix)) await request.delete(`/api/chat-presets/${p.id}`);
    }
  }
});

test("a new profile page keeps its mode and stays open when follow-up requests fail", async ({
  page,
  request,
}, testInfo) => {
  const suffix = `${testInfo.project.name}-${Date.now().toString(36)}`;
  const first = `Retry profile ${suffix}`;
  const second = `Retry profile renamed ${suffix}`;

  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["roleplay", "conversation", "game"],
  });
  await page.addInitScript((seen) => localStorage.setItem("marinara:whats-new:seen-version", seen), version);
  const failing = { setActive: true, list: false };
  await page.route("**/api/chat-presets/*/set-active", (route) =>
    failing.setActive ? route.fulfill(fixtureFailure) : route.continue(),
  );
  await page.route("**/api/chat-presets", (route) =>
    failing.list && route.request().method() === "GET" ? route.fulfill(fixtureFailure) : route.continue(),
  );
  try {
    await page.goto("/");
    const skip = page.getByRole("button", { name: "Skip", exact: true });
    if (await skip.isVisible()) await skip.click();
    await openProfilesTab(page);
    await page.getByRole("button", { name: "Create settings profile" }).first().click();

    const shell = page.locator(".mari-editor-shell");
    const title = page.locator(".mari-editor-title-input");
    const status = page.locator(".mari-editor-status");
    const header = page.locator(".mari-editor-header");
    const save = header.getByRole("button", { name: "Save", exact: true });
    const modes = shell.getByRole("group", { name: "Chat mode" });
    await expect(title).toHaveValue("New profile");
    // From here the profile list can't refresh, so the new profile never reaches it from the server.
    failing.list = true;

    // Created, but "Use for new chats" fails: the profile exists, so its mode can no longer change.
    await title.fill(first);
    await shell.getByRole("checkbox", { name: /New (roleplay|conversation) chats/ }).check();
    await save.click();
    await expect(status).toHaveAttribute("data-state", "failed");
    await expect(modes).toHaveCount(0);

    // The retry saves the page, which then stays open on that profile although the list still can't refresh.
    failing.setActive = false;
    await page.locator(".mari-editor-save-banner").getByRole("button", { name: "Try again" }).click();
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect(title).toHaveValue(first);
    failing.list = false;

    // Renaming back to the first name is saved too: each save compares against the last saved name.
    await title.fill(second);
    await save.click();
    await expect(status).toHaveAttribute("data-state", "saved");
    await title.fill(first);
    await save.click();
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect
      .poll(async () => (await listProfiles(request)).filter((p) => p.name.includes(suffix)).map((p) => p.name))
      .toEqual([first]);
  } finally {
    for (const p of await listProfiles(request)) {
      if (p.name.includes(suffix)) await request.delete(`/api/chat-presets/${p.id}`);
    }
  }
});
