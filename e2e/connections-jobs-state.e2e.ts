import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForSidebar } from "./topbar-navigation.js";
import { waitForPickerWindow } from "./character-picker.js";
import { openDefaultsTile, openJobSettings, openJobsPage } from "./connections-panel.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test("Jobs remain available without accounts and show inherited account warnings", async ({ page }, info) => {
  // Four account states, each opened on the Jobs page and captured at three widths.
  test.setTimeout(120_000);
  let state = "empty";
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/connections", (route) =>
    route.fulfill({
      json:
        state === "empty"
          ? []
          : [
              {
                id: "jobs-model",
                name: "Warning model",
                model: "gpt-5.5",
                provider: "openai",
                accountId: "jobs-account",
                isDefault: true,
                defaultForAgents: state === "agents",
              },
            ],
    }),
  );
  await page.route("**/api/connection-accounts", (route) =>
    route.fulfill({
      json:
        state === "empty"
          ? []
          : [
              {
                id: "jobs-account",
                name: "Warning account",
                provider: "openai",
                baseUrl: "https://example.invalid/v1",
                state: state === "key" ? "needs_key" : "off",
                enabled: false,
                modelCount: 1,
              },
            ],
    }),
  );
  await page.route("**/api/app-settings/feature-model-connections", (route) => route.fulfill({ json: {} }));
  await page.route("**/api/sidecar/status", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      json: { ...body, config: { ...body.config, useAsMainDefault: false, useAsAgentsDefault: false } },
    });
  });
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "connections",
    connectionsCollapsed: [],
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  const panel = page.locator("[data-connections-panel]").filter({ visible: true });
  // Every job is on the Jobs page; Main also shows on the panel's summary, so rows are read on the page.
  const jobsPage = page.locator("[data-connections-jobs-page]").filter({ visible: true });
  const row = (key: string) => jobsPage.locator(`[data-defaults-role="${key}"]`);
  for (const current of ["empty", "main", "agents", "key"]) {
    state = current;
    await page.goto("/");
    if (current === "empty") {
      await expect(panel.getByRole("button", { name: "Import a backup", exact: true })).toBeVisible();
      await expect(panel.locator('a[href="https://linkapi.ai/"]')).toHaveCount(0);
    }
    await openJobsPage(page);
    await expect(row("main")).toBeVisible();
    if (current !== "empty") {
      const followers = current === "agents" ? [] : ["agents", "impersonate"];
      for (const key of followers) {
        await expect(row(key)).toContainText("Warning model");
        // The warning is its own fix button, so the row has no separate "Off" chip.
        await expect(
          row(key).getByRole("button", { name: current === "key" ? "Add key" : "Turn on", exact: true }),
        ).toBeVisible();
      }
      if (current === "agents") {
        // The warning's fix and the settings gear sit side by side, never on top of each other.
        const fix = await row("agents").getByRole("button", { name: "Turn on", exact: true }).boundingBox();
        const gear = await row("agents")
          .getByRole("button", { name: /settings$/ })
          .boundingBox();
        expect(fix && gear && fix.x + fix.width <= gear.x).toBeTruthy();
      }
    }
    await expect(row("quick")).not.toContainText("Follows");
    await expect(row("mari")).toBeVisible();
    await expect(row("mari")).not.toContainText(/Follows|Warning model|agents default/i);
    if (current === "agents") {
      await row("mari").getByRole("button").first().click();
      const picker = page.locator(".connection-picker-dialog").filter({ visible: true });
      await expect(picker).toBeVisible();
      await expect(picker.locator("[data-switcher-default]")).toHaveCount(0);
      await expect(picker).not.toContainText(/If it fails|agents default/i);
      await page.keyboard.press("Escape");
      await expect(picker).toHaveCount(0);
    }
    if (info.project.name === "desktop-chromium") {
      for (const width of [390, 768, 1440]) {
        await page.setViewportSize({ width, height: 960 });
        await page.screenshot({ path: `.tmp/connections-jobs/${current}-${width}.png`, fullPage: true });
        expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
      }
    }
  }
  expect(errors).toEqual([]);
});

