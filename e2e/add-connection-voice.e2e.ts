import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { openJobSettings, openJobsPage } from "./connections-panel.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

test("Add models for an old ElevenLabs row opens the Voice job picker instead of a blank modal", async ({
  page,
  request,
}, info) => {
  const response = await request.post("/api/connections", {
    data: {
      name: "ElevenLabs voice regression",
      provider: "audio",
      audioSource: "elevenlabs",
      baseUrl: "https://api.elevenlabs.io",
      apiKey: "",
      model: "eleven_multilingual_v2",
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const row = (await response.json()) as { id: string; accountId: string };
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
    await page.route("**/api/connections/*/models*", (route) =>
      route.fulfill({
        json: {
          models: [
            { id: "eleven_multilingual_v2", name: "Eleven Multilingual v2" },
            { id: "eleven_v3", name: "Eleven v3" },
          ],
        },
      }),
    );
    await page.goto("/");
    await page.evaluate(async (accountId) => {
      const { openAddModels } = await import("/src/lib/add-connection.ts" as string);
      openAddModels({ accountId });
    }, row.accountId);
    // #16: an old Voice row has no models to add; the Voice job's picker opens, not the Model window.
    const picker = page.getByRole("dialog", { name: "Model for Voice" });
    await expect(picker).toBeVisible();
    // The picker browses the account's TTS catalog (ids like eleven_v3), not only its saved row.
    await expect(picker.locator('[data-switcher-entry="eleven_v3"]').filter({ visible: true })).toBeVisible();
    await expect(page.locator("[data-add-connection-step]")).toHaveCount(0);
    expect(
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        return useUIStore.getState().connectionDetailId;
      }),
    ).toBeNull();
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.screenshot({ path: info.outputPath(`elevenlabs-voice-picker-${width}.png`) });
    }
    expect(errors).toEqual([]);
  } finally {
    await request.delete(`/api/connections/${row.id}`);
    await request.delete(`/api/connection-accounts/${row.accountId}`);
  }
});

test("The Voice job turns Text to Speech on with a built-in source", async ({ page, request }, testInfo) => {
  const response = await request.post("/api/connections", {
    data: {
      name: "ElevenLabs off regression",
      provider: "audio",
      audioSource: "elevenlabs",
      baseUrl: "https://api.elevenlabs.io",
      apiKey: "",
      model: "eleven_multilingual_v2",
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const row = (await response.json()) as { id: string; accountId: string };
  const original = await (await request.get("/api/tts/config")).json();
  try {
    const off = await request.put("/api/tts/config", { data: { ...original, enabled: false, connectionId: row.id } });
    expect(off.ok(), await off.text()).toBeTruthy();
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "connections",
      connectionsCollapsed: [],
    });
    await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
    await page.goto("/");
    const jobs = await openJobsPage(page);
    const voice = jobs.locator('[data-defaults-role="voice"]');
    // The Voice job is the switch: off, it is a chip in the Jobs page's Off row, and a built-in choice On this
    // device turns text to speech on.
    await expect(voice.getByRole("button", { name: "Turn on", exact: true })).toHaveCount(0);
    await expect(jobs.locator('[data-jobs-section="off"] [data-defaults-role="voice"]')).toBeVisible();
    await expect(voice.locator("[data-defaults-tile]")).toHaveAccessibleName(/^Voice: Off\b/u);
    await voice.locator("[data-defaults-tile]").click();
    const picker = page.getByRole("dialog", { name: "Model for Voice", exact: true });
    // A phone shows the picker one view at a time and opens straight into a list of models; the built-in choices
    // are on the account list, one step up.
    if (testInfo.project.name.includes("mobile"))
      await picker.getByRole("button", { name: "All connections", exact: true }).click();
    await picker
      .getByRole("button", { name: /This device/ })
      .first()
      .click();
    await expect
      .poll(async () => {
        const config = await (await request.get("/api/tts/config")).json();
        return [config.enabled, config.source, config.connectionId];
      })
      .toEqual([true, "pockettts", ""]);
    // The toast names the choice as the picker does, not its internal id (#10474).
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: /Voice now uses/ })).toContainText(
      "This device",
    );
  } finally {
    await request.put("/api/tts/config", { data: original });
    await request.delete(`/api/connections/${row.id}`);
    await request.delete(`/api/connection-accounts/${row.accountId}`);
  }
});

