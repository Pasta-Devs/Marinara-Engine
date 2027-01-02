// #10799: account cards have their own folder. An account card with no listed Models drops into a folder and stays
// there once a Model is added; a Model filed in a folder of its own shows there on a split copy of its card.
import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { hideExistingItems, serveEmptyModelLists } from "./connections-panel.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

// Other specs open Connections on this server. Remove models before their accounts and folders.
const cleanup: string[] = [];
test.afterEach(async ({ page, request }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  for (const path of cleanup.splice(0).reverse()) expect.soft((await request.delete(path)).ok(), path).toBeTruthy();
});

/** Shows only what the test makes; returns helpers to make folders and accounts, then opens the panel by folder. */
async function setup(page: Page, request: APIRequestContext, testInfo: TestInfo) {
  const tag = `${testInfo.project.name}-${Date.now()}`;
  const mine = new Set<string>();
  const keepMine = (item: { id: string; accountId?: unknown }) =>
    mine.has(item.id) || (typeof item.accountId === "string" && mine.has(item.accountId));
  for (const path of ["/api/connection-accounts", "/api/connections", "/api/connection-folders"])
    await hideExistingItems(page, request, path, keepMine);
  const addFolder = async (name: string) => {
    const folder = (await (
      await request.post("/api/connection-folders", { data: { name: `${name} ${tag}` } })
    ).json()) as { id: string; name: string };
    cleanup.push(`/api/connection-folders/${folder.id}`);
    mine.add(folder.id);
    return folder;
  };
  const addAccount = async (name: string) => {
    const created = await request.post("/api/connection-accounts", {
      data: { name: `${name} ${tag}`, provider: "openai", apiKey: "fixture-openai-key-10799", model: "" },
    });
    expect(created.status()).toBe(201);
    const { account, connectionId } = (await created.json()) as {
      account: { id: string; name: string };
      connectionId: string;
    };
    cleanup.push(`/api/connection-accounts/${account.id}`, `/api/connections/${connectionId}`);
    mine.add(account.id);
    return account;
  };
  const addModel = async (accountId: string, model: string) => {
    const added = await request.post(`/api/connection-accounts/${accountId}/for-model`, { data: { model } });
    expect(added.status()).toBe(201);
    const { connectionId } = (await added.json()) as { connectionId: string };
    cleanup.push(`/api/connections/${connectionId}`);
    return connectionId;
  };
  const open = async () => {
    await serveEmptyModelLists(page);
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "connections",
      connectionsGroupBy: "folder",
      chibiProfessorMariEnabled: false,
      theme: "dark",
    });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
    await page.goto("/");
    const panel = page.locator("[data-connections-panel]").filter({ visible: true });
    await expect(panel).toBeVisible({ timeout: 30_000 });
    return panel;
  };
  const accountFolder = async (accountId: string) =>
    (
      (await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string; folderId: string | null }>
    ).find((item) => item.id === accountId)?.folderId;
  return { addFolder, addAccount, addModel, open, accountFolder };
}

/** Drags `card` by its header onto the header of `target`. */
async function dragOnto(page: Page, card: Locator, target: Locator) {
  const from = (await card.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 24);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++)
    await page.mouse.move(from.x + from.width / 2, from.y + 24 + ((to.y + 20 - from.y - 24) * step) / 12);
  await page.mouse.up();
}

