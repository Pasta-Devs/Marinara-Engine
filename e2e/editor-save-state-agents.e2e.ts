import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

// The Regex script and Tool editors share the editor shell's save state (header status, Revert, Ctrl+S, failure banner).
const editors = [
  {
    label: "regex script",
    open: "openRegexDetail",
    save: "Save regex script",
    api: "/api/regex-scripts",
    create: (name: string) => ({ name, findRegex: "RAW", replaceString: "formatted", placement: ["ai_output"] }),
    edit: (page: Page) => page.locator(".mari-editor-title-input"),
    field: "name",
  },
  {
    label: "tool",
    open: "openToolDetail",
    save: "Save tool",
    api: "/api/custom-tools",
    create: (name: string) => ({ name, description: "Keeps a ledger.", executionType: "static", staticResult: "ok" }),
    edit: (page: Page) => page.getByPlaceholder(/^Describe what this tool does/),
    field: "description",
  },
] as const;

async function seed(page: Page) {
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
}

for (const editor of editors) {
  test(`${editor.label} editor save states: clean, unsaved, reverted, failed and retried`, async ({
    page,
    request,
  }, testInfo) => {
    const name = `save_state_${testInfo.project.name.replace(/\W/g, "_")}_${editor.label.replace(/\W/g, "_")}`;
    const res = await (request as APIRequestContext).post(editor.api, { data: editor.create(name) });
    expect(res.ok(), await res.text()).toBeTruthy();
    const { id } = await res.json();
    const path = `${editor.api}/${id}`;
    try {
      await seed(page);
      await page.goto("/");
      await page.evaluate(
        async ([open, itemId]) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState()[open](itemId);
        },
        [editor.open, id],
      );

      const header = page.locator(".mari-editor-header");
      const status = header.locator(".mari-editor-status");
      const save = header.getByRole("button", { name: editor.save, exact: true });
      const revert = header.getByRole("button", { name: "Revert", exact: true });
      const field = editor.edit(page);
      await expect(field).toBeVisible();
      // One section: the shell shows no section list or heading.
      await expect(page.locator(".mari-editor-section-panel")).toBeHidden();
      const original = await field.inputValue();
      await expect(status).toHaveAttribute("data-state", "clean");
      await expect(save).toBeDisabled();

      const edited = (editor.field === "name" ? original : "Keeps a ledger.") + " edited";
      await field.fill(edited);
      await expect(status).toHaveAttribute("data-state", "dirty");
      await expect(save).toBeEnabled();

      // The Revert confirmation owns the keyboard: Ctrl+S must not save behind it.
      let patches = 0;
      page.on("request", (req) => {
        if (req.method() === "PATCH" && new URL(req.url()).pathname === path) patches += 1;
      });
      await revert.click();
      const confirm = page.getByRole("dialog").filter({ hasText: "Discard your changes?" });
      await expect(confirm).toBeVisible();
      await page.keyboard.press("Control+s");
      await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
      await expect(field).toHaveValue(original);
      await expect(status).toHaveAttribute("data-state", "clean");
      await expect(save).toBeDisabled();
      expect(patches).toBe(0);

      let fail = true;
      await page.route("**" + path, (route) =>
        fail && route.request().method() === "PATCH"
          ? route.fulfill({ status: 500, json: { error: "Synthetic save failure" } })
          : route.continue(),
      );
      const final = (editor.field === "name" ? original : "Keeps a ledger.") + " final";
      await field.fill(final);
      await page.keyboard.press("Control+s");
      const banner = page.locator(".mari-editor-save-banner");
      await expect(banner).toContainText("Your changes were not saved.");
      await expect(status).toHaveAttribute("data-state", "failed");
      await expect(field).toHaveValue(final);

      // Save & close with a failing save keeps the editor open with the draft and the banner.
      await page.locator(".mari-editor-back").click();
      const closeResponse = page.waitForResponse(
        (response) => response.request().method() === "PATCH" && new URL(response.url()).pathname === path,
      );
      await page.getByRole("button", { name: "Save & close", exact: true }).click();
      expect((await closeResponse).status()).toBe(500);
      await expect(banner).toContainText("Your changes were not saved.");
      await expect(page.getByRole("button", { name: "Save & close", exact: true })).toBeHidden();
      await expect(field).toHaveValue(final);

      fail = false;
      await banner.getByRole("button", { name: "Try again", exact: true }).click();
      await expect(status).toHaveAttribute("data-state", "saved");
      await expect(banner).toHaveCount(0);
      await expect(save).toBeDisabled();
      expect((await (await request.get(path)).json())[editor.field]).toBe(final);

      // An edit made while PATCH is pending survives both completion and its list refetch.
      let releaseSave!: () => void;
      const saveGate = new Promise<void>((resolve) => (releaseSave = resolve));
      await page.route("**" + path, async (route) => {
        if (route.request().method() === "PATCH") await saveGate;
        await route.continue();
      });
      await field.fill(final + " submitted");
      const pendingSave = page.waitForRequest(
        (req) => req.method() === "PATCH" && new URL(req.url()).pathname === path,
      );
      await save.click();
      await pendingSave;
      await expect(status).toHaveAttribute("data-state", "saving");
      await field.fill(final + " unsaved");
      const refreshed = page.waitForResponse(
        (response) => response.request().method() === "GET" && new URL(response.url()).pathname === editor.api,
      );
      releaseSave();
      await (await refreshed).finished();
      await expect(status).toHaveAttribute("data-state", "dirty");
      await expect(field).toHaveValue(final + " unsaved");
      await expect(save).toBeEnabled();
      await expect(revert).toBeEnabled();
      expect((await (await request.get(path)).json())[editor.field]).toBe(final + " submitted");
      await page.locator(".mari-editor-back").click();
      await expect(page.getByRole("button", { name: "Save & close", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Keep editing", exact: true }).click();
      await page.keyboard.press("Control+s");
      await expect(status).toHaveAttribute("data-state", "saved");
      expect((await (await request.get(path)).json())[editor.field]).toBe(final + " unsaved");

      // The save stays pending until the list refetch lands, so a second save never diffs against a stale row.
      let releasePatch!: () => void;
      let releaseList!: () => void;
      const patchGate = new Promise<void>((resolve) => (releasePatch = resolve));
      const listGate = new Promise<void>((resolve) => (releaseList = resolve));
      await page.route("**" + path, async (route) => {
        if (route.request().method() === "PATCH") await patchGate;
        await route.continue();
      });
      await page.route("**" + editor.api, async (route) => {
        if (route.request().method() === "GET") await listGate;
        await route.continue();
      });
      await field.fill(final + " first");
      const firstPatch = page.waitForResponse(
        (response) => response.request().method() === "PATCH" && new URL(response.url()).pathname === path,
      );
      await save.click();
      await expect(status).toHaveAttribute("data-state", "saving");
      await field.fill(final + " unsaved");
      const listRequested = page.waitForRequest(
        (req) => req.method() === "GET" && new URL(req.url()).pathname === editor.api,
      );
      releasePatch();
      await (await firstPatch).finished();
      await listRequested;
      await expect(status).toHaveAttribute("data-state", "saving");
      releaseList();
      await expect(status).toHaveAttribute("data-state", "dirty");
      await page.keyboard.press("Control+s");
      await expect(status).toHaveAttribute("data-state", "saved");
      expect((await (await request.get(path)).json())[editor.field]).toBe(final + " unsaved");
    } finally {
      await request.delete(path);
    }
  });

  for (const editDuringSave of [false, true]) {
    test(`new ${editor.label} ${editDuringSave ? "keeps edits made during creation" : "shows Saved after creation"}`, async ({
      page,
      request,
    }, testInfo) => {
      let createdId: string | undefined;
      let releaseSave!: () => void;
      const saveGate = new Promise<void>((resolve) => (releaseSave = resolve));
      try {
        await seed(page);
        await page.route("**" + editor.api, async (route) => {
          if (route.request().method() === "POST") await saveGate;
          await route.continue();
        });
        await page.goto("/");
        await page.evaluate(async (open) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState()[open]("__new__");
        }, editor.open);
        const name = `created_${testInfo.project.name.replace(/\W/g, "_")}_${editor.field}`;
        await page.locator(".mari-editor-title-input").fill(name);
        if (editor.field === "description") await editor.edit(page).fill("Keeps a ledger.");
        else await page.locator('[data-editor-section="script"] input').first().fill("RAW");
        const header = page.locator(".mari-editor-header");
        const status = header.locator(".mari-editor-status");
        const save = header.getByRole("button", { name: editor.save, exact: true });
        const pendingSave = page.waitForRequest(
          (req) => req.method() === "POST" && new URL(req.url()).pathname === editor.api,
        );
        const created = page.waitForResponse(
          (response) => response.request().method() === "POST" && new URL(response.url()).pathname === editor.api,
        );
        await save.click();
        await pendingSave;
        await expect(status).toHaveAttribute("data-state", "saving");
        const draft = editor.field === "name" ? name + " edited" : "An unsaved description.";
        if (editDuringSave) await editor.edit(page).fill(draft);
        const refreshed = page.waitForResponse(
          (response) => response.request().method() === "GET" && new URL(response.url()).pathname === editor.api,
        );
        releaseSave();
        const response = await created;
        expect(response.ok()).toBeTruthy();
        createdId = (await response.json()).id;
        await (await refreshed).finished();
        await expect(status).toHaveAttribute("data-state", editDuringSave ? "dirty" : "saved");
        if (editDuringSave) {
          await expect(editor.edit(page)).toHaveValue(draft);
          await expect(save).toBeEnabled();
          await expect(header.getByRole("button", { name: "Revert", exact: true })).toBeEnabled();
          await page.keyboard.press("Control+s");
          await expect(status).toHaveAttribute("data-state", "saved");
          expect((await (await request.get(`${editor.api}/${createdId}`)).json())[editor.field]).toBe(draft);
        } else {
          await expect(save).toBeDisabled();
        }
      } finally {
        releaseSave();
        if (createdId) await request.delete(`${editor.api}/${createdId}`);
      }
    });
  }
}

test("a new regex script opened from a preset keeps that preset scope after Revert", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().openRegexDetail("__new__", { defaultPresetIds: ["preset-from-nav"] });
  });
  const title = page.locator(".mari-editor-title-input");
  const scope = page.getByRole("switch", { name: "Toggle prompt preset target scope" });
  await expect(scope).toBeChecked();
  await title.fill("Edited");
  await page.locator(".mari-editor-header").getByRole("button", { name: "Revert", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(title).toHaveValue("New Regex Script");
  await expect(scope).toBeChecked();
});