test("a Voice pick whose save fails says so, not that Voice now uses it (#10474)", async ({
  page,
  request,
}, testInfo) => {
  // A Voice account makes the Voice tile open its picker; without one it opens Add account.
  const response = await request.post("/api/connections", {
    data: {
      name: "ElevenLabs save-fail regression",
      provider: "audio",
      audioSource: "elevenlabs",
      baseUrl: "https://api.elevenlabs.io",
      apiKey: "",
      model: "eleven_multilingual_v2",
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const row = (await response.json()) as { id: string; accountId: string };
  const original = await (await request.get("/api/tts/config")).json();
  const disabled = { ...original, enabled: false, connectionId: row.id, speed: 1 };
  let releaseRefresh = () => {};
  const refresh = new Promise<void>((resolve) => {
    releaseRefresh = resolve;
  });
  let saveFailed = false;
  try {
    const off = await request.put("/api/tts/config", { data: disabled });
    expect(off.ok(), await off.text()).toBeTruthy();
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "connections",
      connectionsCollapsed: [],
    });
    await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
    // Hold the read that restores the saved choice until we've seen the write error.
    await page.route("**/api/tts/config", async (route) => {
      if (route.request().method() !== "GET") {
        saveFailed = true;
        return route.fulfill({ status: 500, json: { error: "boom" } });
      }
      if (!saveFailed) return route.continue();
      await refresh;
      return route.fulfill({ json: disabled });
    });
    await page.goto("/");
    const jobs = await openJobsPage(page);
    await jobs.locator('[data-defaults-role="voice"] [data-defaults-tile]').click();
    const picker = page.getByRole("dialog", { name: "Model for Voice", exact: true });
    if (testInfo.project.name.includes("mobile"))
      await picker.getByRole("button", { name: "All connections", exact: true }).click();
    await picker
      .getByRole("button", { name: /This device/ })
      .first()
      .click();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Could not save." })).toBeVisible();
    if (await picker.isVisible()) await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    await openJobSettings(page, "voice");
    const voice = page.getByRole("dialog", { name: "Voice settings", exact: true });
    const speed = voice.locator('[data-component="TTSConfigCard"] input[type="range"]').first();
    await speed.press("End");
    releaseRefresh();
    await expect(page.getByText("Voice changed before your edits could save.", { exact: true })).toBeVisible();
    await voice.getByRole("button", { name: "Close Voice settings", exact: true }).click();
    // Counted once: an absence check that retries would only wait for an 8-second toast to expire.
    expect(
      await page
        .locator("[data-sonner-toast]")
        .filter({ hasText: /Voice now uses/ })
        .count(),
    ).toBe(0);
    await expect(jobs.locator('[data-defaults-role="voice"] [data-defaults-tile]')).toHaveAccessibleName(
      /^Voice: Off\b/u,
    );
    expect((await (await request.get("/api/tts/config")).json()).enabled).toBe(false);
  } finally {
    releaseRefresh();
    await request.put("/api/tts/config", { data: original });
    await request.delete(`/api/connections/${row.id}`);
    await request.delete(`/api/connection-accounts/${row.accountId}`);
  }
});

test("Retrying a Voice selection cancels the older failed save refresh", async ({ page, request }) => {
  const original = await (await request.get("/api/tts/config")).json();
  const disabled = { ...original, enabled: false, source: "openai", connectionId: "", speed: 1 };
  let saved = disabled;
  let attempts = 0;
  let reapplied = false;
  let staleReadStarted = false;
  let releaseRead = () => {};
  let releaseSave = () => {};
  const staleRead = new Promise<void>((resolve) => {
    releaseRead = resolve;
  });
  const nextSave = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  await page.route("**/api/tts/config", async (route) => {
    if (route.request().method() === "GET") {
      if (attempts === 1 && !staleReadStarted) {
        staleReadStarted = true;
        await staleRead;
        // The retry cancels this request before the old result leaves the fixture.
        return route.fulfill({ json: disabled }).catch(() => {});
      }
      return route.fulfill({ json: saved });
    }
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 500, json: { error: "first save failed" } });
    await nextSave;
    saved = route.request().postDataJSON();
    reapplied = true;
    return route.fulfill({ json: {} });
  });
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "connections",
  });
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
  await page.goto("/");
  const jobs = await openJobsPage(page);
  const picker = page.getByRole("dialog", { name: "Model for Voice", exact: true });
  const chooseBuiltIn = async () => {
    await openJobSettings(page, "voice");
    await page.getByRole("button", { name: "Choose a model", exact: true }).click();
    const all = picker.getByRole("button", { name: "All connections", exact: true });
    if (await all.isVisible()) await all.click();
    await picker
      .getByRole("button", { name: /This device/ })
      .first()
      .click();
  };
  try {
    await chooseBuiltIn();
    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Could not save." })).toBeVisible();
    await expect.poll(() => staleReadStarted).toBe(true);
    if (await picker.isVisible()) await page.keyboard.press("Escape");
    await expect(picker).toBeHidden();
    const canceled = page.waitForEvent("requestfailed", {
      predicate: (incoming) => incoming.method() === "GET" && new URL(incoming.url()).pathname === "/api/tts/config",
    });
    // The Jobs tile remains actionable while the failed save refresh is outstanding.
    await jobs.locator('[data-defaults-role="voice"] [data-defaults-tile]').click();
    const all = picker.getByRole("button", { name: "All connections", exact: true });
    if (await all.isVisible()) await all.click();
    await picker.getByRole("button", { name: /^Turn voice off/u }).click();
    await canceled;
    await expect.poll(() => attempts).toBe(2);
    releaseRead();
    releaseSave();
    await expect.poll(() => reapplied).toBe(true);
    expect(saved.enabled).toBe(false);
  } finally {
    releaseRead();
    releaseSave();
  }
});
