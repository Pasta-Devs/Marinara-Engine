import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { clickTopbarPanel } from "./topbar-navigation.js";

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

/**
 * Checks the panel's search box on the Accounts tab: always visible from LibraryToolbar. Returns the search input.
 * `container` is the Connections panel or a sidebar that holds it.
 */
export async function panelSearch(container: Locator) {
  const panel = container.locator(":scope[data-connections-panel], [data-connections-panel]");
  await expect(panel).toHaveAttribute("data-connections-models", /^\d+$/u);
  const accountsTab = panel
    .locator('[data-component="ConnectionsTabs"]')
    .getByRole("tab", { name: "Accounts", exact: true });
  if ((await accountsTab.count()) && (await accountsTab.getAttribute("aria-selected")) !== "true") {
    await accountsTab.click();
  }
  const search = panel.getByRole("searchbox", { name: /^Search \d+ models?$/u });
  await expect(search).toBeVisible();
  return search;
}

/** Variant D: a Model shows on its Connection's page; the panel search lists every Model first. */
export async function openConnectionsPanelModel(panel: Locator, name: string) {
  await (await panelSearch(panel)).fill(name);
  await panel.locator("[data-connection-id]").filter({ hasText: name }).first().click();
}

/** Opens the Jobs tab in the Connections panel, unless it shows already. */
export async function openJobsPage(page: Page) {
  await openConnectionsPanel(page);
  const jobsPage = page.locator("[data-connections-jobs-page]").filter({ visible: true });
  if (!(await jobsPage.count())) {
    await page
      .locator('[data-component="ConnectionsTabs"]')
      .filter({ visible: true })
      .getByRole("tab", { name: /^Jobs/ })
      .first()
      .click();
  }
  await expect(jobsPage).toBeVisible();
  return jobsPage;
}

/**
 * Opens the Connections panel unless it shows. Right after a load the panel can still be on its way, so a click
 * may close it; the retry opens it again. A panel closed that way zaps into its button as a copy (#10240) that still
 * matches the panel's selectors, so wait for the copy to go before checking.
 */
export async function openConnectionsPanel(page: Page) {
  const panel = page.locator("[data-connections-panel]").filter({ visible: true });
  await expect(async () => {
    if (!(await panel.count())) await clickTopbarPanel(page, "connections");
    await expect(page.locator("[data-zap-picture]")).toHaveCount(0, { timeout: 3_000 });
    await expect(panel.first()).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
}

/** Switches to the Accounts tab and backs out of any narrow detail page. */
export async function showConnectionsList(page: Page) {
  await openConnectionsPanel(page);
  const accountsTab = page
    .locator('[data-component="ConnectionsTabs"]')
    .filter({ visible: true })
    .getByRole("tab", { name: "Accounts", exact: true });
  if ((await accountsTab.count()) && (await accountsTab.first().getAttribute("aria-selected")) !== "true") {
    await accountsTab.first().click();
  }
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

/** Shows a job's row (or chip) on the Jobs page without opening it. */
async function revealDefaultsTile(page: Page, tile: "voice" | "stt") {
  const jobsPage = await openJobsPage(page);
  const tileButton = jobsPage.locator(`[data-defaults-tile="${tile}"]`);
  await expect(tileButton).toBeVisible();
  return tileButton;
}

export function ttsConfigCard(page: Page) {
  return page.locator('[data-component="TTSConfigCard"]').filter({ visible: true });
}

/** Opens a job's settings window from its gear on the Jobs page. */
export async function openJobSettings(page: Page, job: string) {
  const role = (await openJobsPage(page)).locator(`[data-defaults-role="${job}"]`);
  await role.scrollIntoViewIfNeeded();
  await role.getByRole("button", { name: / settings$/ }).click();
  return page.getByRole("dialog");
}
