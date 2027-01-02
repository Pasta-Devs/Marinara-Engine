import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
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

test("The Voice job turns Text to speech on with a built-in source", async ({ page, request }, testInfo) => {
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
    await waitForPickerWindow(picker);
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
    await waitForPickerWindow(picker);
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
    await waitForPickerWindow(picker);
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
    await waitForPickerWindow(picker);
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

// #11356: NanoGPT's voices belong to one model, so the test, the model and its voice have to stay together.
test("The Voice step keeps the NanoGPT model that passed its test, with its own voice", async ({ page, request }) => {
  type VoiceRow = { id: string; provider: string; model: string; audioVoice: string | null; accountId: string };
  const listRows = async () => (await (await request.get("/api/connections")).json()) as VoiceRow[];
  const before = new Set((await listRows()).map((row) => row.id));
  const accountsBefore = new Set(
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map((item) => item.id),
  );
  const added = async () => (await listRows()).filter((row) => !before.has(row.id));
  const voiceRow = async () => {
    const row = (await added()).find((candidate) => candidate.provider === "audio");
    return row && [row.model, row.audioVoice];
  };
  let finishSpeech = () => {};
  let speech = Promise.resolve();
  // One silent 8 kHz sample: a playable WAV file.
  const wav = Buffer.concat([
    Buffer.from("RIFF"),
    Buffer.from([38, 0, 0, 0]),
    Buffer.from("WAVEfmt "),
    Buffer.from([16, 0, 0, 0, 1, 0, 1, 0, 0x40, 0x1f, 0, 0, 0x80, 0x3e, 0, 0, 2, 0, 16, 0]),
    Buffer.from("data"),
    Buffer.from([2, 0, 0, 0, 0, 0]),
  ]);
  try {
    await page.route("**/api/connections/check", () => new Promise(() => {}));
    // The Voice step reads the new account from the list, which a real connection test outlasts.
    const accountListed = page.waitForResponse(
      async (response) =>
        response.request().method() === "GET" &&
        new URL(response.url()).pathname === "/api/connection-accounts" &&
        ((await response.json()) as Array<{ id: string }>).some((account) => !accountsBefore.has(account.id)),
    );
    await page.route("**/api/connections/*/test", async (route) => {
      await accountListed;
      await route.fulfill({ json: { success: true, message: "Connected", latencyMs: 1, modelName: null } });
    });
    await page.route("**/api/connections/*/models*", (route) =>
      route.fulfill({
        json: {
          models: [
            { id: "deepseek-chat", name: "DeepSeek Chat" },
            { id: "Elevenlabs-V3", name: "Elevenlabs V3", outputModalities: ["audio"] },
            { id: "Kokoro-82m", name: "Kokoro", outputModalities: ["audio"] },
          ],
        },
      }),
    );
    // As the server does: the first voice of the model the row holds now, and none for a model NanoGPT does not list.
    await page.route("**/api/tts/voices*", async (route) => {
      const model = (await voiceRow())?.[0];
      const listed = model !== "typed-voice";
      const voices = listed ? [`${model} voice`] : [];
      await route.fulfill({ json: { voices, voiceOptions: [], fromProvider: listed, source: "openai" } });
    });
    await page.route("**/api/tts/speak", async (route) => {
      await speech;
      await route.fulfill({ contentType: "audio/wav", body: wav });
    });
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
    await page.goto("/");
    await page.evaluate(async () => {
      const { openAddConnection } = await import("/src/lib/add-connection.ts" as string);
      openAddConnection({ job: "voice", assign: () => undefined });
    });
    const dialog = page.getByRole("dialog", { name: /^(Add account|Add models to )/ });
    await dialog.locator('[data-add-connection-service="nanogpt"]').click();
    await dialog.getByLabel("API key", { exact: true }).fill("sk-nano-e2e");
    await dialog.locator("[data-add-connection-connect]").click();
    const elevenLabs = dialog.locator('[data-model-id="Elevenlabs-V3"] [data-model-option]');
    const kokoro = dialog.locator('[data-model-id="Kokoro-82m"] [data-model-option]');
    await expect(kokoro).toBeVisible();
    await expect(dialog.locator('[data-model-id="deepseek-chat"]')).toHaveCount(0);

    // An ID typed by hand that NanoGPT does not list is tested and kept with a voice too.
    const runTest = dialog.locator("[data-add-connection-job-test-run]");
    await dialog.getByRole("searchbox").fill("typed-voice");
    await dialog.locator("[data-model-use-typed]").click();
    await runTest.click();
    await expect(dialog.locator('[data-add-connection-job-test="ok"]')).toBeVisible();
    expect(await voiceRow()).toEqual(["typed-voice", "alloy"]);

    // While the test sentence is on its way, no other model can take the row from it.
    speech = new Promise<void>((resolve) => {
      finishSpeech = resolve;
    });
    await elevenLabs.click();
    await runTest.click();
    await expect(kokoro).toBeDisabled();
    finishSpeech();
    await expect(dialog.locator('[data-add-connection-job-test="ok"]')).toBeVisible();
    expect(await voiceRow()).toEqual(["Elevenlabs-V3", "Elevenlabs-V3 voice"]);

    // Another model tapped and not tested gives way to the one that passed, voice included.
    await kokoro.click();
    await expect.poll(voiceRow).toEqual(["Kokoro-82m", ""]);
    await expect(runTest).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect.poll(voiceRow).toEqual(["Elevenlabs-V3", "Elevenlabs-V3 voice"]);
  } finally {
    finishSpeech();
    const rows = await added();
    for (const row of rows) await request.delete(`/api/connections/${row.id}`);
    for (const id of new Set(rows.map((row) => row.accountId))) await request.delete(`/api/connection-accounts/${id}`);
  }
});

test("A saved NanoGPT voice Model moved to another speech model is saved with a voice that model has", async ({
  page,
  request,
}) => {
  const response = await request.post("/api/connections", {
    data: {
      name: "NanoGPT voice editor",
      provider: "audio",
      audioSource: "openai",
      baseUrl: "https://nano-gpt.com/api/v1",
      apiKey: "",
      model: "Elevenlabs-V3",
      audioVoice: "Rachel",
    },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  const row = (await response.json()) as { id: string; accountId: string };
  const saved = async () => {
    const { model, audioVoice } = await (await request.get(`/api/connections/${row.id}`)).json();
    return [model, audioVoice];
  };
  let listLoads = false;
  try {
    await page.route("**/api/connections/*/models*", (route) =>
      route.fulfill({
        json: {
          models: [
            { id: "Elevenlabs-V3", name: "Elevenlabs V3", outputModalities: ["audio"] },
            { id: "Kokoro-82m", name: "Kokoro", outputModalities: ["audio"] },
          ],
        },
      }),
    );
    await page.route("**/api/tts/voices*", (route) => {
      if (!listLoads) return route.fulfill({ status: 502, json: { error: "Could not load NanoGPT voices." } });
      const model = new URL(route.request().url()).searchParams.get("model");
      const voices = model === "Kokoro-82m" ? ["af_alloy", "af_bella"] : ["Rachel"];
      return route.fulfill({ json: { voices, voiceOptions: [], fromProvider: true, source: "openai" } });
    });
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
    await page.goto("/");
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openConnectionDetail(id);
    }, row.id);
    const editor = page.getByRole("dialog", { name: "NanoGPT voice editor" });
    await waitForPickerWindow(editor);
    await editor.locator('[data-model-id="Kokoro-82m"] [data-model-option]').click();
    const save = editor.getByRole("button", { name: "Save", exact: true });

    // A voice list that does not load leaves the saved Model as it was.
    await save.click();
    await expect(editor.getByText("Could not load NanoGPT voices.")).toBeVisible();
    expect(await saved()).toEqual(["Elevenlabs-V3", "Rachel"]);

    listLoads = true;
    await save.click();
    await expect.poll(saved).toEqual(["Kokoro-82m", "af_alloy"]);
    await expect(editor.getByLabel("Default voice")).toHaveValue("af_alloy");
  } finally {
    await request.delete(`/api/connections/${row.id}`);
    await request.delete(`/api/connection-accounts/${row.accountId}`);
  }
});
