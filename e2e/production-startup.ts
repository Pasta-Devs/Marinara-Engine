import { expect, test, type Page } from "@playwright/test";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { prepareApp, seedUIState } from "./ui-state-fixture.js";

test("the production frontend mounts and survives a reload without startup errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page.locator('script[type="module"][src^="/assets/"]')).toHaveCount(1);
  await expect(page.locator('[data-component="TopBar"]'), errors.join("\n")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What shall we cook tonight?" })).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-component="TopBar"]')).toBeVisible();
  expect(errors).toEqual([]);
});

/** Opens Home and lists every address the page itself navigates to afterwards. */
async function openHome(page: Page) {
  await prepareApp(page);
  await page.goto("/");
  await expect(page.locator('[data-component="TopBar"]')).toBeVisible();
  const navigations: string[] = [];
  page.on("request", (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations.push(request.url());
  });
  return navigations;
}

// The dev server's imports report no vite:preloadError, so the two cases below need the built client.
test("a screen first opened while the server is down waits for it on Marinara's own page", async ({ page }) => {
  const navigations = await openHome(page);
  await page.route("**/*", (route) => route.abort("connectionrefused"));
  await clickTopbarPanel(page, "settings");

  await expect(page.getByRole("heading", { name: "The Marinara server can't be reached.", exact: true })).toBeVisible();
  await expect(page.getByText("Marinara comes back by itself once the server answers again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reload", exact: true })).toBeVisible();
  await expect(page.locator("pre")).toHaveCount(0);
  await page.waitForRequest("**/api/health");
  await page.waitForRequest("**/api/health");
  expect(navigations).toEqual([]);

  await page.unroute("**/*");
  await expect(page.locator('[data-component="TopBar"]')).toBeVisible();
  expect(navigations).toEqual([expect.stringContaining("chunk_reload=")]);
  await clickTopbarPanel(page, "settings");
  await expect(page.getByRole("tab", { name: "Advanced", exact: true })).toBeVisible();
  expect(navigations).toHaveLength(1);
});

test("a script the server no longer has reloads the page once, and its error shows only if that did not help", async ({
  page,
}) => {
  const navigations = await openHome(page);
  await page.route("**/assets/SettingsPanel-*.js", (route) => route.fulfill({ status: 404 }));
  await page.evaluate(() => {
    new MutationObserver(() => {
      if (document.querySelector("pre")) sessionStorage.setItem("error-flashed", "yes");
    }).observe(document.body, { childList: true, subtree: true });
  });
  await clickTopbarPanel(page, "settings");
  await expect.poll(() => navigations).toEqual([expect.stringContaining("chunk_reload=")]);
  await expect(page.locator('[data-component="TopBar"]')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem("error-flashed"))).toBeNull();

  await clickTopbarPanel(page, "settings");
  await expect(page.getByRole("heading", { name: "Marinara hit a recoverable UI error.", exact: true })).toBeVisible();
  await expect(page.locator("pre")).toBeVisible();
  expect(navigations).toHaveLength(1);
});
