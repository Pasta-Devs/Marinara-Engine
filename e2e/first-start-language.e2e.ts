import { expect, test, type Page } from "@playwright/test";
import { mockUILanguagePacks } from "./ui-language-fixtures.js";
import { UI_PERSISTENCE } from "../packages/client/src/lib/ui-persistence.js";

// The language screen before the tour (#11696), on pages that open the app without seeded settings: a new install.
// scripts/regressions/ui/first-start-language.regression.ts has every combination of saved settings.
test.use({ locale: "de-AT" });

const GERMAN = { "onboarding.welcome.title": "Willkommen bei Marinara Engine!", "onboarding.actions.next": "Weiter" };

const screenOf = (page: Page) => page.getByRole("dialog", { name: "Choose your language", exact: true });
const tourOf = (page: Page) => page.locator('[data-component="OnboardingTutorial.Card"]');

/** A server of its own for the page: its saved UI settings (`saved`: "" on a new install), language packs and guides. */
async function openInstall(page: Page, saved: object | null = null) {
  const server = { settings: saved ? JSON.stringify(saved) : "" };
  await page.route("**/api/app-settings/ui", async (route) => {
    if (route.request().method() === "PUT") {
      server.settings = (route.request().postDataJSON() as { value: string }).value;
    }
    await route.fulfill({ json: { value: server.settings } });
  });
  const packs = await mockUILanguagePacks(page, { de: GERMAN });
  await page.route("**/api/docs/language", (route) =>
    route.fulfill({
      json: {
        active: "en",
        configured: false,
        install: null,
        integrity: { ok: true },
        available: [
          { code: "en", label: "English", englishLabel: "English", installed: true, translated: 10, total: 10 },
          { code: "de", label: "Deutsch", englishLabel: "German", installed: false, translated: 10, total: 10 },
        ],
      },
    }),
  );
  return { packs, saved: () => JSON.parse(server.settings || "{}") as Record<string, unknown> };
}

test("a new install chooses its language first, and the tour then opens in it", async ({ page }) => {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  let answerSettings = () => {};
  const settingsAnswered = new Promise<void>((resolve) => (answerSettings = resolve));
  const { packs, saved } = await openInstall(page);
  await page.route("**/api/app-settings/ui", async (route) => {
    await settingsAnswered;
    await route.fallback();
  });
  await page.route("**/api/ui-languages/de", async (route) => {
    if (route.request().method() === "POST") await released;
    await route.fallback();
  });
  await page.goto("/");

  // Until the server has said whether the install is new, there is only the background.
  const root = page.locator("#root");
  await expect(root.locator(":scope > div")).toHaveCount(1);
  await expect(root).toHaveText("");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  answerSettings();

  const screen = screenOf(page);
  await expect(screen).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(tourOf(page)).toHaveCount(0);
  await expect(page.locator('[data-component="AppShell"]')).toHaveCount(0);
  const german = screen.getByRole("radio", { name: "Deutsch", exact: true });
  await expect(screen.getByRole("radiogroup", { name: "Language" }).getByRole("radio")).toHaveCount(12);
  await expect(german).toBeChecked();
  await expect(german).toBeFocused();
  // The answer is not known on any device yet, so a page opened now asks as well.
  await expect.poll(() => saved().firstStartLanguage).toBe("ask");
  expect(packs.downloads).toEqual([]);

  await screen.getByRole("button", { name: "Continue", exact: true }).click();
  const downloading = screen.getByRole("button", { name: "Downloading language pack…", exact: true });
  await expect(downloading).toHaveAttribute("aria-disabled", "true");
  await downloading.click({ force: true });
  await downloading.press("Enter");
  await expect(tourOf(page)).toHaveCount(0);
  release();

  await expect(tourOf(page).getByRole("heading", { name: GERMAN["onboarding.welcome.title"] })).toBeVisible();
  await expect(screen).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  expect(packs.downloads).toEqual(["de"]);
  await expect.poll(saved).toMatchObject({ firstStartLanguage: "done", language: "de" });

  await page.reload();
  await expect(tourOf(page).getByRole("heading", { name: GERMAN["onboarding.welcome.title"] })).toBeVisible();
  await expect(screen).toHaveCount(0);
});

test("the tour's last step suggests the guides in the language chosen first @desktop-only", async ({ page }) => {
  test.slow();
  await openInstall(page);
  await page.goto("/");
  await screenOf(page).getByRole("button", { name: "Continue", exact: true }).click();
  const tour = tourOf(page);
  const guides = tour.locator("#onboarding-docs-language");
  const next = tour.getByRole("button", { name: GERMAN["onboarding.actions.next"], exact: true });
  await expect(next).toBeVisible();
  await expect(async () => {
    if (!(await guides.isVisible())) await next.click({ timeout: 2_000 });
    await expect(guides).toBeVisible({ timeout: 100 });
  }).toPass({ intervals: [50] });
  await expect(guides).toHaveAttribute("data-value", "de");
});