// The Agent editor shows the same save state in its own header (the downloaded-agent banner header or the plain one).
test("agent editor save states: clean, unsaved, reverted, failed and retried", async ({ page, request }) => {
  const stamp = Date.now();
  const res = await request.post("/api/agents", {
    data: {
      type: `custom-save-state-${stamp}`,
      name: `Save State Agent ${stamp}`,
      phase: "post_processing",
      promptTemplate: "Weather.",
      settings: {},
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id } = await res.json();
  const path = `/api/agents/${id}`;
  try {
    await seed(page);
    await page.goto("/");
    await page.evaluate(async (agentId) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail(agentId);
    }, id);

    const header = page.locator(".mari-editor-header");
    const status = header.locator(".mari-editor-status");
    const save = header.getByRole("button", { name: "Save", exact: true });
    const revert = header.getByRole("button", { name: "Revert", exact: true });
    const name = page.locator(".mari-editor-title-input");
    await expect(name).toBeVisible();
    // Several sections: the shell lists them.
    await expect(page.locator("[data-editor-section]").nth(1)).toBeAttached();
    const original = await name.inputValue();
    expect(original).toBe(`Save State Agent ${stamp}`);
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(save).toBeDisabled();

    await name.fill(original + " edited");
    await expect(status).toHaveAttribute("data-state", "dirty");
    await expect(save).toBeEnabled();

    // The Revert confirmation owns the keyboard: Ctrl+S must not save behind it, nor reach the browser's "Save page".
    let patches = 0;
    page.on("request", (req) => {
      if (req.method() === "PATCH" && new URL(req.url()).pathname === path) patches += 1;
    });
    // Registered after the editor's listener, so it sees whether the editor canceled the key.
    await page.evaluate(() =>
      window.addEventListener("keydown", (event) => {
        if (event.ctrlKey && event.key === "s")
          (window as { lastSavePrevented?: boolean }).lastSavePrevented = event.defaultPrevented;
      }),
    );
    await revert.click();
    const confirm = page.getByRole("dialog").filter({ hasText: "Discard your changes?" });
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Control+s");
    expect(await page.evaluate(() => (window as { lastSavePrevented?: boolean }).lastSavePrevented)).toBe(true);
    await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
    await expect(name).toHaveValue(original);
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(save).toBeDisabled();
    expect(patches).toBe(0);

    // A failed save keeps the draft and shows the banner; Try again saves it.
    let fail = true;
    await page.route("**" + path, (route) =>
      fail && route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { error: "Synthetic save failure" } })
        : route.continue(),
    );
    const final = original + " final";
    await name.fill(final);
    await page.keyboard.press("Control+s");
    const banner = page.locator(".mari-editor-save-banner");
    await expect(banner).toContainText("Your changes were not saved.");
    await expect(status).toHaveAttribute("data-state", "failed");
    await expect(name).toHaveValue(final);

    fail = false;
    await banner.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect(banner).toHaveCount(0);
    await expect(save).toBeDisabled();
    expect((await (await request.get(path)).json()).name).toBe(final);

    // Saving from the leave warning without closing takes the warning away: nothing is left unsaved.
    await name.fill(final + " again");
    await page
      .locator(".mari-editor-header")
      .getByRole("button", { name: /^Back to / })
      .click();
    const saveClose = page.getByRole("button", { name: "Save & close", exact: true });
    await expect(saveClose).toBeVisible();
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect(saveClose).toBeHidden();
    await expect(name).toBeVisible();

    // A failure stays with its agent: a new agent opened in the same editor starts clean, though it can save clean.
    fail = true;
    await name.fill(final + " failed");
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "failed");
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail("__new__");
    });
    await expect(name).toHaveValue("New Agent");
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(banner).toHaveCount(0);
  } finally {
    await request.delete(path).catch(() => {});
  }
});

