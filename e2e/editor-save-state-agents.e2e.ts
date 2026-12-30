import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { seedUIState } from "./ui-state-fixture.js";
import { chooseFiles } from "./file-chooser.js";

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
      await waitForPickerWindow(confirm);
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

// A parameter's `enum` (#12105): shown, changed and saved, with the values an import brought left as they are.
test("tool editor shows and saves a parameter's allowed values", async ({ page, request }, testInfo) => {
  const res = await request.post("/api/custom-tools", {
    data: {
      name: `allowed_values_${testInfo.project.name.replace(/\W/g, "_")}`,
      description: "Reads the weather.",
      parametersSchema: {
        type: "object",
        properties: {
          unit: { type: "string", description: "Unit.", enum: ["celsius", null, "5", 5], default: "celsius" },
          days: { type: "number", description: "Days.", enum: [1, 3, 3] },
          city: { type: "string", description: "City." },
        },
        required: [],
      },
      executionType: "static",
      staticResult: "ok",
    },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const { id } = await res.json();
  const path = `/api/custom-tools/${id}`;
  const saved = async () => JSON.parse((await (await request.get(path)).json()).parametersSchema).properties;
  try {
    await seed(page);
    await page.goto("/");
    await page.evaluate(async (toolId) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openToolDetail(toolId);
    }, id);
    const fields = page.getByRole("textbox", { name: "Allowed values", exact: true });
    await expect(fields).toHaveCount(3);
    const status = page.locator(".mari-editor-header .mari-editor-status");
    const chips = (index: number) => fields.nth(index).locator("xpath=../..").locator(".mari-editor-chip");
    await expect(chips(0)).toHaveText([/^"celsius"/, /^null/, /^"5"/, /^5/]);
    await expect(chips(1)).toHaveText([/^1/, /^3/, /^3/]);
    await expect(chips(2)).toHaveCount(0);

    // A row wraps where it is narrow, so the button that removes it stays on a phone's screen.
    for (const button of await page.getByRole("button", { name: "Remove parameter", exact: true }).all()) {
      const box = (await button.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    }

    // Text that is no number stays in the field with the reason, and nothing is added.
    await fields.nth(1).fill("7, soon");
    await fields.nth(1).press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: "“soon” is not a number." })).toBeVisible();
    await expect(chips(1)).toHaveCount(3);
    await fields.nth(1).fill("3, 7, 7.0");
    await fields.nth(1).press("Enter");
    await expect(chips(1)).toHaveText([/^1/, /^3/, /^3/, /^7/]);

    await fields.nth(0).fill("kelvin, celsius");
    await fields.nth(0).press("Enter");
    await page.getByRole("button", { name: 'Remove "5"', exact: true }).click();
    await fields.nth(2).fill("Rome, Oslo, Rome");
    await fields.nth(2).press("Enter");
    await expect(chips(2)).toHaveText([/^Rome/, /^Oslo/]);
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    // The server can't use a list with a value in it twice, so the save drops the double.
    expect(await saved()).toEqual({
      unit: { type: "string", description: "Unit.", enum: ["celsius", null, 5, "kelvin"], default: "celsius" },
      days: { type: "number", description: "Days.", enum: [1, 3, 7] },
      city: { type: "string", description: "City.", enum: ["Rome", "Oslo"] },
    });

    // Nor can it use an empty list, so none is left behind. A new type starts without values.
    for (const city of ["Rome", "Oslo"]) {
      await page.getByRole("button", { name: `Remove ${city}`, exact: true }).click();
    }
    await page.getByRole("combobox", { name: "Parameter type" }).nth(1).press("ArrowUp");
    await expect(chips(1)).toHaveCount(0);
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    const { days, city } = await saved();
    expect({ days, city }).toEqual({
      days: { type: "string", description: "Days." },
      city: { type: "string", description: "City." },
    });
  } finally {
    await request.delete(path);
  }
});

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
  await waitForPickerWindow(page.getByRole("dialog"));
  await page.getByRole("dialog").getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(title).toHaveValue("New regex script");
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
    await waitForPickerWindow(confirm);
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
    await expect(name).toHaveValue("New agent");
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

