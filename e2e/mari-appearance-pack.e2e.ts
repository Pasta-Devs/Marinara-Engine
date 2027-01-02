import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { waitForSidebar } from "./topbar-navigation.js";
import { trackPageFetches, waitForPageFetchesToSettle } from "./page-fetch-fixture.js";
import { seedUIState, syncUISettingsWithServer } from "./ui-state-fixture.js";

async function openOmnibar(page: Page) {
  const shortcut = await page.evaluate(async () => {
    const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
    return isApplePlatform() ? "Meta+k" : "Control+k";
  });
  await page.keyboard.press(shortcut);
}

test("Golden Chad (once unlocked), Safari, and Office Mari are selectable", async ({ page }, testInfo) => {
  // The mobile projects share a server; clear its prior settings before this browser seeds an unlocked pack.
  expect((await page.request.put("/api/app-settings/ui", { data: { value: "" } })).ok()).toBeTruthy();
  await syncUISettingsWithServer(page);
  const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, version);
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      rightPanelOpen: false,
      sidebarOpen: false,
      // Golden needs 100 h of play time; this test is about selection, so it starts unlocked.
      mariUnlockedPackIds: ["golden"],
    },
    "if-missing",
  );
  // Both debuts have passed. All eight presets remain available outside the holiday windows.
  await page.clock.install({ time: new Date("2027-06-15T12:00:00") });
  // The open omnibar polls her workspace status; WebKit reports a poll a reload cuts off as a page error (#6677).
  await trackPageFetches(page);
  const reload = async () => {
    await waitForPageFetchesToSettle(page);
    await page.reload();
  };
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (/\/sprites\/mari\/(golden|safari|office)\//.test(response.url()) && response.status() >= 400) {
      errors.push(`${response.status()} ${response.url()}`);
    }
  });
  await page.goto("/");
  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await openOmnibar(page);
  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  const packs = omnibar.getByRole("radiogroup", { name: "Professor Mari presets" });
  await expect(packs.getByRole("radio")).toHaveCount(8);
  for (const name of ["Party Mari", "After-Party Mari"]) {
    await expect(packs.getByRole("radio", { name, exact: true })).toBeEnabled();
  }
  const golden = packs.getByRole("radio", { name: /^Golden Chad Mari/ });
  await expect(golden).toBeEnabled();
  await packs.locator('label[data-pack="golden"]').click();
  await expect(golden).toBeChecked();
  const safari = packs.getByRole("radio", { name: /^Safari Mari/ });
  await expect(safari).toBeEnabled();
  await packs.locator('label[data-pack="safari"]').click();
  await expect(safari).toBeChecked();
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await safari.scrollIntoViewIfNeeded();
    await expect(safari).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`mari-packs-${width}.png`) });
  }
  await page.clock.fastForward(1_500);
  await expect.poll(async () => (await storedUI(page)).mariAppearancePackId).toBe("safari");
  await reload();
  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await openOmnibar(page);
  await expect(omnibar.locator('img[src^="/sprites/mari/safari/portrait-idle.webp?v="]').first()).toBeVisible();
  await expect(omnibar.locator('img[src^="/sprites/mari/safari/portrait-idle.webp?v="]').first()).toHaveJSProperty(
    "naturalWidth",
    128,
  );
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  await expect(safari).toBeChecked();
  await packs.locator('label[data-pack="golden"]').click();
  // Advance past the debounced browser and server saves before reloading.
  await page.clock.fastForward(1_500);
  await expect
    .poll(async () => {
      const { value } = await (await page.request.get("/api/app-settings/ui")).json();
      return JSON.parse(value || "{}").mariAppearancePackId;
    })
    .toBe("golden");
  await reload();
  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await openOmnibar(page);
  await expect(omnibar.locator('img[src^="/sprites/mari/golden/portrait-idle.webp?v="]').first()).toBeVisible();
  await expect(omnibar.locator('img[src^="/sprites/mari/golden/portrait-idle.webp?v="]').first()).toHaveJSProperty(
    "naturalWidth",
    128,
  );
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  await expect(golden).toBeChecked();
  await packs.locator('label[data-pack="basic"]').click();
  await expect(packs.getByRole("radio", { name: /^Classic Mari/ })).toBeChecked();
  const office = packs.getByRole("radio", { name: "Office Mari", exact: true });
  await packs.locator('label[data-pack="office"]').click();
  await expect(office).toBeChecked();
  await expect(packs.locator('label[data-pack="office"] img')).toHaveJSProperty("naturalWidth", 128);
  expect(errors).toEqual([]);
});