// A new custom agent switches the editor to its new id on the first save; the header must still say "saved".
test("a new custom agent shows saved after its first save", async ({ page, request }) => {
  const agentName = `Fresh Agent ${Date.now()}`;
  try {
    await seed(page);
    await page.goto("/");
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail("__new__");
    });
    const status = page.locator(".mari-editor-header .mari-editor-status");
    const name = page.locator(".mari-editor-title-input");
    await expect(name).toBeVisible();
    await name.fill(agentName);
    await expect(status).toHaveAttribute("data-state", "dirty");
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect(page.locator(".mari-editor-save-banner")).toHaveCount(0);
  } finally {
    const agents = (await (await request.get("/api/agents")).json()) as { id: string; name: string }[];
    for (const agent of agents.filter((a) => a.name === agentName)) await request.delete(`/api/agents/${agent.id}`);
  }
});

// A new agent is not saved yet, so Save works on its defaults without the form counting as unsaved.
test("a new custom agent can be saved with its defaults", async ({ page, request }) => {
  let createdId: string | undefined;
  try {
    await seed(page);
    await page.goto("/");
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail("__new__");
    });
    const header = page.locator(".mari-editor-header");
    const status = header.locator(".mari-editor-status");
    const save = header.getByRole("button", { name: "Save", exact: true });
    await expect(page.locator(".mari-editor-title-input")).toBeVisible();
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(save).toBeEnabled();
    const created = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/agents",
    );
    await save.click();
    const response = await created;
    expect(response.ok()).toBeTruthy();
    createdId = (await response.json()).id;
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect(save).toBeDisabled();
  } finally {
    if (createdId) await request.delete(`/api/agents/${createdId}`);
  }
});

