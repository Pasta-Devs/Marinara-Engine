import { expect, test, type Page } from "@playwright/test";
import { UI_PERSISTENCE } from "../packages/client/src/lib/ui-persistence.js";
import { isolateSyncedUISettings } from "./ui-state-fixture.js";

// The very first screen: "Are you 18 or older?", then the terms of use. Every other spec starts past it, by the answers
// that global-setup.mjs saves on the server. e2e/web-core-bed/connect-screen.bed.ts opens the phone apps' own screen, and
// desktop/language-smoke.mjs has a No quit the desktop app.

const ADULT = "adult-confirmed";
const TERMS = "terms-of-use";
const NOW = new Date(2026, 5, 15, 12);

const screenOf = (page: Page) => page.locator('[data-component="FirstStartTerms"]');
const languageOf = (page: Page) => page.getByRole("dialog", { name: "Choose your language", exact: true });
const app = (page: Page) => page.locator('[data-component="AppShell"]');
const question = (page: Page) => page.getByRole("dialog", { name: "Are you 18 or older?", exact: true });
const terms = (page: Page) => page.getByRole("dialog", { name: "Terms of use", exact: true });
const answer = (page: Page, name: "Yes" | "No" | "Accept") =>
  screenOf(page).getByRole("button", { name, exact: true }).click();

type Saved = { [ADULT]?: string; [TERMS]?: string };

/** A server of its own for the page. `settings`: its saved UI settings, none on a new install. */
async function openInstall(
  page: Page,
  { settings = null, saved = {} }: { settings?: object | null; saved?: Saved } = {},
) {
  const server = { saved, works: true, saves: [] as [key: string, value: unknown][] };
  await page.clock.setFixedTime(NOW);
  await isolateSyncedUISettings(page);
  if (settings) {
    await page.route("**/api/app-settings/ui", (route) =>
      route.fulfill({ json: { value: JSON.stringify({ ...settings, __updatedAt: NOW.getTime() }) } }),
    );
  }
  for (const key of [ADULT, TERMS] as const) {
    await page.route(`**/api/app-settings/${key}`, async (route) => {
      if (route.request().method() !== "PUT") return route.fulfill({ json: { value: server.saved[key] ?? "" } });
      const { value } = route.request().postDataJSON() as { value: string };
      server.saves.push([key, JSON.parse(value)]);
      if (!server.works) return route.fulfill({ status: 507, json: { error: "The disk is full" } });
      server.saved[key] = value;
      return route.fulfill({ json: { value } });
    });
  }
  return server;
}

/** What an install from before this screen has saved. */
const USED = { hasCompletedOnboarding: true, chibiProfessorMariEnabled: false, seasonalThemesDisabled: true };

test("an adult says Yes, accepts the terms, and a new install goes on to its language", async ({ page }) => {
  const server = await openInstall(page);
  await page.goto("/");

  const screen = screenOf(page);
  await expect(question(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(app(page)).toHaveCount(0);
  await expect(screen.getByRole("heading"), "Enter chooses no answer by itself").toBeFocused();
  for (const key of ["Escape", "Enter"]) await page.keyboard.press(key);
  await expect(question(page)).toBeVisible();
  await expect(screen.getByRole("button")).toHaveText(["Yes", "No"]);

  await answer(page, "Yes");
  await expect(terms(page)).toBeVisible();
  await expect(screen.getByRole("heading")).toBeFocused();
  await expect.poll(() => server.saves).toEqual([[ADULT, { confirmedAt: NOW.toISOString() }]]);
  await expect(screen).toContainText("Marinara Engine is for adults only.");
  await expect(screen.getByRole("link", { name: "Terms of use" })).toHaveAttribute(
    "href",
    "https://marinaraengine.net/terms/",
  );
  await expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
    "href",
    "https://marinaraengine.net/privacy-policy/",
  );

  await answer(page, "Accept");
  await expect(languageOf(page)).toBeVisible();
  await expect(screen).toHaveCount(0);
  await expect.poll(() => server.saves.slice(1)).toEqual([[TERMS, { version: 1, acceptedAt: NOW.toISOString() }]]);

  await page.reload();
  await expect(languageOf(page)).toBeVisible();
  await expect(screen).toHaveCount(0);
});

test("a No leaves a last word, until the page was closed and opened again", async ({ page, context }) => {
  const server = await openInstall(page);
  await page.goto("/");
  await answer(page, "No");
  for (const reloaded of [false, true]) {
    if (reloaded) await page.reload();
    const last = page.getByRole("dialog", { name: "Marinara Engine is for adults only", exact: true });
    await expect(last).toContainText("You can close this page now.");
    await expect(last.getByRole("heading")).toBeFocused();
    await expect(last.getByRole("button")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(last).toBeVisible();
  }
  await expect(app(page)).toHaveCount(0);
  expect(server.saves).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => /adult|terms/u.test(key)))).toEqual([]);

  const again = await context.newPage();
  await openInstall(again);
  await again.goto("/");
  await expect(question(again)).toBeVisible();
});