/** Home with seasonal looks on unless `state` says otherwise; returns Home's portrait of one pack. */
async function openSeasonalHome(page: Page, state: Parameters<typeof seedUIState>[1], url = "/") {
  const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, version);
  // Settings synced by earlier tests would override the seeded ones.
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  // The fixture turns seasonal looks off; these tests are about them, so they turn them back on. Seeded once, so a
  // reload keeps what the test did.
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      rightPanelOpen: false,
      sidebarOpen: false,
      seasonalThemesDisabled: false,
      ...state,
    },
    "if-missing",
  );
  await page.goto(url);
  return (pack: string) =>
    page
      .locator('[data-component="HomeBrowserHub.ProfessorWidget"]')
      .locator(`img[src^="/sprites/mari/${pack}/portrait-idle.webp?v="]`);
}

const storedUI = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("marinara-engine-ui")!).state as Record<string, unknown>);

// A local day can run 25 hours when daylight saving time ends during Halloween.
async function advanceToLocalTime(page: Page, time: string) {
  const remaining = await page.evaluate((target) => new Date(target).getTime() - Date.now(), time);
  await page.clock.fastForward(remaining);
}

// Noon keeps the browser on October 31, inside Halloween, in any CI time zone up to ±11 hours.
const HALLOWEEN_NOON = new Date(2026, 9, 31, 12, 0);

/** Opens Settings → Appearance → App Style and returns its "Seasonal themes" switch. */
async function openSeasonalSwitch(page: Page) {
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setSettingsTab("appearance");
    useUIStore.getState().openRightPanel("settings");
  });
  await waitForSidebar(page);
  await page.locator("#settings-topic-app-style").click();
  // The topic scrolls to its section two animation frames later, later still on WebKit. A click before then lands
  // where the switch was before that scroll (run 49740429114).
  await expect(page.locator("#settings-section-app-style")).toBeFocused();
  return page
    .locator("#settings-control-disable-seasonal-themes")
    .getByRole("switch", { name: "Seasonal themes", exact: true });
}

test("Halloween picks Raccoon temporarily and remembers a manual switch for the event", async ({ page }) => {
  await page.clock.install({ time: HALLOWEEN_NOON });
  const homePortrait = await openSeasonalHome(page, {
    seasonalGreetingYears: { halloween: 2026 },
    mariAppearancePackId: "office",
  });
  const root = page.locator("html");
  const trim = page.locator('[data-guide-holiday="halloween"] .mari-home-professor-greeting');
  await expect(trim).toBeVisible();
  await expect(root).toHaveAttribute("data-seasonal-theme", "halloween");
  await expect(homePortrait("raccoon")).toHaveJSProperty("naturalWidth", 128);

  const seasonalToggle = await openSeasonalSwitch(page);
  await expect(seasonalToggle).toBeChecked();
  await seasonalToggle.click();
  await expect(seasonalToggle).not.toBeChecked();
  await expect(root).not.toHaveAttribute("data-seasonal-theme");
  await expect(trim).toHaveCount(0);
  await expect(homePortrait("office")).toHaveCount(1);
  await seasonalToggle.click();
  await expect(root).toHaveAttribute("data-seasonal-theme", "halloween");
  await expect(homePortrait("raccoon")).toHaveCount(1);
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().closeRightPanel();
  });

  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await openOmnibar(page);
  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  const packs = omnibar.getByRole("radiogroup", { name: "Professor Mari presets" });
  await expect(packs.getByRole("radio", { name: "Feral Raccoon Mari" })).toBeChecked();
  await packs.locator('label[data-pack="safari"]').click();
  await expect(packs.getByRole("radio", { name: "Safari Mari" })).toBeChecked();
  await expect(root).toHaveAttribute("data-seasonal-theme", "halloween");
  await expect(trim).toHaveCount(0);
  await page.clock.fastForward(1_500);
  await expect
    .poll(async () => (await storedUI(page)).mariSeasonChoices)
    .toEqual({
      halloween: { year: 2026, packId: "safari" },
    });
  expect((await storedUI(page)).mariAppearancePackId).toBe("office");
  await page.reload();
  await expect(homePortrait("safari")).toHaveCount(1);
  await advanceToLocalTime(page, "2026-11-01T12:00:00");
  await expect(homePortrait("office")).toHaveCount(1);
});

