// #10799: an account card without Models drops into a folder, and stays there once a Model is added.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { hideExistingItems } from "./connections-panel.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

test("an empty account card drops into a folder and stays there when a Model is added", async ({
  page,
  request,
}, testInfo) => {
  const tag = `${testInfo.project.name}-${Date.now()}`;
  const mine = new Set<string>();
  const keepMine = (item: { id: string; accountId?: unknown }) =>
    mine.has(item.id) || (typeof item.accountId === "string" && mine.has(item.accountId));
  for (const path of ["/api/connection-accounts", "/api/connections", "/api/connection-folders"])
    await hideExistingItems(page, request, path, keepMine);

  const folder = (await (
    await request.post("/api/connection-folders", { data: { name: `Folder ${tag}` } })
  ).json()) as {
    id: string;
  };
  mine.add(folder.id);
  const created = await request.post("/api/connection-accounts", {
    data: { name: `Empty ${tag}`, provider: "openai", apiKey: "fixture-openai-key-10799", model: "" },
  });
  expect(created.status()).toBe(201);
  const { account, connectionId } = (await created.json()) as { account: { id: string }; connectionId: string };
  mine.add(account.id);
  // The add flow saves one Model, and an account keeps its last one. Unstarred, it is hidden: the card shows
  // "Star a model to list it here" and the panel lists no Models for it (the case from #10799).
  expect(
    (await request.post(`/api/connection-accounts/${account.id}/models/${connectionId}/unstar`)).status(),
  ).toBeLessThan(300);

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
  const folderGroup = panel.locator(`[data-connection-folder-id="${folder.id}"]`);
  const card = panel.locator(`[data-drag-kind="connection"][data-drag-id="${account.id}"]`);
  await expect(folderGroup).toBeVisible();
  await expect(card).toBeVisible();
  await expect(folderGroup.locator(`[data-drag-id="${account.id}"]`)).toHaveCount(0);
  await panel.screenshot({ path: testInfo.outputPath("before.png") });

  // Drag the card by its header onto the folder's header.
  const from = (await card.boundingBox())!;
  const to = (await folderGroup.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 24);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++)
    await page.mouse.move(from.x + from.width / 2, from.y + 24 + ((to.y + 20 - from.y - 24) * step) / 12);
  await page.mouse.up();

  await expect(folderGroup.locator(`[data-drag-id="${account.id}"]`)).toBeVisible();
  const saved = (await (await request.get("/api/connection-accounts")).json()) as Array<{
    id: string;
    folderId: string | null;
  }>;
  expect(saved.find((item) => item.id === account.id)?.folderId).toBe(folder.id);

  // A new Model takes the card's folder: the card does not slip out.
  expect(
    (await request.post(`/api/connection-accounts/${account.id}/for-model`, { data: { model: "gpt-10799" } })).status(),
  ).toBe(201);
  await page.reload();
  await expect(panel).toBeVisible({ timeout: 30_000 });
  await expect(folderGroup.locator(`[data-drag-id="${account.id}"]`)).toBeVisible();
  await expect(folderGroup.getByText("gpt-10799")).toBeVisible();
  await panel.screenshot({ path: testInfo.outputPath("after.png") });
});