test("Jobs offer unstarred provider models below starred models", async ({ page }) => {
  // Three reloads and full-page screenshots take about 70 s on CI's Linux WebKit, where every click here waits
  // 2-5 s for the page to hold still; each step passes, only the default 60 s runs out.
  test.setTimeout(120_000);
  let picked = false;
  let assigned = "jobs-model";
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/connections", (route) =>
    route.fulfill({
      json: [
        {
          id: "jobs-model",
          accountId: "jobs-account",
          name: "Assigned unstarred model",
          model: "assigned-model",
          provider: "openai",
          isDefault: assigned === "jobs-model",
          enabled: true,
          pinnedModels: ["starred-model"],
        },
        ...(picked
          ? [
              {
                id: "jobs-picked",
                accountId: "jobs-account",
                provider: "openai",
                model: "unstarred-model",
                name: "Unstarred model",
                isDefault: assigned === "jobs-picked",
                pinnedModels: ["starred-model"],
              },
            ]
          : []),
      ],
    }),
  );
  await page.route("**/api/connection-accounts/jobs-account/for-model", (route) => {
    picked = true;
    return route.fulfill({ json: { connectionId: "jobs-picked" } });
  });
  await page.route("**/api/connections/jobs-picked", (route) => {
    assigned = "jobs-picked";
    return route.fulfill({ json: { id: assigned } });
  });
  await page.route("**/api/connection-accounts", (route) =>
    route.fulfill({
      json: [
        {
          id: "jobs-account",
          name: "Jobs provider",
          provider: "openai",
          state: "ok",
          enabled: true,
          baseUrl: "https://example.invalid/v1",
          modelCount: 2,
        },
      ],
    }),
  );
  await page.route("**/api/connections/*/models*", (route) =>
    route.fulfill({
      json: {
        models: [
          { id: "starred-model", name: "Starred model" },
          { id: "unstarred-model", name: "Unstarred model" },
          ...Array.from({ length: 100 }, (_, index) => ({ id: `zz-bulk/${index}`, name: `Bulk ${index}` })),
        ],
      },
    }),
  );
  await page.route("**/api/sidecar/status", async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    await route.fulfill({
      json: { ...body, config: { ...body.config, useAsMainDefault: false, useAsAgentsDefault: false } },
    });
  });
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "connections",
    // Main shows only on the Jobs tab (#10353); the seed opens it again after each reload.
    connectionsPanelTab: "jobs",
    connectionsCollapsed: [],
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  const mainJob = page.locator('[data-defaults-role="main"]').filter({ visible: true });
  await expect(mainJob).toContainText("Assigned unstarred model");
  await waitForSidebar(page);
  await mainJob.locator("button[aria-haspopup=dialog]").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator('[data-switcher-section="provider"] [aria-current="true"]')).toContainText(
    "Assigned unstarred model",
  );
  await expect(dialog.locator('[data-switcher-section="starred"]')).toContainText("Starred model");
  await expect(dialog.locator('[data-switcher-section="provider"]')).toContainText("Unstarred model");
  await expect(dialog.locator('[data-switcher-section="provider"]')).not.toContainText("Starred model");
  // Each reload happens with the picker open. The app keeps a history entry while a window is open or a panel floats,
  // and takes it back with history.back() once neither is (lib/back-navigation.ts): when the picker closes with the
  // panel docked, or at the next store change after a wider viewport docks it. A reload sent before that back()
  // lands is cancelled by it and never loads.
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 960 });
    await page.reload();
    await waitForSidebar(page);
    await mainJob.locator("button[aria-haspopup=dialog]").first().click();
    await waitForPickerWindow(dialog);
    await expect(dialog.locator('[data-switcher-section="provider"]')).toContainText("Unstarred model");
    await page.screenshot({
      path: `.tmp/connections-jobs/picker-${width}.png`,
      fullPage: true,
      animations: "disabled",
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    // Close is checked at every width, and the picker opens again before the next resize and reload, so no reload
    // follows a close.
    await dialog.getByRole("button", { name: /^Close Model for Main$/ }).click();
    await expect(dialog).not.toBeVisible();
    await mainJob.locator("button[aria-haspopup=dialog]").first().click();
    await waitForPickerWindow(dialog);
    await expect(dialog.locator('[data-switcher-section="provider"]')).toContainText("Unstarred model");
  }
  await dialog.locator('[data-switcher-section="provider"] button[data-switcher-model="unstarred-model"]').click();
  await expect(dialog).not.toBeVisible();
  await expect(mainJob).toContainText("Unstarred model");
  await mainJob.locator("button[aria-haspopup=dialog]").first().click();
  await expect(dialog.locator('[data-switcher-section="provider"] [aria-current="true"]')).toContainText(
    "Unstarred model",
  );
  const searchSelector = '[role="dialog"] input[type="text"], [role="dialog"] input[type="search"]';
  // Count only the sorts made while the search holds text: the overview sorts the catalog on every render, and the
  // reopened picker's catalog request can answer after this is installed and render the overview once more.
  await page.evaluate((searchSelector) => {
    const scope = window as typeof window & { jobsCatalogComparisons: number };
    scope.jobsCatalogComparisons = 0;
    const compare = String.prototype.localeCompare;
    String.prototype.localeCompare = function (
      other: string,
      locales?: Intl.LocalesArgument,
      options?: Intl.CollatorOptions,
    ) {
      if (
        document.querySelector<HTMLInputElement>(searchSelector)?.value &&
        String(this).startsWith("zz-bulk/") &&
        String(other).startsWith("zz-bulk/")
      ) {
        scope.jobsCatalogComparisons++;
      }
      return compare.call(this, other, locales, options);
    };
  }, searchSelector);
  const search = page.locator(searchSelector).first();
  await search.fill("no-match-qc");
  await expect(dialog.locator('[data-switcher-section="provider"]')).toHaveCount(0);
  await search.press("ArrowDown");
  await expect
    .poll(() =>
      page.evaluate(() => (window as typeof window & { jobsCatalogComparisons: number }).jobsCatalogComparisons),
    )
    .toBe(0);
});