// Save & close on a new agent must not close when the name changed while it was being created.
test("a new custom agent keeps edits made while Save & close creates it", async ({ page, request }) => {
  const agentName = `Closing Agent ${Date.now()}`;
  let createdId: string | undefined;
  let releaseSave!: () => void;
  const saveGate = new Promise<void>((resolve) => (releaseSave = resolve));
  try {
    await seed(page);
    await page.route("**/api/agents", async (route) => {
      if (route.request().method() === "POST") await saveGate;
      await route.continue();
    });
    await page.goto("/");
    await page.evaluate(async () => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail("__new__");
    });
    const status = page.locator(".mari-editor-header .mari-editor-status");
    const name = page.locator(".mari-editor-title-input");
    await name.fill(agentName);
    await page
      .locator(".mari-editor-header")
      .getByRole("button", { name: /^Back to / })
      .click();
    const pendingSave = page.waitForRequest(
      (req) => req.method() === "POST" && new URL(req.url()).pathname === "/api/agents",
    );
    const created = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/agents",
    );
    await page.getByRole("button", { name: "Save & close", exact: true }).click();
    await pendingSave;
    await name.fill(agentName + " edited");
    releaseSave();
    const response = await created;
    expect(response.ok()).toBeTruthy();
    createdId = (await response.json()).id;
    await expect(status).toHaveAttribute("data-state", "dirty");
    await expect(name).toHaveValue(agentName + " edited");
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    expect((await (await request.get(`/api/agents/${createdId}`)).json()).name).toBe(agentName + " edited");
  } finally {
    releaseSave();
    if (createdId) await request.delete(`/api/agents/${createdId}`);
  }
});