// Leaving a new agent while Ctrl+S creates it must not reopen the editor on the new row.
test("a new custom agent left during its first save stays closed", async ({ page, request }) => {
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
    const header = page.locator(".mari-editor-header");
    await expect(header.locator(".mari-editor-status")).toHaveAttribute("data-state", "clean");
    const pendingSave = page.waitForRequest(
      (req) => req.method() === "POST" && new URL(req.url()).pathname === "/api/agents",
    );
    const created = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/agents",
    );
    await page.keyboard.press("Control+s");
    await pendingSave;
    await header.getByRole("button", { name: /^Back to / }).click();
    await expect(page.locator(".mari-editor-title-input")).toHaveCount(0);
    releaseSave();
    const response = await created;
    expect(response.ok()).toBeTruthy();
    createdId = (await response.json()).id;
    // Give the save's completion time to run: nothing on screen shows a reopen that did not happen.
    await page.waitForTimeout(500);
    await expect(page.locator(".mari-editor-title-input")).toHaveCount(0);
    expect(
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        return useUIStore.getState().agentDetailId;
      }),
    ).toBeNull();
  } finally {
    releaseSave();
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
    const maxTokens = page.locator('input[placeholder="4096"]');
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

async function createAgent(request: APIRequestContext, type: string, settings: Record<string, unknown> = {}) {
  const name = `E2E ${type} ${Date.now()}`;
  // Leftover rows from an aborted run would make the server rename this type.
  const rows = (await (await request.get("/api/agents")).json()) as { id: string; type: string; name: string }[];
  for (const row of rows.filter((r) => r.type === type && r.name.startsWith("E2E "))) {
    await request.delete(`/api/agents/${row.id}`);
  }
  const res = await request.post("/api/agents", {
    data: { type, name, phase: "post_processing", promptTemplate: "Weather.", settings },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  const row = (await res.json()) as { id: string; type: string };
  expect(row.type).toBe(type);
  return row.id;
}

async function openAgent(page: Page, id: string) {
  await seed(page);
  await page.goto("/");
  await page.evaluate(async (agentId) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().openAgentDetail(agentId);
  }, id);
  const header = page.locator(".mari-editor-header");
  await expect(page.locator(".mari-editor-title-input")).toBeVisible();
  return {
    status: header.locator(".mari-editor-status"),
    save: header.getByRole("button", { name: "Save", exact: true }),
    revert: async () => {
      await header.getByRole("button", { name: "Revert", exact: true }).click();
      await waitForPickerWindow(page.getByRole("dialog").filter({ hasText: "Discard your changes?" }));
      await page
        .getByRole("dialog")
        .filter({ hasText: "Discard your changes?" })
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();
    },
  };
}

async function uploadKnowledgeFile(request: APIRequestContext, name: string) {
  const res = await request.post("/api/knowledge-sources/upload", {
    multipart: { file: { name, mimeType: "text/plain", buffer: Buffer.from(`Notes for ${name}.`) } },
  });
  expect(res.ok(), await res.text()).toBeTruthy();
  return ((await res.json()) as { id: string }).id;
}

const savedSettings = async (request: APIRequestContext, id: string) => {
  const row = (await (await request.get(`/api/agents/${id}`)).json()) as { settings: unknown };
  return (typeof row.settings === "string" ? JSON.parse(row.settings) : row.settings) as Record<string, unknown>;
};

// Revert between a save and its list refetch goes back to what was saved, not to the row loaded before it.
test("agent Revert after a save, before the list refetch, keeps the saved values", async ({ page, request }) => {
  const id = await createAgent(request, `e2e-revert-after-save-${Date.now()}`);
  const path = `/api/agents/${id}`;
  let releaseList!: () => void;
  const listGate = new Promise<void>((resolve) => (releaseList = resolve));
  try {
    const { status, save, revert } = await openAgent(page, id);
    const maxTokens = page.locator('input[placeholder="4096"]');
    await maxTokens.fill("5000");
    let releasePatch!: () => void;
    const patchGate = new Promise<void>((resolve) => (releasePatch = resolve));
    await page.route("**" + path, async (route) => {
      if (route.request().method() === "PATCH") await patchGate;
      await route.continue();
    });
    await page.route("**/api/agents", async (route) => {
      if (route.request().method() === "GET") await listGate;
      await route.continue();
    });
    const pendingSave = page.waitForRequest((req) => req.method() === "PATCH" && new URL(req.url()).pathname === path);
    const saved = page.waitForResponse(
      (response) => response.request().method() === "PATCH" && new URL(response.url()).pathname === path,
    );
    await save.click();
    await pendingSave;
    await maxTokens.fill("6000");
    releasePatch();
    await (await saved).finished();
    await expect(status).toHaveAttribute("data-state", "dirty");
    await revert();
    await expect(maxTokens).toHaveValue("5000");
    await expect(status).toHaveAttribute("data-state", "clean");
    releaseList();
    await expect(maxTokens).toHaveValue("5000");
  } finally {
    releaseList();
    await request.delete(path);
  }
});

// A built-in with no saved row can save its defaults: Save creates the row without an edit.
test("a built-in agent with no saved row can be saved with its defaults", async ({ page, request }) => {
  const type = `e2e-built-in-clean-${Date.now()}`;
  const rows = async () =>
    ((await (await request.get("/api/agents")).json()) as { id: string; type: string }[]).filter(
      (row) => row.type === type,
    );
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
    await page.goto("/");
    await page.evaluate(async (agentType) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail(agentType);
    }, type);
    const header = page.locator(".mari-editor-header");
    const status = header.locator(".mari-editor-status");
    const save = header.getByRole("button", { name: "Save", exact: true });
    await expect(page.locator('input[placeholder="4096"]')).toBeVisible();
    await expect(status).toHaveAttribute("data-state", "clean");
    await expect(save).toBeEnabled();
    await expect(header.getByRole("button", { name: "Revert", exact: true })).toBeDisabled();
    await save.click();
    await expect(status).toHaveAttribute("data-state", "saved");
    await expect.poll(async () => (await rows()).length).toBe(1);
    await expect(save).toBeDisabled();
  } finally {
    for (const row of await rows()) await request.delete(`/api/agents/${row.id}`);
  }
});

