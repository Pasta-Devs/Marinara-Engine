import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForSidebar } from "./topbar-navigation.js";
import { waitForPickerWindow } from "./character-picker.js";
import { seedUIState } from "./ui-state-fixture.js";
import { inventoryButton } from "./game-inventory-fixture.js";
import { closeChatSettings, drawerToggle, openChatSettings } from "./chat-settings-tools.js";
import { chooseFiles } from "./file-chooser.js";
import { chooseOption } from "./select-field.js";
import { downloadExport } from "./export-save.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

/**
 * A stack of 300 changed without 300 clicks (#6759): split into a chosen size, a typed amount, a
 * merge by dropping one stack on the other, and emptying a stack only after the player says yes.
 * The saved inventory starts in the shape every game saved before stacks had ids, so the first
 * change is also the one that gives it ids.
 */
async function seedGame(request: APIRequestContext) {
  const created = await request.post("/api/chats", {
    data: { name: "Inventory stacks", mode: "game", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const chat = (await created.json()) as { id: string };
  const meta = await request.patch(`/api/chats/${chat.id}/metadata`, {
    data: {
      gameId: "inventory-stacks-fixture",
      gameSessionStatus: "active",
      gameIntroPresented: true,
      gameInventory: [{ name: "Apple", quantity: 300 }],
    },
  });
  expect(meta.ok()).toBeTruthy();
  const saved = await request.post(`/api/chats/${chat.id}/messages`, {
    data: { role: "assistant", content: "An orchard stretches down the hill." },
  });
  expect(saved.ok()).toBeTruthy();
  return chat.id;
}

async function openGameChat(page: Page, chatId: string, theme: "dark" | "light" = "dark") {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    gameInstantTextReveal: true,
    theme,
  });
  await page.addInitScript(
    ({ id, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { id: chatId, appVersion: version },
  );
  await page.goto("/");
}

test("icon packs preview before import and a campaign keeps its choice across reloads", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(120_000);
  const chatId = await seedGame(request);
  const root = "/api/game-tile-packs/boards";
  // Both mobile projects use the same server. Only desktop owns the server-wide default.
  const desktop = testInfo.project.name === "desktop-chromium";
  const id = `orchard-${testInfo.project.name}-${testInfo.workerIndex}`;
  const installedId = "local/" + id;
  const name = testInfo.project.name === "mobile-webkit" ? "Meadow" : "Orchard";
  const choice = async () => {
    const row = await (await request.get(`/api/chats/${chatId}`)).json();
    return typeof row.metadata === "string" ? JSON.parse(row.metadata) : row.metadata;
  };
  const library = async () => (await request.get(root + "/library")).json();
  if (!desktop) {
    // Keep each phone's default private while importing and deleting real packs on the shared server.
    let iconSelection: string | null = null;
    await page.route("**" + root + "/library", async (route) => {
      const packs = (await library()).packs.filter((row: { id: string }) => row.id === installedId);
      await route.fulfill({ json: { packs, iconSelection } });
    });
    await page.route("**" + root + "/icons", async (route) => {
      if (route.request().method() !== "PUT") return route.continue();
      iconSelection = route.request().postDataJSON().packId;
      await route.fulfill({ json: { iconSelection } });
    });
  }
  const agents = async (open: boolean) => {
    await page.evaluate(async (show) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      if (show) useUIStore.getState().openRightPanel("agents");
      else useUIStore.getState().closeRightPanel();
    }, open);
    if (open) await waitForSidebar(page);
  };
  const setChoice = async (label: string) => {
    const settings = await openChatSettings(page);
    const toggle = drawerToggle(settings.locator('[data-drawer="game-icons"]'));
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await chooseOption(page, settings.getByRole("combobox", { name: "Icons for this campaign" }), label);
    await expect(settings.getByRole("combobox", { name: "Icons for this campaign" })).toHaveText(label);
    await page.screenshot({ path: testInfo.outputPath("icon-settings.png") });
    await closeChatSettings(page);
  };
  try {
    await openGameChat(page, chatId, testInfo.project.name === "mobile-webkit" ? "light" : "dark");
    await expect(inventoryButton(page)).toBeVisible({ timeout: 30_000 });
    const png = await page.evaluate(() => {
      const sheet = document.createElement("canvas");
      sheet.width = sheet.height = 48;
      const ctx = sheet.getContext("2d")!;
      ctx.fillStyle = "#b54745";
      ctx.beginPath();
      ctx.arc(24, 28, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#428455";
      ctx.fillRect(22, 4, 12, 8);
      return sheet.toDataURL();
    });
    const pack = {
      boardPackVersion: 1,
      name,
      id,
      version: 1,
      environment: "icons",
      tileSize: 48,
      sheets: [{ id: "fruit", width: 48, height: 48, png }],
      tiles: { ic_item_apple: [{ sheet: "fruit", x: 0, y: 0 }] },
    };
    await agents(true);
    await chooseFiles(page.getByRole("button", { name: "Import an icon pack" }), {
      name: "orchard.icons.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(pack)),
    });
    const dialog = page.getByRole("dialog", { name: "Import an icon pack" });
    await expect(dialog.getByRole("img", { name: "ic_item_apple" })).toBeVisible();
    await expect(dialog.getByText("Version 1 · 1 icon", { exact: false })).toBeVisible();
    expect((await library()).packs.some((row: { id: string }) => row.id === installedId)).toBe(false);
    await page.screenshot({ path: testInfo.outputPath("icon-preview.png"), animations: "disabled" });
    await dialog.getByRole("button", { name: "Import pack" }).click();
    const preview = page.getByRole("button", { name: "Preview " + name, exact: true });
    await expect(preview).toBeVisible();
    await preview.scrollIntoViewIfNeeded();
    const badge = preview.getByText("Default", { exact: true });
    await expect(badge).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("icon-library.png") });
    const defaultPicker = page.getByRole("combobox", { name: "Default for all campaigns" });
    await chooseOption(page, defaultPicker, "No icon pack");
    await expect(defaultPicker).toHaveText("No icon pack");
    await expect(badge).toHaveCount(0);
    if (desktop) await expect.poll(async () => (await library()).iconSelection).toBe("none");
    await agents(false);
    await setChoice(name + " (version 1)");
    await expect.poll(async () => (await choice()).gameIconPack).toBe(installedId);
    await page.reload();
    await inventoryButton(page).click({ timeout: 30_000 });
    const apple = page.getByRole("button", { name: "Apple x300", exact: true });
    await expect(apple.locator('[data-art="icons"]')).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("icon-inventory.png") });
    await page.getByRole("heading", { name: "Inventory", exact: true }).locator("xpath=../../button").click();
    await agents(true);
    await preview.click();
    const detail = page.getByRole("dialog", { name: "Icon packs", exact: true });
    await waitForPickerWindow(detail);
    const saved = await downloadExport(page, () => detail.getByRole("button", { name: "Export", exact: true }).click());
    expect(JSON.parse(readFileSync(await saved.path(), "utf8"))).toEqual({ ...pack, id: installedId });
    const confirmRemoval = async () => {
      await detail.getByRole("button", { name: "Remove", exact: true }).click();
      const prompt = page.getByRole("dialog", { name: "Remove " + name });
      await waitForPickerWindow(prompt);
      await prompt.getByRole("button", { name: "Remove", exact: true }).click();
    };
    if (desktop) {
      const changed = await request.post(root + "/icons", {
        data: { definition: JSON.stringify({ ...pack, version: 2 }) },
      });
      expect(changed.ok()).toBeTruthy();
      await confirmRemoval();
      await expect(detail).toHaveCount(0);
      await expect(preview).toContainText("Version 2");
      await preview.click();
      await expect(detail).toContainText("Version 2");
    }
    await confirmRemoval();
    await expect(preview).toHaveCount(0);
    await agents(false);
    await inventoryButton(page).click();
    await expect(apple.getByText("A", { exact: true })).toBeVisible();
    expect((await choice()).gameInventory).toEqual([{ name: "Apple", quantity: 300 }]);
    if (desktop) {
      // Older hosts accepted an unknown discriminator on the generic import route.
      await page.route("**/api/game-tile-packs/boards/library", (route) => route.fulfill({ json: { packs: [] } }));
      await page.reload();
      await expect(inventoryButton(page)).toBeVisible({ timeout: 30_000 });
      await agents(true);
      await expect(page.getByText("Update the server to manage icon packs.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Import an icon pack" })).toBeDisabled();
    }
  } finally {
    if (desktop) await request.put(root + "/icons", { data: { packId: null } });
    await request.delete(root + "?id=" + encodeURIComponent(installedId));
    await request.delete(`/api/chats/${chatId}?force=true`);
  }
});

