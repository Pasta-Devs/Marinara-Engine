import { expect, test } from "@playwright/test";

test("the standalone authorization page follows the device theme without the app shell", async ({ page }) => {
  // A local cancellation renders the real callback page without starting OAuth or contacting Spotify.
  await page.emulateMedia({ colorScheme: "dark" });
  const result = await page.goto("/api/spotify/callback?error=denied");
  expect(result?.status()).toBe(400);
  const title = page.getByRole("heading", { name: "Spotify Authorization Failed" });
  await expect(title).toBeVisible();
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(18, 17, 20)");
  await expect(title).toHaveCSS("color", "rgb(248, 165, 165)");

  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(250, 248, 255)");
  await expect(title).toHaveCSS("color", "rgb(170, 25, 40)");
});
