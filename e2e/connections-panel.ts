import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { clickTopbarPanel, waitForSidebar } from "./topbar-navigation.js";

/**
 * Since #8456 the Connections panel, the editors and the model switcher read every model's list. A fixture, or a
 * model an earlier spec left behind, with an unreachable address answers 502 (without an address, 400), and the
 * browser logs that as a console error. A test that does not look at model lists serves them empty.
 */
export async function serveEmptyModelLists(page: Page) {
  await page.route("**/api/connections/*/models*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ models: [] }) }),
  );
}

type ListedItem = { id: string } & Record<string, unknown>;

/**
 * The shared test server keeps what earlier specs made. Hides the items `path` (such as "/api/connections") lists
 * now from the page's GETs of it, so the page shows only what the spec adds next.
 *
 * Tests running at the same time (more workers, `--repeat-each`) add items to the same server while this one runs,
 * and a snapshot can't hide those. Pass `keep` to show only the spec's own items: it runs on every GET, so it can
 * read ids the spec learns after this call.
 */
export async function hideExistingItems(
  page: Page,
  request: APIRequestContext,
  path: string,
  keep?: (item: ListedItem) => boolean,
) {
  const items = (await (await request.get(path)).json()) as Array<{ id: string }>;
  const hidden = new Set(items.map((item) => item.id));
  await page.route(`**${path}`, async (route) => {
    if (route.request().method() !== "GET" || new URL(route.request().url()).pathname !== path) {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const body = ((await response.json()) as ListedItem[]).filter(
      (item) => !hidden.has(item.id) && (keep?.(item) ?? true),
    );
    await route.fulfill({ response, json: body });
  });
  return { items, hidden };
}

/** Variant D: a Model shows on its Connection's page; the panel search lists every Model first. */
export async function openConnectionsPanelModel(panel: Locator, name: string) {
  await panel.getByRole("searchbox", { name: "Search models and accounts" }).fill(name);
  await panel.locator("[data-connection-id]").filter({ hasText: name }).first().click();
  await waitForModelEditor(panel.page());
}

/**
 * Opens the Connections panel unless it shows. Right after a load the panel can still be on its way, so a click
 * may close it and the retry opens it again.
 */
export async function openConnectionsPanel(page: Page) {
  // The closing sidebar is inert while its contents slide off the edge.
  const panel = page.locator("[data-connections-panel]:not([inert] *)").filter({ visible: true });
  await expect(async () => {
    if (!(await panel.count())) await clickTopbarPanel(page, "connections");
    await expect(panel.first()).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await waitForSidebar(page);
}

/** A narrow panel keeps the page it showed last; go back to the list first. */
export async function showConnectionsList(page: Page) {
  await openConnectionsPanel(page);
  const back = page.locator("[data-connections-back]").filter({ visible: true });
  if (await back.count()) await back.first().click();
}

/**
 * Opens an engine's settings card. Speech to text opens from its Defaults tile: on the engine's page when it is set
 * up, in the Add window when it is not. The Voice tile picks the voice Model instead (#8456), so "voice" opens the
 * Voice job's settings window from its gear, which shows the Text to Speech settings whether voice is on or off.
 */
export async function openDefaultsTile(page: Page, tile: "voice" | "stt") {
  if (tile === "voice") {
    await openJobSettings(page, "voice");
    return;
  }
  await (await revealDefaultsTile(page, tile)).click();
}

/** Shows a Defaults tile without opening it: unfolds the box and its "more roles" list when needed. */
export async function revealDefaultsTile(page: Page, tile: "voice" | "stt") {
  await openConnectionsPanel(page);
  const tileButton = page.locator(`[data-defaults-tile="${tile}"]`).filter({ visible: true });
  const mainTile = page.locator('[data-defaults-tile="main"]').filter({ visible: true });
  if (!(await tileButton.count())) {
    await showConnectionsList(page);
    // The Defaults box remembers its fold; unfold it only when it is folded.
    if (!(await mainTile.count()))
      await page.locator('[data-connections-row="defaults"]').filter({ visible: true }).click();
  }
  await expect(mainTile).toBeVisible();
  if (!(await tileButton.count())) {
    await page.locator("[data-defaults-unused]").filter({ visible: true }).click();
  }
  await expect(tileButton).toBeVisible();
  return tileButton;
}

export function ttsConfigCard(page: Page) {
  return page.locator('[data-component="TTSConfigCard"]').filter({ visible: true });
}

/** Opens a job's settings window from its gear in the Connections panel. */
export async function openJobSettings(page: Page, job: string) {
  await openConnectionsPanel(page);
  const role = page
    .locator("[data-connections-panel]")
    .filter({ visible: true })
    .locator(`[data-defaults-role="${job}"]`);
  await role.scrollIntoViewIfNeeded();
  await role.getByRole("button", { name: / settings$/ }).click();
  const settings = page.getByRole("dialog");
  await waitForPickerWindow(settings);
  return settings;
}

/** Wait until the open model editor takes a press: on a phone it is a sheet that slides up. */
export async function waitForModelEditor(page: Page) {
  await waitForPickerWindow(page.locator('[role="dialog"]:is(.mari-editor-shell, :has(.mari-editor-shell))'));
}