for (const usual of ["raccoon", "safari"] as const) {
  test(`turning off Halloween in the greeting keeps the saved ${usual} preset after reload`, async ({ page }) => {
    await page.clock.install({ time: HALLOWEEN_NOON });
    const homePortrait = await openSeasonalHome(page, { mariAppearancePackId: usual });
    const greeting = page.getByRole("dialog", { name: "Happy Halloween!" });
    await expect(greeting).toBeVisible();
    await expect(homePortrait("raccoon")).toHaveJSProperty("naturalWidth", 128);
    await greeting.getByRole("button", { name: "Turn off seasonal themes" }).click();
    await expect(page.locator("html")).not.toHaveAttribute("data-seasonal-theme");
    await expect(homePortrait(usual)).toHaveCount(1);
    await page.clock.fastForward(1_500);
    await expect.poll(async () => (await storedUI(page)).seasonalThemeOffYears).toEqual({ halloween: 2026 });
    await page.reload();
    await expect(homePortrait(usual)).toHaveCount(1);
    await expect(greeting).toHaveCount(0);

    // The switch reads off for this year's Halloween (#11998), and turning it on brings the theme back.
    const seasonalToggle = await openSeasonalSwitch(page);
    await expect(seasonalToggle).not.toBeChecked();
    await seasonalToggle.click();
    await expect(seasonalToggle).toBeChecked();
    await expect(page.locator("html")).toHaveAttribute("data-seasonal-theme", "halloween");
  });
}

test("a Halloween pick survives stale and older browsers saving unrelated UI settings", async ({ page }) => {
  const path = "/api/app-settings/mari-season-halloween";
  const readChoice = async () => {
    const response = await page.request.get(path);
    expect(response.ok()).toBeTruthy();
    return JSON.parse((await response.json()).value || "null");
  };
  const put = async (key: string, value: string) => {
    const response = await page.request.put(key, { data: { value } });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  // Use the real settings endpoint. Keep the rest of Home isolated from other tests' UI snapshots.
  await syncUISettingsWithServer(page);
  await put(path, "");
  await page.clock.install({ time: HALLOWEEN_NOON });
  const portrait = await openSeasonalHome(page, {
    mariAppearancePackId: "office",
    seasonalGreetingYears: { halloween: 2026 },
  });
  await expect(portrait("raccoon")).toHaveCount(1);
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setMariAppearancePack("safari");
  });
  const choice = { year: 2026, packId: "safari" };
  await expect.poll(readChoice).toEqual(choice);
  await page.unroute("**/api/app-settings/ui");
  for (const stale of [{ mariSeasonChoices: { halloween: { year: 2026, packId: "office" } } }, {}]) {
    await put("/api/app-settings/ui", JSON.stringify({ notificationsWhenFocused: true, ...stale }));
    expect(await readChoice()).toEqual(choice);
    // The new browser must recover Safari from the server even without a local copy.
    await page.evaluate(() => {
      localStorage.removeItem("marinara-engine-ui");
      localStorage.removeItem("marinara-engine-ui:host");
      localStorage.removeItem("marinara-engine-ui-updated-at");
    });
    await page.reload();
    await expect(portrait("safari")).toHaveCount(1);
    await expect.poll(async () => (await storedUI(page)).notificationsWhenFocused).toBe(true);
    await expect(portrait("safari")).toHaveCount(1);
  }
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().resetAppearanceSettings();
  });
  await expect.poll(readChoice).toBeNull();
  await expect(portrait("raccoon")).toHaveCount(1);
});