test("Decisions keep an assigned unstarred model visible without a catalog entry @desktop-only", async ({ page }) => {
  let selected = "decision-row";
  let created = false;
  let tested = 0;
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/connections", (route) => {
    if (route.request().method() === "POST") {
      created = true;
      return route.fulfill({ json: { id: "decision-picked" } });
    }
    return route.fulfill({
      json: [
        {
          id: "chat-anchor",
          accountId: "decision-account",
          name: "Starred chat",
          model: "chat-model",
          provider: "openai",
          pinnedModels: [],
        },
        {
          id: "decision-row",
          accountId: "decision-account",
          name: "Assigned decision",
          model: "decision-model",
          provider: "decision",
          defaultForAgents: selected === "decision-row",
        },
        ...(created
          ? [
              {
                id: "decision-picked",
                accountId: "decision-account",
                name: "new-decision-model",
                model: "new-decision-model",
                provider: "decision",
                defaultForAgents: selected === "decision-picked",
              },
            ]
          : []),
      ],
    });
  });
  await page.route("**/api/connections/decision-picked/test", (route) => {
    tested++;
    return route.fulfill({ json: { success: true, logprobs: true } });
  });
  await page.route("**/api/decision/select", (route) => {
    selected = route.request().postDataJSON().id;
    return route.fulfill({ json: { selected } });
  });
  await page.route("**/api/connection-accounts", (route) =>
    route.fulfill({
      json: [{ id: "decision-account", name: "Decision provider", provider: "openai", state: "ok", enabled: true }],
    }),
  );
  await page.route("**/api/decision/options", (route) =>
    route.fulfill({
      json: {
        selected,
        options: [
          {
            id: "decision-row",
            label: "Assigned decision",
            group: "connection",
            slot: null,
            selected: selected === "decision-row",
            unavailable: null,
          },
          ...(created
            ? [
                {
                  id: "decision-picked",
                  label: "new-decision-model",
                  group: "connection",
                  slot: null,
                  selected: selected === "decision-picked",
                  unavailable: null,
                },
              ]
            : []),
        ],
      },
    }),
  );
  await page.route("**/api/connections/*/models*", (route) =>
    route.fulfill({
      json: {
        models: [
          { id: "chat-model", name: "Starred chat" },
          { id: "new-decision-model", name: "New decision", capabilities: { logprobs: true } },
        ],
      },
    }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "connections",
    connectionsCollapsed: [],
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  const job = (await openJobsPage(page)).locator('[data-defaults-role="decision"]');
  await expect(job).toContainText("Assigned decision");
  await job.locator("button[aria-haspopup=dialog]").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator('[data-switcher-section="starred"]')).toBeEmpty();
  await expect(dialog.locator('[data-switcher-section="provider"] [aria-current="true"]')).toContainText(
    "Assigned decision",
  );
  await dialog.locator('[data-switcher-section="provider"] button[data-switcher-model="new-decision-model"]').click();
  await expect(dialog).not.toBeVisible();
  expect(tested).toBe(1);
  await expect(job).toContainText("new-decision-model");
  await job.locator("button[aria-haspopup=dialog]").first().click();
  await expect(dialog.locator('[data-switcher-section="provider"] [aria-current="true"]')).toHaveAttribute(
    "data-switcher-model",
    "new-decision-model",
  );
  await expect(
    dialog.locator('[data-switcher-section="known"] button[data-switcher-model="new-decision-model"]'),
  ).toHaveCount(1);
  await dialog.locator('[data-switcher-section="provider"] button[data-switcher-model="new-decision-model"]').click();
  await expect(dialog).not.toBeVisible();
  expect(tested).toBe(2);
});