test("a failed download keeps English, says so, and can be tried again or left for English", async ({ page }) => {
  const { packs, saved } = await openInstall(page);
  packs.setOffline(true);
  await page.goto("/");
  const screen = screenOf(page);
  await screen.getByRole("button", { name: "Continue", exact: true }).click();
  const message = screen.getByRole("alert");
  await expect(message).toContainText("Deutsch could not be loaded, so the app stays in English.");
  await expect(message).toBeInViewport({ ratio: 1 });
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(tourOf(page)).toHaveCount(0);

  await screen.getByRole("button", { name: "Try again", exact: true }).click();
  await expect.poll(() => packs.downloads).toEqual(["de", "de"]);
  await expect(message).toBeVisible();
  // Nothing was chosen yet, so the screen is there again after a reload.
  await page.reload();
  await expect(message).toHaveCount(0);
  await screen.getByRole("button", { name: "Continue", exact: true }).click();
  await screen.getByRole("button", { name: "Continue in English", exact: true }).click();

  await expect(tourOf(page).getByRole("heading", { name: "Welcome to Marinara Engine!" })).toBeVisible();
  await expect.poll(saved).toMatchObject({ firstStartLanguage: "done", language: "en" });
  expect(packs.downloads).toEqual(["de", "de", "de"]);
  await page.reload();
  await expect(tourOf(page)).toBeVisible();
  await expect(screen).toHaveCount(0);
});

test("an install from before never gets the screen, not on a replayed tour or in a new browser", async ({ page }) => {
  const loaded: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("FirstStartLanguageScreen")) loaded.push(request.url());
  });
  // The settings an older version saved: they do not have the new mark. This browser has none at all.
  await openInstall(page, { hasCompletedOnboarding: true, chibiProfessorMariEnabled: false, __updatedAt: Date.now() });
  await page.goto("/");
  await expect(page.locator('[data-component="AppShell"]')).toBeVisible();
  await expect(tourOf(page)).toHaveCount(0);

  // Replay tutorial does no more than this.
  await page.evaluate(async () => {
    const { useUIStore } = (await import(
      "/src/stores/ui.store.ts" as string
    )) as typeof import("../packages/client/src/stores/ui.store.js");
    useUIStore.getState().setHasCompletedOnboarding(false);
  });
  await expect(tourOf(page)).toBeVisible();
  await page.reload();
  await expect(tourOf(page)).toBeVisible();

  // The same browser with its storage cleared while the tour is open again.
  await page.evaluate((name) => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(name)) localStorage.removeItem(key);
  }, UI_PERSISTENCE.name);
  await page.reload();
  await expect(tourOf(page)).toBeVisible();
  await expect(screenOf(page)).toHaveCount(0);
  expect(loaded).toEqual([]);
});

test("the screen works with the keyboard and fits a phone held upright and sideways", async ({ page }) => {
  await openInstall(page);
  await page.goto("/");
  const screen = screenOf(page);
  const button = screen.getByRole("button", { name: "Continue", exact: true });
  for (const [width, height] of [
    [390, 844],
    [844, 390],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(button).toBeInViewport({ ratio: 1 });
    const sizes = await screen.evaluate((dialog) => {
      const targets = [...dialog.querySelectorAll<HTMLElement>("label, button")].map((each) =>
        each.getBoundingClientRect(),
      );
      return {
        smallest: Math.min(...targets.flatMap((box) => [box.width, box.height])),
        left: Math.min(...targets.map((box) => box.left)),
        right: Math.max(...targets.map((box) => box.right)),
        page: document.documentElement.scrollWidth,
      };
    });
    expect(sizes.smallest).toBeGreaterThanOrEqual(44);
    expect(sizes.left).toBeGreaterThanOrEqual(0);
    expect(sizes.right).toBeLessThanOrEqual(width);
    expect(sizes.page).toBeLessThanOrEqual(width);
  }

  const german = screen.getByRole("radio", { name: "Deutsch", exact: true });
  const english = screen.getByRole("radio", { name: "English", exact: true });
  await expect(german).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(german, "Tab goes round inside the screen").toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(button).toBeFocused();
  await english.focus();
  await page.keyboard.press("Shift+Tab");
  await expect(button, "also from a language that has the focus and is not chosen").toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(english).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(tourOf(page).getByRole("heading", { name: "Welcome to Marinara Engine!" })).toBeVisible();
});
