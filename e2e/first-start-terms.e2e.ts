import { expect, test, type Page } from "@playwright/test";
import { UI_PERSISTENCE } from "../packages/client/src/lib/ui-persistence.js";
import { TERMS_STORAGE_KEY } from "../scripts/first-start-terms.mjs";
import { isolateSyncedUISettings } from "./ui-state-fixture.js";

// The very first screen: the date of birth, then the terms of use. Every other spec starts past it, by the answer that
// global-setup.mjs saves on the server. scripts/regressions/ui/first-start-terms.regression.ts has the dates, and
// e2e/web-core-bed/connect-screen.bed.ts the phone apps' own screen.

const TERMS_URL = "**/api/app-settings/terms-of-use";
/** Noon, so that the machine's time zone moves nobody's birthday. */
const TODAY = new Date(2026, 5, 15, 12);

const screenOf = (page: Page) => page.locator('[data-component="FirstStartTerms"]');
const languageOf = (page: Page) => page.getByRole("dialog", { name: "Choose your language", exact: true });
const app = (page: Page) => page.locator('[data-component="AppShell"]');
const title = (page: Page, name: string) => screenOf(page).getByRole("heading", { name, exact: true });
const birthTitle = (page: Page) => title(page, "When were you born?");

/** A server of its own for the page. `settings`: its saved UI settings, none on a new install. */
async function openInstall(page: Page, { settings = null }: { settings?: object | null } = {}) {
  const server = { terms: "", works: true, saves: [] as unknown[] };
  await page.clock.setFixedTime(TODAY);
  await isolateSyncedUISettings(page);
  if (settings) {
    await page.route("**/api/app-settings/ui", (route) =>
      route.fulfill({ json: { value: JSON.stringify({ ...settings, __updatedAt: TODAY.getTime() }) } }),
    );
  }
  await page.route(TERMS_URL, async (route) => {
    if (route.request().method() !== "PUT") return route.fulfill({ json: { value: server.terms } });
    server.saves.push(route.request().postDataJSON());
    if (!server.works) return route.fulfill({ status: 507, json: { error: "The disk is full" } });
    server.terms = (route.request().postDataJSON() as { value: string }).value;
    return route.fulfill({ json: { value: server.terms } });
  });
  return server;
}

/** Types a date and goes on with Enter. */
async function born(page: Page, day: string, month: string, year: string) {
  const screen = screenOf(page);
  await screen.getByLabel("Day", { exact: true }).fill(day);
  await screen.getByLabel("Month", { exact: true }).fill(month);
  await screen.getByLabel("Year", { exact: true }).fill(year);
  await screen.getByLabel("Year", { exact: true }).press("Enter");
}
const accept = (page: Page) => screenOf(page).getByRole("button", { name: "Accept", exact: true });

/** What an install from before this screen has saved. */
const USED = { hasCompletedOnboarding: true, chibiProfessorMariEnabled: false, seasonalThemesDisabled: true };

test("an adult types a date, accepts the terms, and a new install goes on to its language", async ({ page }) => {
  const server = await openInstall(page);
  const sent: string[] = [];
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
  await page.goto("/");

  const screen = screenOf(page);
  await expect(birthTitle(page)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByRole("dialog", { name: "When were you born?" })).toBeVisible();
  await expect(app(page)).toHaveCount(0);
  await expect(screen, "no hint about the answer that opens the app").not.toContainText(/18|adult/iu);
  await expect(screen.getByRole("textbox").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(birthTitle(page)).toBeVisible();

  await born(page, "31", "2", "1987");
  await expect(screen.getByRole("alert")).toContainText("That is not a date of birth.");
  await expect(screen.getByRole("textbox").first()).toBeFocused();
  await born(page, "23", "11", "1987");
  await expect(title(page, "Terms of use")).toBeFocused();
  await expect(screen).toContainText("Marinara Engine is for adults only.");
  await expect(screen.getByRole("link", { name: "Terms of use" })).toHaveAttribute(
    "href",
    "https://marinaraengine.net/terms/",
  );
  await expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
    "href",
    "https://marinaraengine.net/privacy-policy/",
  );
  expect(server.saves).toEqual([]);

  await accept(page).click();
  await expect(languageOf(page)).toBeVisible();
  await expect(screen).toHaveCount(0);
  const answer = { version: 1, acceptedAt: TODAY.toISOString() };
  await expect.poll(() => server.saves).toEqual([{ value: JSON.stringify(answer) }]);
  await expect
    .poll(() => page.evaluate((key) => localStorage.getItem(key), TERMS_STORAGE_KEY))
    .toBe(JSON.stringify(answer));
  const kept = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(`${kept} ${sent.join(" ")}`, "the date is neither saved nor sent").not.toMatch(/1987/u);

  await page.reload();
  await expect(languageOf(page)).toBeVisible();
  await expect(screen).toHaveCount(0);
});