for (const pending of [
  { year: 2025, packId: "office" },
  { year: 2026, packId: "unknown-pack" },
]) {
  test(`a pending ${pending.year} ${pending.packId} pick cannot replace this Halloween's server choice`, async ({
    page,
  }) => {
    await page.clock.install({ time: HALLOWEEN_NOON });
    await page.addInitScript((pick) => {
      localStorage.setItem("marinara:pending-mari-season-halloween", JSON.stringify(pick));
      localStorage.setItem("marinara:pending-mari-season-newyearseve", JSON.stringify({ year: 2025, packId: null }));
    }, pending);
    const writes: string[] = [];
    let reads = 0;
    await page.route("**/api/app-settings/mari-season-*", (route) => {
      const request = route.request();
      if (request.method() === "PUT") writes.push(request.postDataJSON().value);
      else if (request.url().endsWith("mari-season-halloween")) reads++;
      return route.fulfill({ json: { value: JSON.stringify({ year: 2026, packId: "safari" }) } });
    });
    const portrait = await openSeasonalHome(page, { seasonalGreetingYears: { halloween: 2026 } });
    await expect(portrait("safari")).toHaveCount(1);
    expect(reads).toBeGreaterThan(0);
    const remaining = await page.evaluate(() => {
      window.dispatchEvent(new Event("online"));
      return Object.keys(localStorage).filter((key) => key.startsWith("marinara:pending-mari-season-"));
    });
    expect(remaining).toEqual([]);
    expect(writes).toEqual([]);
  });
}

test("a pick at 4 AM goes straight to After-Party and a failed save survives reload", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-01T03:58:00") });
  const saves: string[] = [];
  let fail = true;
  await page.route("**/api/app-settings/mari-season-*", async (route) => {
    const request = route.request();
    const event = request.url().split("mari-season-")[1];
    if (request.method() === "PUT") {
      saves.push(`${event}:${JSON.parse(request.postDataJSON().value)?.packId ?? "reset"}`);
      if (fail) return route.fulfill({ status: 503, json: { error: "Offline" } });
      return route.fulfill({ json: request.postDataJSON() });
    }
    return route.fulfill({
      json: { value: event === "newyearsday" ? JSON.stringify({ year: 2027, packId: "office" }) : null },
    });
  });
  const portrait = await openSeasonalHome(page, { seasonalGreetingYears: { newyearseve: 2026, newyearsday: 2027 } });
  await expect(portrait("party")).toHaveCount(1);
  // Change the wall clock without triggering the next minute callback.
  await page.clock.setSystemTime(new Date("2027-01-01T04:00:00"));
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setMariAppearancePack("safari");
  });
  await expect.poll(() => saves).toEqual(["newyearsday:safari"]);
  fail = false;
  await page.reload();
  await expect(portrait("safari")).toHaveCount(1);
  await expect.poll(() => saves).toEqual(["newyearsday:safari", "newyearsday:safari"]);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("marinara:pending-mari-season-newyearsday")))
    .toBeNull();
});

test("a reconnect during a holiday save retries the failed write and leaves the successful one alone", async ({
  page,
}) => {
  await page.clock.install({ time: HALLOWEEN_NOON });
  const saves: string[] = [];
  await page.route("**/api/app-settings/mari-season-halloween", async (route) => {
    const request = route.request();
    if (request.method() !== "PUT") return route.fulfill({ json: { value: null } });
    saves.push(JSON.parse(request.postDataJSON().value).packId);
    if (saves.length <= 2) await page.evaluate(() => window.dispatchEvent(new Event("online")));
    if (saves.length === 1) return route.fulfill({ status: 503, json: { error: "Offline" } });
    return route.fulfill({ json: request.postDataJSON() });
  });
  const portrait = await openSeasonalHome(page, { seasonalGreetingYears: { halloween: 2026 } });
  await expect(portrait("raccoon")).toHaveCount(1);
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setMariAppearancePack("safari");
  });
  await expect.poll(() => saves.length).toBeGreaterThanOrEqual(2);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("marinara:pending-mari-season-halloween")))
    .toBeNull();
  expect(saves).toEqual(["safari", "safari"]);
});