// A file deselected while its selection was saving must be dropped by the next save.
test("a knowledge file deselected during a save is dropped by the next save", async ({ page, request }) => {
  const fileName = `e2e-deselect-${Date.now()}.txt`;
  const fileId = await uploadKnowledgeFile(request, fileName);
  const id = await createAgent(request, "knowledge-retrieval");
  const path = `/api/agents/${id}`;
  try {
    const { status, save } = await openAgent(page, id);
    const file = page.locator("button", { hasText: fileName });
    await file.click();
    await expect(status).toHaveAttribute("data-state", "dirty");
    let releasePatch!: () => void;
    const patchGate = new Promise<void>((resolve) => (releasePatch = resolve));
    await page.route("**" + path, async (route) => {
      if (route.request().method() === "PATCH") await patchGate;
      await route.continue();
    });
    const pendingSave = page.waitForRequest((req) => req.method() === "PATCH" && new URL(req.url()).pathname === path);
    const saved = page.waitForResponse(
      (response) => response.request().method() === "PATCH" && new URL(response.url()).pathname === path,
    );
    const refreshed = page.waitForResponse(
      (response) => response.request().method() === "GET" && new URL(response.url()).pathname === "/api/agents",
    );
    await save.click();
    await pendingSave;
    await file.click();
    releasePatch();
    await (await saved).finished();
    await (await refreshed).finished();
    await expect(status).toHaveAttribute("data-state", "dirty");
    expect((await savedSettings(request, id)).sourceFileIds).toEqual([fileId]);
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    expect((await savedSettings(request, id)).sourceFileIds ?? []).toEqual([]);
  } finally {
    await request.delete(path);
    await request.delete(`/api/knowledge-sources/${fileId}`);
  }
});

// Deleting a selected file changes what the agent should save; deleting an unselected one does not.
test("deleting a selected knowledge file marks the agent unsaved", async ({ page, request }) => {
  const stamp = Date.now();
  const kept = `e2e-delete-selected-${stamp}.txt`;
  const other = `e2e-delete-other-${stamp}.txt`;
  const keptId = await uploadKnowledgeFile(request, kept);
  const otherId = await uploadKnowledgeFile(request, other);
  const id = await createAgent(request, "knowledge-retrieval");
  try {
    const { status } = await openAgent(page, id);
    await page.locator("button", { hasText: kept }).click();
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    expect((await savedSettings(request, id)).sourceFileIds).toEqual([keptId]);
    const deleteFile = (name: string) =>
      page.locator("button", { hasText: name }).locator("..").getByTitle("Delete file", { exact: true }).click();
    await deleteFile(other);
    await expect(page.locator("button", { hasText: other })).toHaveCount(0);
    await expect(status).toHaveAttribute("data-state", "saved");
    await deleteFile(kept);
    await expect(page.locator("button", { hasText: kept })).toHaveCount(0);
    await expect(status).toHaveAttribute("data-state", "dirty");
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    expect((await savedSettings(request, id)).sourceFileIds ?? []).toEqual([]);
  } finally {
    await request.delete(`/api/agents/${id}`);
    await request.delete(`/api/knowledge-sources/${keptId}`);
    await request.delete(`/api/knowledge-sources/${otherId}`);
  }
});