test("somebody under 18 does not get in, until the app was closed and opened again", async ({ page, context }) => {
  const server = await openInstall(page);
  await page.goto("/");
  // 18 tomorrow.
  await born(page, "16", "6", "2008");
  for (const reloaded of [false, true]) {
    if (reloaded) await page.reload();
    await expect(title(page, "Sorry, not yet")).toBeFocused();
    await expect(screenOf(page).getByRole("button")).toHaveCount(0);
    await expect(screenOf(page).getByRole("textbox")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(1);
  }
  await expect(app(page)).toHaveCount(0);
  expect(server.saves).toEqual([]);

  const again = await context.newPage();
  await openInstall(again);
  await again.goto("/");
  await expect(birthTitle(again)).toBeVisible();
});

test("on the 18th birthday the app opens", async ({ page }) => {
  await openInstall(page);
  await page.goto("/");
  await born(page, "15", "6", "2008");
  await expect(title(page, "Terms of use")).toBeVisible();
  await accept(page).click();
  await expect(languageOf(page)).toBeVisible();
});

test("an install from before is asked once, and its other browsers are not", async ({ page, browser }) => {
  const server = await openInstall(page, { settings: USED });
  await page.goto("/");
  await expect(birthTitle(page)).toBeVisible();
  await born(page, "1", "1", "1990");
  await accept(page).click();
  await expect(app(page)).toBeVisible();
  await expect(page.locator('[data-component="OnboardingTutorial.Card"]')).toHaveCount(0);
  await expect.poll(() => server.terms).not.toBe("");

  const { baseURL } = test.info().project.use;
  const other = await browser.newPage({ baseURL });
  (await openInstall(other, { settings: USED })).terms = server.terms;
  await other.goto("/");
  await expect(app(other)).toBeVisible();
  await expect(screenOf(other)).toHaveCount(0);
  await other.close();
});

test("a server that cannot save the answer keeps nobody out, and gets it at the next start", async ({ page }) => {
  const server = await openInstall(page, { settings: USED });
  server.works = false;
  await page.goto("/");
  await born(page, "1", "1", "1990");
  await accept(page).click();
  await expect(app(page)).toBeVisible();
  await expect.poll(() => server.saves.length).toBeGreaterThan(0);
  expect(server.terms).toBe("");

  server.works = true;
  await page.reload();
  await expect(app(page)).toBeVisible();
  await expect.poll(() => server.terms).toContain(`"acceptedAt":"${TODAY.toISOString()}"`);
  expect(server.terms).not.toContain("unsaved");
});

test("a server that does not say whether somebody answered asks, and keeps nobody waiting", async ({ page }) => {
  await openInstall(page, { settings: USED });
  await page.route(TERMS_URL, (route) => route.fulfill({ status: 500, json: { error: "stand-in" } }));
  await page.goto("/");
  await expect(birthTitle(page)).toBeVisible({ timeout: 20_000 });
});

test("the screen fits a narrow phone, large text and a language written from right to left", async ({ page }) => {
  await openInstall(page);
  await page.route("**/api/ui-languages/ar", (route) =>
    route.fulfill({
      json: { _meta: { locale: "ar", direction: "rtl" }, "onboarding.terms.birth.title": "متى وُلدت؟" },
    }),
  );
  await page.addInitScript(
    ({ name, version, state }) => localStorage.setItem(name, JSON.stringify({ state, version })),
    { ...UI_PERSISTENCE, state: { ...USED, language: "ar" } },
  );
  await page.goto("/");
  await expect(title(page, "متى وُلدت؟")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  const reach = () =>
    screenOf(page).evaluate((dialog) => {
      const wrong: string[] = [];
      for (const one of dialog.querySelectorAll<HTMLElement>("h2, p, li, label, input, button, a")) {
        one.scrollIntoView({ block: "nearest" });
        const box = one.getBoundingClientRect();
        const name = one.textContent!.trim().slice(0, 30) || one.tagName;
        if (box.left < 0 || box.right > innerWidth + 0.5) wrong.push(`${name}: ${box.left} to ${box.right}`);
        if (box.height < innerHeight && (box.top < -0.5 || box.bottom > innerHeight + 0.5)) {
          wrong.push(`${name}: ${box.top} to ${box.bottom} of ${innerHeight}`);
        }
        if (one.matches("button, input, a") && box.height < 43.5) wrong.push(`${name} is ${box.height} high`);
      }
      return wrong;
    });
  for (const [width, height, text] of [
    [360, 640, 16],
    [360, 640, 32],
    [640, 360, 16],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate((size) => (document.documentElement.style.fontSize = `${size}px`), text);
    await expect.poll(reach, { message: `the date at ${width} by ${height}, text ${text}` }).toEqual([]);
  }
  await born(page, "١", "١", "١٩٩٠");
  await expect(title(page, "Terms of use")).toBeFocused();
  await expect.poll(reach, { message: "the terms" }).toEqual([]);
});