test("an inventory stack changes by any amount, splits into a chosen size and merges back", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90000);
  const chatId = await seedGame(request);
  const savedInventory = async () => {
    const row = await (await request.get(`/api/chats/${chatId}`)).json();
    const metadata = typeof row.metadata === "string" ? JSON.parse(row.metadata) : row.metadata;
    return metadata.gameInventory as Array<{ id?: string; name: string; quantity: number }>;
  };
  try {
    await openGameChat(page, chatId);
    await inventoryButton(page).click({ timeout: 30000 });
    const slot = (label: string) => page.getByRole("button", { name: label, exact: true });

    // Split 100 off the 300: two stacks, and nothing gained or lost.
    await slot("Apple x300").click();
    await page.getByRole("button", { name: "Split Apple", exact: true }).click();
    await page.getByLabel("How many go into the new stack? (1 to 299)").fill("100");
    await page.screenshot({ path: testInfo.outputPath("inventory-split.png") });
    await page.getByRole("button", { name: "Split", exact: true }).click();
    await expect(slot("Apple x200")).toBeVisible();
    await expect(slot("Apple x100")).toBeVisible();
    await expect.poll(async () => (await savedInventory()).map((stack) => stack.quantity)).toEqual([200, 100]);
    const [first, second] = await savedInventory();
    expect(first!.id && second!.id && first!.id !== second!.id, "two stacks, told apart by id").toBeTruthy();

    // The split's success toast covers the first row of slots on a phone. A click retried under it keeps the pointer
    // on the toast, which pauses its timer: in nightly run 46562023409 it stayed up for the rest of the test. Let it
    // dismiss first.
    const splitToast = page.locator("[data-sonner-toast]").filter({ hasText: "Split 100 Apple into a new stack." });
    await expect(splitToast).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(splitToast).toHaveCount(0);

    // A typed amount: "+50" adds fifty to the stack that is selected, and only to it.
    await slot("Apple x100").click();
    const amount = page.getByLabel("Apple amount", { exact: true });
    await amount.fill("+50");
    await amount.press("Enter");
    await expect(slot("Apple x150")).toBeVisible();
    await expect(slot("Apple x200")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("inventory-stacks.png") });

    // Dropping one stack on the other of the same item makes them one again.
    // These slots are content below the protected header; let the ordinary success toast dismiss.
    await page.mouse.move(0, 0);
    await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
    const from = await slot("Apple x150").boundingBox();
    const to = await slot("Apple x200").boundingBox();
    expect(from && to).toBeTruthy();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(from!.x + from!.width / 2 + 10, from!.y + from!.height / 2, { steps: 4 });
    await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(slot("Apple x350")).toBeVisible();
    await expect.poll(async () => (await savedInventory()).map((stack) => stack.quantity)).toEqual([350]);

    // Emptying a stack asks first, in the app's own confirmation: declined, the stack stays; accepted, it is gone.
    const confirmation = page.getByRole("dialog", { name: "Confirm Action", exact: true });
    await slot("Apple x350").click();
    await amount.fill("0");
    await amount.press("Enter");
    await waitForPickerWindow(confirmation);
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(slot("Apple x350")).toBeVisible();
    // Asked once: the confirmation taking focus from the field never asks, or empties, a second time.
    await page.evaluate(async () => {
      const { useDialogStore } = await import("/src/stores/dialog.store.ts" as string);
      const counter = window as Window & { inventoryConfirms?: number };
      counter.inventoryConfirms = 0;
      useDialogStore.subscribe((state: { dialog: { kind: string } | null }, previous: { dialog: unknown }) => {
        if (state.dialog?.kind === "confirm" && state.dialog !== previous.dialog)
          counter.inventoryConfirms = (counter.inventoryConfirms ?? 0) + 1;
      });
    });
    await amount.fill("0");
    await amount.press("Enter");
    await waitForPickerWindow(confirmation);
    await confirmation.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(page.getByText("Inventory empty")).toBeVisible();
    await expect.poll(async () => (await savedInventory()).length).toBe(0);
    await expect(confirmation).toHaveCount(0);
    expect(await page.evaluate(() => (window as Window & { inventoryConfirms?: number }).inventoryConfirms)).toBe(1);
  } finally {
    await request.delete(`/api/chats/${chatId}`);
  }
});