// A file selected and saved while its delete runs is still dropped from the agent when the delete finishes.
test("a knowledge file selected and saved during its delete marks the agent unsaved", async ({ page, request }) => {
  const file = `e2e-delete-select-${Date.now()}.txt`;
  const fileId = await uploadKnowledgeFile(request, file);
  const id = await createAgent(request, "knowledge-retrieval");
  let releaseDelete!: () => void;
  const deleteGate = new Promise<void>((resolve) => (releaseDelete = resolve));
  try {
    const { status } = await openAgent(page, id);
    const path = `/api/knowledge-sources/${fileId}`;
    await page.route(`**${path}`, async (route) => {
      if (route.request().method() === "DELETE") await deleteGate;
      await route.continue();
    });
    const pendingDelete = page.waitForRequest(
      (req) => req.method() === "DELETE" && new URL(req.url()).pathname === path,
    );
    const deleted = page.waitForResponse(
      (response) => response.request().method() === "DELETE" && new URL(response.url()).pathname === path,
    );
    const fileButton = page.locator("button", { hasText: file });
    await fileButton.locator("..").getByTitle("Delete file", { exact: true }).click();
    await pendingDelete;
    await fileButton.click();
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    expect((await savedSettings(request, id)).sourceFileIds).toEqual([fileId]);
    releaseDelete();
    expect((await deleted).ok()).toBeTruthy();
    await expect(fileButton).toHaveCount(0);
    await expect(status).toHaveAttribute("data-state", "dirty");
    await page.keyboard.press("Control+s");
    await expect(status).toHaveAttribute("data-state", "saved");
    expect((await savedSettings(request, id)).sourceFileIds ?? []).toEqual([]);
  } finally {
    releaseDelete();
    await request.delete(`/api/agents/${id}`);
    await request.delete(`/api/knowledge-sources/${fileId}`);
  }
});

// A delete that finishes after another agent opened leaves that agent alone.
test("a knowledge file delete that finishes after another agent opens leaves that agent clean", async ({
  page,
  request,
}) => {
  const stamp = Date.now();
  const file = `e2e-delete-switch-${stamp}.txt`;
  const fileId = await uploadKnowledgeFile(request, file);
  const id = await createAgent(request, "knowledge-retrieval", { sourceFileIds: [fileId] });
  const otherType = `e2e-delete-switch-${stamp}`;
  const otherId = await createAgent(request, otherType);
  let releaseDelete!: () => void;
  const deleteGate = new Promise<void>((resolve) => (releaseDelete = resolve));
  try {
    const { status } = await openAgent(page, id);
    await expect(status).toHaveAttribute("data-state", "clean");
    const path = `/api/knowledge-sources/${fileId}`;
    await page.route(`**${path}`, async (route) => {
      if (route.request().method() === "DELETE") await deleteGate;
      await route.continue();
    });
    const pendingDelete = page.waitForRequest(
      (req) => req.method() === "DELETE" && new URL(req.url()).pathname === path,
    );
    const deleted = page.waitForResponse(
      (response) => response.request().method() === "DELETE" && new URL(response.url()).pathname === path,
    );
    await page.locator("button", { hasText: file }).locator("..").getByTitle("Delete file", { exact: true }).click();
    await pendingDelete;
    await page.evaluate(async (agentId) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openAgentDetail(agentId);
    }, otherId);
    await expect(page.locator(".mari-editor-title-input")).toHaveValue(new RegExp(otherType));
    await expect(status).toHaveAttribute("data-state", "clean");
    releaseDelete();
    expect((await deleted).ok()).toBeTruthy();
    // Nothing visible marks the dropped result, so give it a moment to (wrongly) land.
    await page.waitForTimeout(500);
    await expect(status).toHaveAttribute("data-state", "clean");
  } finally {
    releaseDelete();
    await request.delete(`/api/agents/${id}`);
    await request.delete(`/api/agents/${otherId}`);
    await request.delete(`/api/knowledge-sources/${fileId}`);
  }
});