test("a No in the desktop app asks it to quit", async ({ page }) => {
  await openInstall(page);
  // What desktop/preload.cjs gives the page.
  await page.addInitScript(() => {
    Object.assign(window, { marinaraQuit: () => void (document.documentElement.dataset.quit = "asked") });
  });
  await page.goto("/");
  await answer(page, "No");
  await expect(page.locator("html")).toHaveAttribute("data-quit", "asked");
  await expect(screenOf(page)).toContainText("You can close the app now.");
});

test("a Yes counts from then on: a start before the terms were accepted shows the terms alone", async ({ page }) => {
  const server = await openInstall(page);
  await page.goto("/");
  await answer(page, "Yes");
  await expect(terms(page)).toBeVisible();
  await expect.poll(() => server.saved[ADULT]).toBeTruthy();
  await page.reload();
  await expect(terms(page)).toBeVisible();
  await expect(question(page)).toHaveCount(0);
  await answer(page, "Accept");
  await expect(languageOf(page)).toBeVisible();
});

test("a new version of the terms shows the terms alone", async ({ page }) => {
  const at = "2026-01-01T00:00:00.000Z";
  await openInstall(page, {
    settings: USED,
    saved: { [ADULT]: JSON.stringify({ confirmedAt: at }), [TERMS]: JSON.stringify({ version: 0, acceptedAt: at }) },
  });
  await page.goto("/");
  await expect(terms(page)).toBeVisible();
  await expect(question(page)).toHaveCount(0);
  await answer(page, "Accept");
  await expect(app(page)).toBeVisible();
});

test("an install from before is asked once, and its other browsers are not", async ({ page, browser }) => {
  const server = await openInstall(page, { settings: USED });
  await page.goto("/");
  await answer(page, "Yes");
  await answer(page, "Accept");
  await expect(app(page)).toBeVisible();
  await expect(page.locator('[data-component="OnboardingTutorial.Card"]')).toHaveCount(0);
  await expect.poll(() => Object.keys(server.saved)).toEqual([ADULT, TERMS]);

  const { baseURL } = test.info().project.use;
  const other = await browser.newPage({ baseURL });
  await openInstall(other, { settings: USED, saved: server.saved });
  await other.goto("/");
  await expect(app(other)).toBeVisible();
  await expect(screenOf(other)).toHaveCount(0);
  await other.close();
});

test("a server that cannot save the answers keeps nobody out, and gets them at the next start", async ({ page }) => {
  const server = await openInstall(page, { settings: USED });
  server.works = false;
  await page.goto("/");
  await answer(page, "Yes");
  await answer(page, "Accept");
  await expect(app(page)).toBeVisible();
  await expect.poll(() => new Set(server.saves.map(([key]) => key)).size).toBe(2);
  expect(server.saved).toEqual({});

  server.works = true;
  await page.reload();
  await expect(app(page)).toBeVisible();
  await expect
    .poll(() => server.saved)
    .toEqual({
      [ADULT]: JSON.stringify({ confirmedAt: NOW.toISOString() }),
      [TERMS]: JSON.stringify({ version: 1, acceptedAt: NOW.toISOString() }),
    });
});

test("a server that does not say whether somebody answered asks, and keeps nobody waiting", async ({ page }) => {
  await openInstall(page, { settings: USED });
  for (const key of [ADULT, TERMS]) {
    await page.route(`**/api/app-settings/${key}`, (route) =>
      route.fulfill({ status: 500, json: { error: "stand-in" } }),
    );
  }
  await page.goto("/");
  await expect(question(page)).toBeVisible({ timeout: 20_000 });
});