// A built-in's first save creates its row; edits made meanwhile must survive that row's first load.
test("a built-in agent keeps edits made while its first save creates its row", async ({ page, request }) => {
  const type = `e2e-built-in-${Date.now()}`;
  const rows = async () =>
    ((await (await request.get("/api/agents")).json()) as { id: string; type: string }[]).filter(
      (row) => row.type === type,
    );
  let releaseSave!: () => void;
  const saveGate = new Promise<void>((resolve) => (releaseSave = resolve));
  try {
    await seed(page);
    await page.route("**/api/capability-packages/agents", (route) =>
      route.fulfill({
        json: [
          {
            id: type,
            name: "E2E Built-in",
            description: "A built-in with no saved row",
            author: "Pasta Devs",
            phase: "post_processing",
            enabledByDefault: false,
            category: "trackers",
            defaultPromptTemplate: "Update the weather.",
          },
        ],
      }),
    );
    await page.route("**/api/agents", async (route) => {
      if (route.request().method() === "POST") await saveGate;
      await route.continue();
    });
    await page.goto("/");
    await page.evaluate(async (agentType) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail(agentType);
    }, type);
    const status = page.locator(".mari-editor-header .mari-editor-status");
    const maxTokens = page.locator('input[type="number"][placeholder="4096"]');
    await maxTokens.fill("5000");
    await expect(status).toHaveAttribute("data-state", "dirty");
    const pendingSave = page.waitForRequest(
      (req) => req.method() === "POST" && new URL(req.url()).pathname === "/api/agents",
    );
    const created = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/agents",
    );
    await page.keyboard.press("Control+s");
    await pendingSave;
    await maxTokens.fill("6000");
    releaseSave();
    expect((await created).ok()).toBeTruthy();
    await expect.poll(async () => (await rows()).length).toBe(1);
    await expect(status).toHaveAttribute("data-state", "dirty");
    await expect(maxTokens).toHaveValue("6000");
  } finally {
    releaseSave();
    for (const row of await rows()) await request.delete(`/api/agents/${row.id}`);
  }
});