test("A device that can't run the small models says so wherever one is offered", async ({ page }) => {
  // What the server answers on a Mac with an Intel processor, whose data came from a computer with the built-in voice.
  const cannotRun = "This device can't run the local model for this.";
  const ttsSaves: unknown[] = [];
  const own = async (path: string, change: Record<string, unknown>) =>
    page.route(`**${path}`, async (route) => {
      if (route.request().method() !== "GET") {
        ttsSaves.push(route.request().postDataJSON());
        return route.fulfill({ status: 204 });
      }
      const response = await route.fetch();
      return route.fulfill({ response, json: { ...(await response.json()), ...change } });
    });
  await own("/api/local-models", { smallModelsUnsupported: "device" });
  await own("/api/builtin-tts/status", { supported: false, activeModelId: null });
  await own("/api/avatar-classify/model", { unsupported: "no-runtime" });
  await own("/api/tts/config", { enabled: true, source: "builtin", connectionId: "" });
  await page.route("**/api/app-settings/default-embedding-connection", (route) =>
    route.fulfill({ json: { connectionId: null } }),
  );
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/connections", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/connection-accounts", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/capability-packages/agents", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/capability-packages/installed", (route) =>
    route.fulfill({
      json: [
        {
          id: "conversation-calls",
          version: "1.0.1",
          manifest: {
            schemaVersion: 1,
            id: "conversation-calls",
            name: "Conversation Calls",
            version: "1.0.1",
            description: "Audio and video calls for Conversation chats.",
            engine: { min: "2.3.0", maxExclusive: "4.0.0" },
            kind: ["agent", "conversation-calls"],
            entrypoints: { agents: "agents.json" },
            files: [],
            permissions: ["ui"],
            restartRequired: true,
          },
          installedAt: "2026-07-14T00:00:00.000Z",
          status: "active",
          error: null,
          legacy: false,
        },
      ],
    }),
  );
  await page.route("**/api/sidecar/speech/status", (route) =>
    route.fulfill({
      json: {
        status: "not_downloaded",
        config: { modelId: null },
        available: false,
        modelDownloaded: false,
        modelDisplayName: null,
        modelSize: null,
        models: [],
        downloadProgress: null,
        error: null,
        platform: "darwin",
        arch: "x64",
        runtime: {
          packageFound: true,
          bindingFound: false,
          expectedBindingPath: "/tmp/onnxruntime_binding.node",
          installedBindingArchs: ["arm64"],
          platform: "darwin",
          arch: "x64",
          nodeVersion: "v24.0.0",
          nodeExecPath: "/usr/bin/node",
          liteMode: false,
        },
      },
    }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "connections",
    connectionsCollapsed: [],
    chibiProfessorMariEnabled: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  const jobsPage = await openJobsPage(page);
  const dialog = page.getByRole("dialog").filter({ visible: true });
  const close = async () => {
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  };

  // Embeddings: Marinara's own search stays in the list, but it is not the choice in use and can't become it.
  await jobsPage.locator('[data-defaults-tile="embeddings"]').click();
  const ownSearch = dialog.locator('[data-switcher-extra="own-search"]');
  await expect(ownSearch).toHaveAttribute("aria-disabled", "true");
  await expect(ownSearch).toContainText("Marinara's own search");
  await expect(ownSearch).toContainText(`${cannotRun} Choose another model for Embeddings instead.`);
  await expect(dialog.locator("[data-switcher-default]")).toHaveText("None");
  await close();

  // Voice: the built-in voice chosen before stays listed with the message. The keyboard reaches it, and changes nothing.
  await expect(jobsPage.locator('[data-defaults-role="voice"]')).toContainText("Can't run");
  await jobsPage.locator('[data-defaults-tile="voice"]').click();
  const builtInVoice = dialog.locator('[data-switcher-extra="tts-source:builtin"]');
  await expect(builtInVoice).toHaveAttribute("aria-disabled", "true");
  await expect(builtInVoice).toContainText(`${cannotRun} Choose a connection to a voice service instead.`);
  await builtInVoice.press("Enter");
  await expect(builtInVoice).toBeVisible();
  await close();
  await openJobSettings(page, "voice");
  await expect(dialog.getByRole("note")).toContainText(cannotRun);
  await close();
  expect(ttsSaves).toEqual([]);

  // Dictation: the local speech model offers no download that could not work.
  await openDefaultsTile(page, "stt");
  await expect(dialog.getByRole("note")).toContainText(`${cannotRun} Set up a speech-to-text server instead.`);
  await expect(dialog.getByRole("button", { name: "Download Whisper" })).toHaveCount(0);
  await close();

  // The avatars' mood reader, on its own page under Built-in.
  await page
    .locator('[data-component="ConnectionsTabs"]')
    .filter({ visible: true })
    .getByRole("tab", { name: "Built-in", exact: true })
    .click();
  await page.locator('[data-connections-row="device:emotions"]').filter({ visible: true }).click();
  const moods = page.getByRole("note").filter({ visible: true });
  await expect(moods).toHaveText(`${cannotRun} Avatars detect moods from common mood words instead.`);
});
