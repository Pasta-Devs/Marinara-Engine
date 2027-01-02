import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";
import { openChatSettings } from "./chat-settings-tools.js";
import { clickTopbarPanel } from "./topbar-navigation.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

test("profile editor keeps library navigation accessible and saves native selections", async ({
  page,
  request,
}, testInfo) => {
  const fixtureSuffix = `${testInfo.project.name}-${Date.now()}`;
  const profileName = `Sidebar proof profile ${fixtureSuffix}`;
  const personaName = `Profile editor persona ${fixtureSuffix}`;
  const chatResponse = await request.post("/api/chats", {
    data: { name: "Profile editor proof", mode: "roleplay", characterIds: [] },
  });
  expect(chatResponse.ok()).toBeTruthy();
  const chat = (await chatResponse.json()) as { id: string };
  const otherChatResponse = await request.post("/api/chats", {
    data: { name: "Profile switch target", mode: "roleplay", characterIds: [] },
  });
  expect(otherChatResponse.ok()).toBeTruthy();
  const otherChat = (await otherChatResponse.json()) as { id: string };
  const personaResponse = await request.post("/api/characters/personas", { data: { name: personaName } });
  expect(personaResponse.ok()).toBeTruthy();
  const persona = (await personaResponse.json()) as { id: string };
  // An open chat list synced to the shared server by an earlier spec would cover the chat on a phone.
  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["roleplay", "conversation", "game"],
    appAccentPulseMode: false,
  });
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    { id: chat.id, version },
  );
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("requestfailed", (request) =>
    failedRequests.push(`${request.method()} ${request.url()}: ${request.failure()?.errorText}`),
  );
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.goto("/");
    const skip = page.getByRole("button", { name: "Skip", exact: true });
    if (await skip.isVisible()) await skip.click();
    const settings = await openChatSettings(page);
    await settings.getByTitle("New profile from this chat's settings").click();
    const editor = page.getByRole("dialog", { name: "New settings profile", exact: true });
    await expect(editor).toBeVisible();
    await expect(editor.getByLabel("Persona", { exact: true }).locator("../..")).toHaveClass(/border-dashed/);
    await expect(editor).not.toHaveAttribute("aria-modal", "true");
    await expect(editor.getByText("Library", { exact: true })).toHaveCount(0);
    // Persona and Lorebooks are the shared picker fields, not native selects.
    const personaField = editor.getByLabel("Persona", { exact: true });
    const personaPicker = page.getByRole("dialog", { name: "Persona", exact: true });
    await personaField.click();
    await personaPicker.getByRole("button", { name: new RegExp(personaName) }).click();
    await expect(personaPicker).toHaveCount(0);
    await expect(personaField).toContainText(personaName);
    await expect(editor.getByLabel("Lorebooks", { exact: true })).toBeVisible();
    // The Tools slot opens the shared multi-pick window; a tick applies at once.
    await editor.getByText("Choose tools", { exact: true }).click();
    const tools = page.getByRole("dialog", { name: /^Tools/ });
    const toolRow = (name: string) => tools.locator("[data-pick-row]").filter({ hasText: name });
    await toolRow("roll_dice").click();
    await toolRow("set_expression").click();
    await toolRow("roll_dice").click();
    await expect(toolRow("set_expression")).toHaveAttribute("aria-pressed", "true");
    await expect(toolRow("roll_dice")).toHaveAttribute("aria-pressed", "false");
    await page.keyboard.press("Escape");
    await expect(tools).toHaveCount(0);
    // The same topbar action must remain clickable while the editor stays open.
    if (testInfo.project.name.includes("desktop")) {
      await clickTopbarPanel(page, "personas");
      await expect(editor).toBeVisible();
      const source = page.locator("[draggable=true]").filter({ hasText: personaName }).first();
      await expect(source).toBeVisible();
      await editor.getByLabel("Profile name", { exact: true }).fill("Escape-safe draft");
      await page.getByPlaceholder("Search personas/tags", { exact: true }).focus();
      await page.keyboard.press("Escape");
      await expect(editor).toBeVisible();
      await expect(editor.getByLabel("Profile name", { exact: true })).toHaveValue("Escape-safe draft");
      if (!(await source.isVisible())) await clickTopbarPanel(page, "personas");
      await expect(source).toBeVisible();
      // Mouse drags keep the prior focus; Escape must cancel the drag, not that focused editor.
      await editor.getByLabel("Profile name", { exact: true }).focus();
      const sourceBox = await source.boundingBox();
      const targetBox = await editor.getByLabel("Persona", { exact: true }).boundingBox();
      if (!sourceBox || !targetBox) throw new Error("Expected visible drag endpoints");
      await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 8 });
      await expect
        .poll(() =>
          page.evaluate(async () => {
            const drag = (await import("/src/lib/chat-resource-drag.ts" as string)) as {
              getActiveChatResourceMouseDrag: () => { kind: string } | null;
            };
            return drag.getActiveChatResourceMouseDrag()?.kind;
          }),
        )
        .toBe("persona");
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await expect(editor).toBeVisible();
      await expect(editor.getByLabel("Profile name", { exact: true })).toHaveValue("Escape-safe draft");
      // Clear first, then exercise the real sidebar drag path.
      await personaField.click();
      await personaPicker.getByRole("button", { name: /^None/ }).click();
      await expect(personaField).not.toContainText(personaName);
      await source.dragTo(editor.getByLabel("Persona", { exact: true }), { timeout: 10_000 });
      await expect(personaField).toContainText(personaName);
    }
    for (const width of [1440, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({
        path: testInfo.outputPath(`profile-editor-${width}.png`),
        fullPage: true,
        animations: "disabled",
      });
    }

    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await editor.getByLabel("Profile name", { exact: true }).fill(profileName);
    await editor.getByRole("button", { name: "Save and choose chats…", exact: true }).click();
    await expect(page.getByRole("dialog", { name: /Sidebar proof profile/ })).toBeVisible();
    const profilesResponse = await request.get("/api/chat-presets?mode=roleplay");
    const profiles = (await profilesResponse.json()) as Array<{
      id: string;
      name: string;
      isDefault?: boolean;
      settings: { personaId?: string; metadata?: { activeToolIds?: string[] } };
    }>;
    const saved = profiles.find((profile) => profile.name === profileName);
    expect(saved?.settings.personaId).toBe(persona.id);
    expect(saved?.settings.metadata?.activeToolIds).toContain("set_expression");
    expect(saved?.settings.metadata?.activeToolIds).not.toContain("roll_dice");
    if (testInfo.project.name.includes("desktop")) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page
        .getByRole("dialog", { name: /Sidebar proof profile/ })
        .getByRole("button", { name: /^Close/ })
        .click();
      const reopenedSettings = await openChatSettings(page);
      if (!saved) throw new Error("Expected the saved profile");
      const defaultProfile = profiles.find((profile) => profile.isDefault);
      if (!defaultProfile) throw new Error("Expected the default profile");
      // The Profile field is the shared profile picker: open it and pick the row by its name.
      const profileField = reopenedSettings.getByLabel("Profile", { exact: true });
      // The open profile editor may cover the field, so open it from the keyboard, as a user would.
      const pickProfile = async (profile: { id: string; name: string }) => {
        // A dialog moves focus a frame after it opens or closes. The chats step hands it back to New, which opened the
        // editor. Let that frame pass first, or the late focus takes the Enter meant for this field.
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
        await profileField.focus();
        await page.keyboard.press("Enter");
        const picker = page.getByRole("dialog", { name: "Profile", exact: true });
        await waitForPickerWindow(picker);
        await picker.locator("[data-pick-row]").filter({ hasText: profile.name }).first().click();
        await expect(picker).toHaveCount(0);
        await expect(profileField).toContainText(profile.name);
      };
      await pickProfile(saved);
      await expect(reopenedSettings.getByTitle("Edit this profile's slots")).toBeEnabled();
      await reopenedSettings.getByTitle("Edit this profile's slots").click();
      const editDialog = page.getByRole("dialog", { name: "Edit settings profile", exact: true });
      await editDialog.getByLabel("Profile name", { exact: true }).fill("Pinned draft");
      await pickProfile(defaultProfile);
      await expect(editDialog.getByLabel("Profile name", { exact: true })).toHaveValue("Pinned draft");
      await editDialog.getByLabel("Profile name", { exact: true }).press("Escape");
      await expect(editDialog).toBeHidden();
      await pickProfile(saved);
      await reopenedSettings.getByTitle("Edit this profile's slots").click();
      await editDialog.getByLabel("Profile name", { exact: true }).fill("Deleted profile draft");
      await reopenedSettings.getByTitle("Delete profile", { exact: true }).click({ timeout: 10_000 });
      const deleteDialog = page.getByRole("dialog", { name: "Delete profile", exact: true });
      await waitForPickerWindow(deleteDialog);
      await deleteDialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(editDialog.getByLabel("Profile name", { exact: true })).toHaveValue("Deleted profile draft");
      await reopenedSettings.getByTitle("Delete profile", { exact: true }).click({ timeout: 10_000 });
      await waitForPickerWindow(deleteDialog);
      await deleteDialog.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(editDialog).toBeHidden();
      await reopenedSettings.getByTitle("New profile from this chat's settings").click();
      await expect(editor).toBeVisible();
      await page.evaluate(async (id) => {
        const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as {
          useChatStore: { getState: () => { setActiveChatId: (id: string) => void } };
        };
        useChatStore.getState().setActiveChatId(id);
      }, otherChat.id);
      await expect(editor).toBeHidden();
    }
    expect(errors).toEqual([]);
  } finally {
    await testInfo.attach("browser diagnostics", {
      body: JSON.stringify({ errors, consoleErrors, failedRequests }),
      contentType: "application/json",
    });
    const list = await request.get("/api/chat-presets?mode=roleplay");
    if (list.ok()) {
      const profiles = (await list.json()) as Array<{ id: string; name: string }>;
      for (const profile of profiles.filter((profile) => profile.name === profileName)) {
        await request.delete(`/api/chat-presets/${profile.id}`);
      }
    }
    await request.delete(`/api/chats/${chat.id}`);
    await request.delete(`/api/chats/${otherChat.id}`);
    await request.delete(`/api/characters/personas/${persona.id}`);
  }
});