test("the agent editor shows the knowledge upload limit and keeps the draft clean", async ({ page, request }) => {
  const id = await createAgent(request, "knowledge-retrieval");
  try {
    const { status } = await openAgent(page, id);
    const error = "File exceeds the 256 MiB upload limit.";
    await page.route("**/api/knowledge-sources/upload", (route) => route.fulfill({ status: 413, json: { error } }));
    await chooseFiles(page.getByRole("button", { name: "Upload file", exact: true }), {
      name: "notes.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Notes"),
    });
    await expect(page.getByText(error, { exact: true })).toBeVisible();
    await expect(status).toHaveAttribute("data-state", "clean");
  } finally {
    await request.delete(`/api/agents/${id}`);
  }
});

// An upload that finishes after Revert stays in the library but does not select itself in the reverted draft.
test("a knowledge file upload that finishes after Revert leaves the agent clean", async ({ page, request }) => {
  const stamp = Date.now();
  const existing = `e2e-upload-existing-${stamp}.txt`;
  const existingId = await uploadKnowledgeFile(request, existing);
  const id = await createAgent(request, "knowledge-retrieval");
  let uploadedId: string | undefined;
  let releaseUpload!: () => void;
  const uploadGate = new Promise<void>((resolve) => (releaseUpload = resolve));
  try {
    const { status, revert } = await openAgent(page, id);
    await page.locator("button", { hasText: existing }).click();
    await expect(status).toHaveAttribute("data-state", "dirty");
    await page.route("**/api/knowledge-sources/upload", async (route) => {
      await uploadGate;
      await route.continue();
    });
    const pendingUpload = page.waitForRequest((req) => new URL(req.url()).pathname === "/api/knowledge-sources/upload");
    const uploaded = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/knowledge-sources/upload",
    );
    const fileName = `e2e-upload-late-${stamp}.txt`;
    await chooseFiles(page.getByRole("button", { name: "Upload file", exact: true }), {
      name: fileName,
      mimeType: "text/plain",
      buffer: Buffer.from("Late notes."),
    });
    await pendingUpload;
    await revert();
    await expect(status).toHaveAttribute("data-state", "clean");
    releaseUpload();
    uploadedId = ((await (await uploaded).json()) as { id: string }).id;
    await expect(page.locator("button", { hasText: fileName })).toBeVisible();
    await expect(status).toHaveAttribute("data-state", "clean");
  } finally {
    releaseUpload();
    await request.delete(`/api/agents/${id}`);
    await request.delete(`/api/knowledge-sources/${existingId}`);
    if (uploadedId) await request.delete(`/api/knowledge-sources/${uploadedId}`);
  }
});

// A folder picked after Revert must not land in the reverted draft.
test("a Music DJ folder picked after Revert leaves the agent clean", async ({ page, request }) => {
  const id = await createAgent(request, "spotify");
  let releasePick!: () => void;
  const pickGate = new Promise<void>((resolve) => (releasePick = resolve));
  try {
    const { status, revert } = await openAgent(page, id);
    const useGameAssets = page.getByRole("switch", { name: "Use game assets music folder" });
    await expect(useGameAssets).toBeChecked();
    await useGameAssets.click();
    await expect(status).toHaveAttribute("data-state", "dirty");
    await page.route("**/api/game-assets/pick-local-music-folder", async (route) => {
      await pickGate;
      await route.fulfill({ json: { success: true, path: "/tmp/e2e-music" } });
    });
    const pendingPick = page.waitForRequest(
      (req) => new URL(req.url()).pathname === "/api/game-assets/pick-local-music-folder",
    );
    const picked = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/game-assets/pick-local-music-folder",
    );
    await page.getByRole("button", { name: "Select folder", exact: true }).click();
    await pendingPick;
    await revert();
    await expect(useGameAssets).toBeChecked();
    await expect(status).toHaveAttribute("data-state", "clean");
    releasePick();
    await (await picked).finished();
    // Nothing visible marks the dropped result, so give it a moment to (wrongly) land.
    await page.waitForTimeout(500);
    await expect(useGameAssets).toBeChecked();
    await expect(status).toHaveAttribute("data-state", "clean");
  } finally {
    releasePick();
    await request.delete(`/api/agents/${id}`);
  }
});