test("the terms follow a Yes at once, and a late Yes of the server opens the app, but not after a No", async ({
  page,
  browser,
}) => {
  /** The server holds its answer about `key` back until the returned function is called. */
  const openLate = async (on: Page, key: keyof Saved, value: string, saved: Saved = {}) => {
    let say = () => {};
    const said = new Promise<void>((resolve) => (say = resolve));
    await openInstall(on, { settings: USED, saved });
    await on.route(`**/api/app-settings/${key}`, async (route) => {
      if (route.request().method() === "GET") await said;
      await route.fulfill({ json: { value } });
    });
    await on.goto("/");
    await expect(question(on)).toBeVisible({ timeout: 20_000 });
    return say;
  };

  const sayTerms = await openLate(page, TERMS, "");
  await answer(page, "Yes");
  await expect(terms(page)).toBeVisible({ timeout: 2_000 });
  sayTerms();
  await answer(page, "Accept");
  await expect(app(page)).toBeVisible();

  // Somebody answered on another device: the question that came up meanwhile goes away by itself, and stays away.
  const { baseURL } = test.info().project.use;
  const slow = await browser.newPage({ baseURL });
  const accepted = JSON.stringify({ version: 1, acceptedAt: NOW.toISOString() });
  const saySlow = await openLate(slow, ADULT, JSON.stringify({ confirmedAt: NOW.toISOString() }), {
    [TERMS]: accepted,
  });
  saySlow();
  await expect(app(slow)).toBeVisible();
  await expect(screenOf(slow)).toHaveCount(0);
  await slow.route("**/api/app-settings/{adult-confirmed,terms-of-use}", (route) => route.abort());
  await slow.reload();
  await expect(app(slow)).toBeVisible();
  await slow.close();

  const other = await browser.newPage({ baseURL });
  const sayAdult = await openLate(other, ADULT, JSON.stringify({ confirmedAt: NOW.toISOString() }));
  await answer(other, "No");
  const heard = other.waitForResponse(`**/api/app-settings/${ADULT}`);
  sayAdult();
  await (await heard).finished();
  await other.waitForTimeout(500);
  await expect(screenOf(other)).toContainText("You can close this page now.");
  // Nor does a reload, although the server answers in time now.
  const heardAgain = other.waitForResponse(`**/api/app-settings/${ADULT}`);
  await other.reload();
  await (await heardAgain).finished();
  await other.waitForTimeout(500);
  await expect(screenOf(other)).toContainText("You can close this page now.");
  expect(await other.evaluate((key) => localStorage.getItem(`marinara-${key}`), ADULT)).toBeNull();
  await other.close();
});

test("the screen fits a narrow phone, large text and a language written from right to left", async ({ page }) => {
  await openInstall(page);
  await page.route("**/api/ui-languages/ar", (route) =>
    route.fulfill({
      json: { _meta: { locale: "ar", direction: "rtl" }, "onboarding.terms.age.title": "هل عمرك 18 عامًا أو أكثر؟" },
    }),
  );
  await page.addInitScript(
    ({ name, version, state }) => localStorage.setItem(name, JSON.stringify({ state, version })),
    { ...UI_PERSISTENCE, state: { ...USED, language: "ar" } },
  );
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "هل عمرك 18 عامًا أو أكثر؟" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const reach = () =>
    screenOf(page).evaluate((dialog) => {
      const wrong: string[] = [];
      for (const one of dialog.querySelectorAll<HTMLElement>("h2, p, li, button, a")) {
        one.scrollIntoView({ block: "nearest" });
        const box = one.getBoundingClientRect();
        const name = one.textContent!.trim().slice(0, 30);
        if (box.left < 0 || box.right > innerWidth + 0.5) wrong.push(`${name}: ${box.left} to ${box.right}`);
        // A paragraph in large text can be taller than what scrolls it.
        const room = one.closest(".overflow-y-auto")?.clientHeight ?? innerHeight;
        if (box.height < room && (box.top < -0.5 || box.bottom > innerHeight + 0.5)) {
          wrong.push(`${name}: ${box.top} to ${box.bottom} of ${innerHeight}`);
        }
        if (one.matches("button, a") && box.height < 43.5) wrong.push(`${name} is ${box.height} high`);
      }
      return wrong;
    });
  for (const step of ["the question", "the terms"]) {
    if (step === "the terms") await answer(page, "Yes");
    for (const [width, height, text] of [
      [360, 640, 16],
      [360, 640, 32],
      [640, 360, 16],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate((size) => (document.documentElement.style.fontSize = `${size}px`), text);
      await expect.poll(reach, { message: `${step} at ${width} by ${height}, text ${text}` }).toEqual([]);
    }
  }
});