test("an empty account card drops into a folder and stays there when a Model is added", async ({
  page,
  request,
}, testInfo) => {
  const { addFolder, addAccount, addModel, open, accountFolder } = await setup(page, request, testInfo);
  const folder = await addFolder("Folder");
  // The add flow without a model saves only the catalog anchor, which the panel does not list: the card shows
  // "Star a model to list it here" (the case from #10799).
  const account = await addAccount("Empty");
  const panel = await open();
  const folderGroup = panel.locator(`[data-connection-folder-id="${folder.id}"]`);
  const card = panel.locator(`[data-drag-kind="connection"][data-drag-id="${account.id}"]`);
  await expect(folderGroup).toBeVisible();
  await expect(card).toBeVisible();
  await expect(folderGroup.locator(`[data-drag-id="${account.id}"]`)).toHaveCount(0);
  await panel.screenshot({ path: testInfo.outputPath("before.png") });

  await dragOnto(page, card, folderGroup);
  await expect(folderGroup.locator(`[data-drag-id="${account.id}"]`)).toBeVisible();
  expect(await accountFolder(account.id)).toBe(folder.id);

  // A new Model takes the card's folder: the card does not slip out.
  await addModel(account.id, "gpt-10799");
  await page.reload();
  await expect(panel).toBeVisible({ timeout: 30_000 });
  await expect(folderGroup.locator(`[data-drag-id="${account.id}"]`)).toBeVisible();
  await expect(folderGroup.getByText("gpt-10799")).toBeVisible();
  await panel.screenshot({ path: testInfo.outputPath("after.png") });
});

test("a Model in a folder of its own shows there on a split card, and the account menu moves the card", async ({
  page,
  request,
}, testInfo) => {
  const { addFolder, addAccount, addModel, open, accountFolder } = await setup(page, request, testInfo);
  const home = await addFolder("gemini accounts");
  const carbon = await addFolder("carbon");
  const account = await addAccount("Google");
  await addModel(account.id, "gemini-flash");
  const carbonModel = await addModel(account.id, "gemini-carbon");
  expect(
    (
      await request.post("/api/connection-folders/move-account", {
        data: { accountId: account.id, folderId: home.id, orderedConnectionIds: [] },
      })
    ).status(),
  ).toBe(200);
  // The model's own Folder choice, as its ⋯ menu saves it.
  expect(
    (
      await request.post("/api/connection-folders/move-connection", {
        data: { connectionId: carbonModel, folderId: carbon.id },
      })
    ).status(),
  ).toBe(200);

  const panel = await open();
  const homeGroup = panel.locator(`[data-connection-folder-id="${home.id}"]`);
  const carbonGroup = panel.locator(`[data-connection-folder-id="${carbon.id}"]`);
  const split = carbonGroup.locator(`[data-drag-id="split:${account.id}:${carbon.id}"]`);
  await expect(homeGroup.locator(`[data-drag-id="${account.id}"]`)).toBeVisible();
  await expect(homeGroup.getByText("gemini-flash")).toBeVisible();
  await expect(homeGroup.getByText("gemini-carbon")).toHaveCount(0);
  await expect(split).toBeVisible();
  await expect(split.getByText("gemini-carbon")).toBeVisible();
  await expect(split.getByText("gemini-flash")).toHaveCount(0);
  await panel.screenshot({ path: testInfo.outputPath("split.png") });

  // Dragging the split card onto the account's folder puts its Model back on the main card.
  await dragOnto(page, split, homeGroup);
  await expect(split).toHaveCount(0);
  await expect(homeGroup.getByText("gemini-carbon")).toBeVisible();

  // The account's ⋯ menu files the whole card.
  await homeGroup
    .getByRole("button", { name: `Actions for ${account.name}`, exact: true })
    .first()
    .click();
  await page.getByRole("menuitem", { name: /^Folder/ }).click();
  const dialog = page.getByRole("dialog", { name: `Put ${account.name} in a folder` });
  await waitForPickerWindow(dialog);
  await dialog.getByRole("button", { name: carbon.name }).click();
  await expect(dialog).toHaveCount(0);
  await expect(carbonGroup.locator(`[data-drag-id="${account.id}"]`)).toBeVisible();
  await expect(carbonGroup.getByText("gemini-carbon")).toBeVisible();
  await expect(carbonGroup.getByText("gemini-flash")).toBeVisible();
  expect(await accountFolder(account.id)).toBe(carbon.id);
});