test("a stalled holiday save cannot block the next manual pick", async ({ page }) => {
  await page.clock.install({ time: HALLOWEEN_NOON });
  const saves: string[] = [];
  await page.route("**/api/app-settings/mari-season-halloween", async (route) => {
    const request = route.request();
    if (request.method() !== "PUT") return route.fulfill({ json: { value: null } });
    saves.push(JSON.parse(request.postDataJSON().value).packId);
    if (saves.length === 1) return; // Leave this request unanswered until the client aborts it.
    return route.fulfill({ json: request.postDataJSON() });
  });
  const portrait = await openSeasonalHome(page, { seasonalGreetingYears: { halloween: 2026 } });
  await expect(portrait("raccoon")).toHaveCount(1);
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setMariAppearancePack("office");
    useUIStore.getState().setMariAppearancePack("safari");
  });
  await expect.poll(() => saves).toEqual(["office"]);
  await page.clock.fastForward(10_100);
  await expect.poll(() => saves).toEqual(["office", "safari"]);
  await expect(portrait("safari")).toHaveCount(1);
});

test("an appearance reset from a June preview clears all holiday picks and retries a failed clear", async ({
  page,
}) => {
  await page.clock.install({ time: new Date(2026, 5, 15, 12) });
  const cleared: string[] = [];
  await page.route("**/api/app-settings/mari-season-*", async (route) => {
    const request = route.request();
    if (request.method() !== "PUT") return route.fulfill({ json: { value: null } });
    expect(request.postDataJSON().value).toBe("null");
    const event = request.url().split("mari-season-").at(-1)!;
    cleared.push(event);
    if (event === "halloween" && cleared.filter((id) => id === event).length === 1) {
      return route.fulfill({ status: 503, json: { error: "Offline" } });
    }
    return route.fulfill({ json: request.postDataJSON() });
  });
  const portrait = await openSeasonalHome(page, { mariAppearancePackId: "office" }, "/?seasonalPreview=halloween");
  await expect(portrait("office")).toHaveCount(1);
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().resetAppearanceSettings();
  });
  await expect.poll(() => [...cleared].sort()).toEqual(["halloween", "newyearsday", "newyearseve"]);
  await expect(portrait("basic")).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("marinara:pending-mari-season-newyearseve")))
    .toBeNull();
  await page.reload();
  await expect.poll(() => [...cleared].sort()).toEqual(["halloween", "halloween", "newyearsday", "newyearseve"]);
});

test("a seasonal preview saves the chosen Mari but leaves the greeting unsaved", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 15, 12) });
  const homePortrait = await openSeasonalHome(page, {}, "/?seasonalPreview=halloween");
  const greeting = page.getByRole("dialog", { name: "Happy Halloween!" });
  await waitForPickerWindow(greeting);
  await greeting.getByRole("button", { name: "Keep it" }).click();
  await expect(greeting).toBeHidden();
  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await openOmnibar(page);
  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  await omnibar.locator('label[data-pack="safari"]').click();
  await expect(omnibar.getByRole("radio", { name: /^Safari Mari/ })).toBeChecked();
  await page.clock.fastForward(1_500);
  await expect.poll(async () => (await storedUI(page)).mariAppearancePackId).toBe("safari");
  await page.reload();
  await expect(greeting).toBeVisible();
  await expect(homePortrait("safari")).toHaveJSProperty("naturalWidth", 128);
});

test("Raccoon Mari is selectable in June when seasonal Engine themes are off", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 5, 15, 12, 0) });
  const homePortrait = await openSeasonalHome(page, { seasonalThemesDisabled: true });
  await expect(homePortrait("basic")).toHaveCount(1);
  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await openOmnibar(page);
  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  const packs = omnibar.getByRole("radiogroup", { name: "Professor Mari presets" });
  await expect(packs.getByRole("radio")).toHaveCount(6);
  await packs.locator('label[data-pack="raccoon"]').click();
  await expect(packs.getByRole("radio", { name: "Feral Raccoon Mari" })).toBeChecked();
  await page.clock.fastForward(1_500);
  await expect.poll(async () => (await storedUI(page)).mariAppearancePackId).toBe("raccoon");
  await page.reload();
  await expect(homePortrait("raccoon")).toHaveJSProperty("naturalWidth", 128);
  await expect(page.locator("html")).not.toHaveAttribute("data-seasonal-theme");
});

test("a Party switch survives midnight and reload, then After-Party takes over at 4 AM", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-31T23:55:00") });
  const portrait = await openSeasonalHome(page, {
    mariAppearancePackId: "office",
    seasonalGreetingYears: { newyearseve: 2026, newyearsday: 2027 },
  });
  await expect(portrait("party")).toHaveJSProperty("naturalWidth", 128);
  await expect(page.locator('[data-guide-holiday="newyearseve"]')).toBeVisible();
  await openOmnibar(page);
  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  const packs = omnibar.getByRole("radiogroup", { name: "Professor Mari presets" });
  await expect(packs.getByRole("radio", { name: "Party Mari", exact: true })).toBeChecked();
  await packs.locator('label[data-pack="safari"]').click();
  await expect(packs.getByRole("radio", { name: "Safari Mari" })).toBeChecked();
  await advanceToLocalTime(page, "2027-01-01T00:00:00");
  await expect(portrait("safari")).toHaveCount(1);
  await page.reload();
  await expect(portrait("safari")).toHaveCount(1);
  await advanceToLocalTime(page, "2027-01-01T03:59:00");
  await expect(portrait("safari")).toHaveCount(1);
  await expect(page.locator("html")).toHaveAttribute("data-seasonal-theme", "newyearseve");
  await advanceToLocalTime(page, "2027-01-01T04:00:00");
  await expect(portrait("hungover")).toHaveJSProperty("naturalWidth", 128);
  await expect(page.locator('[data-guide-holiday="newyearsday"]')).toBeVisible();
  await advanceToLocalTime(page, "2027-01-04T00:00:00");
  await expect(portrait("office")).toHaveCount(1);
  await expect(page.locator("[data-guide-holiday]")).toHaveCount(0);
});

test("the Party presets appear at their local debuts even with themes off and old unlocks", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-28T23:59:30") });
  const portrait = await openSeasonalHome(page, {
    seasonalThemesDisabled: true,
    mariAppearancePackId: "hungover",
    mariUnlockedPackIds: ["party", "hungover"],
  });
  await expect(portrait("basic")).toHaveCount(1);
  await openOmnibar(page);
  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  const cards = omnibar.getByRole("radiogroup", { name: "Professor Mari presets" });
  const party = cards.getByRole("radio", { name: "Party Mari", exact: true });
  const after = cards.getByRole("radio", { name: "After-Party Mari", exact: true });
  await expect(party).toHaveCount(0);
  await expect(after).toHaveCount(0);
  await page.clock.fastForward(30_000);
  await expect(party).toBeEnabled();
  await expect(after).toHaveCount(0);
  await page.clock.fastForward((3 * 24 + 4) * 60 * 60_000);
  await expect(after).toBeChecked();
  await expect(portrait("hungover")).toHaveCount(1);
  await page.clock.fastForward(1_500);
  // Travelling west or correcting an early clock cannot put a released preset back in hiding.
  await expect
    .poll(async () => (await storedUI(page)).mariUnlockedPackIds)
    .toEqual(expect.arrayContaining(["debut:party", "debut:hungover"]));
  await page.clock.setSystemTime(new Date("2026-12-28T12:00:00"));
  await page.reload();
  await expect(portrait("hungover")).toHaveCount(1);
  await openOmnibar(page);
  await omnibar.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  await expect(after).toBeChecked();
  await expect(party).toBeEnabled();
  await expect(page.locator("html")).not.toHaveAttribute("data-seasonal-theme");
});
