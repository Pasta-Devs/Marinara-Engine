import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;

for (const kind of ["characters", "personas"] as const) {
  test(`${kind} editor keeps typing during save and reopens the saved draft @desktop-only`, async ({
    page,
    request,
  }, testInfo) => {
    const character = kind === "characters";
    // The mobile projects share one server, so each project gets its own card.
    const name = (character ? "River Vale " : "June Vale ") + testInfo.project.name;
    const url = character ? "/api/characters" : "/api/characters/personas";
    const card = { name, description: "A cartographer who keeps a field journal." };
    const res = await request.post(url, { data: character ? { data: card } : card });
    expect(res.ok(), await res.text()).toBeTruthy();
    const { id } = await res.json();
    const path = url + "/" + id;
    // Both editors save through the card route and read the card back from it (#10015 D4d-2a).
    const savePath = "/api/characters/" + id;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
      await page.route("**/api/app-settings/ui", (route) =>
        route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
      );
      await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
      const open = async (label: string) => {
        await page.goto("/");
        await clickTopbarPanel(page, kind);
        await page.getByText(label, { exact: true }).first().click();
      };
      // Desktop shows a tab strip; narrow layouts fold the tabs into a menu.
      const openCardTab = async () => {
        const tab = page.locator(".mari-editor-navigation-tabs").getByRole("button", { name: "Card", exact: true });
        if (await tab.isVisible()) await tab.click();
        else {
          await page.locator(".mari-editor-navigation-select").click();
          await page.getByRole("menuitemradio", { name: "Card", exact: true }).click();
        }
      };
      await open(name);
      const title = page.locator(".mari-editor-shell .mari-editor-title-input");
      const save = page.locator(".mari-editor-header .mari-editor-action--save");
      await expect(title).toHaveValue(name);
      await page.screenshot({ path: testInfo.outputPath("editor.png"), animations: "disabled" });
      // Both editors render the Card tab through the shared CardFieldsTab.
      await openCardTab();
      const sectionPrefix = (character ? "#character" : "#persona") + "-card-";
      const description = page.locator(sectionPrefix + 'description [data-mari-field="description"] textarea');
      await expect(description).toHaveValue(card.description);
      for (const field of ["personality", "backstory", "appearance", "scenario"]) {
        await expect(page.locator(sectionPrefix + field)).toBeAttached();
      }
      await page.screenshot({ path: testInfo.outputPath("card.png"), animations: "disabled" });
      const finalDescription = "A cartographer who maps the tide caves.";
      await page.route("**" + savePath, async (route) => {
        if (route.request().method() === "PATCH") await gate;
        await route.continue();
      });
      const summary = page.locator('#character-card-summary [data-mari-field="summary"] textarea');
      if (character) await summary.fill("A knight. Brave ");
      await title.fill(name + " first");
      const started = page.waitForRequest(
        (req) => new URL(req.url()).pathname === savePath && req.method() === "PATCH",
      );
      await save.click();
      // Only the changed fields travel.
      const sent = (await started).postDataJSON() as { data: Record<string, unknown> };
      expect(Object.keys(sent.data).sort()).toEqual(character ? ["name", "summary"] : ["name"]);
      if (character) {
        // Keep and pre-send call the same registered editor save. Start it while the PATCH is held.
        await page.evaluate(async () => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          Object.assign(window, { mariPresaveResult: useUIStore.getState().mariEditorSave() });
        });
        await summary.fill("A knight. Brave and kind");
      }
      const finalName = name + " final";
      await title.fill(finalName);
      await description.fill(finalDescription);
      const done = page.waitForResponse(
        (res) => new URL(res.url()).pathname === savePath && res.request().method() === "PATCH",
      );
      // Both editors refetch the card after a save.
      const echo = page.waitForResponse(
        (res) => new URL(res.url()).pathname === savePath && res.request().method() === "GET",
      );
      release();
      expect((await done).ok()).toBeTruthy();
      await echo;
      if (character) {
        const result = await page.evaluate(
          () => (window as Window & { mariPresaveResult?: Promise<string> }).mariPresaveResult,
        );
        expect(result).toBe("saved");
      } else await expect(save).toBeEnabled();
      // The save's own refetch is not an edit made elsewhere.
      await expect(page.getByText("changed while you were editing", { exact: false })).toHaveCount(0);
      await expect(title).toHaveValue(finalName);
      await expect(description).toHaveValue(finalDescription);
      if (!character) await save.click();
      await expect(save).toBeDisabled();
      await expect
        .poll(async () => {
          const row = await (await request.get(path)).json();
          const saved = character ? (typeof row.data === "string" ? JSON.parse(row.data) : row.data) : row;
          return [saved.name, saved.description, ...(character ? [saved.summary] : [])];
        })
        .toEqual([finalName, finalDescription, ...(character ? ["A knight. Brave and kind"] : [])]);
      await open(finalName);
      await expect(title).toHaveValue(finalName);
      await openCardTab();
      await expect(description).toHaveValue(finalDescription);
    } finally {
      release();
      await request.delete(path);
    }
  });
}

for (const kind of ["characters", "personas"] as const) {
  test(`${kind} editor keeps typed text when the card changes elsewhere @desktop-only`, async ({
    page,
    request,
  }, testInfo) => {
    const character = kind === "characters";
    const name = (character ? "Tide Clerk " : "Tide Pilot ") + testInfo.project.name;
    const url = character ? "/api/characters" : "/api/characters/personas";
    const card = { name, description: "Keeps the harbour ledger." };
    const res = await request.post(url, { data: character ? { data: card } : card });
    expect(res.ok(), await res.text()).toBeTruthy();
    const { id } = await res.json();
    try {
      await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
      await page.route("**/api/app-settings/ui", (route) =>
        route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
      );
      await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
      await page.goto("/");
      await clickTopbarPanel(page, kind);
      await page.getByText(name, { exact: true }).first().click();
      await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
      await openEditorSection(page, "Personality & story");
      const description = page.locator(
        (character ? "#character" : "#persona") + '-card-description [data-mari-field="description"] textarea',
      );
      await description.fill("Mine: keeps two ledgers.");
      // Someone else (another tab, Prof. Mari, an import) changes the same field, and the editor refetches.
      const theirs = await request.patch("/api/characters/" + id, { data: { data: { description: "Theirs." } } });
      expect(theirs.ok(), await theirs.text()).toBeTruthy();
      await page.evaluate(async () => {
        const { queryClient } = await import("/src/lib/query-client.ts" as string);
        await queryClient.invalidateQueries();
      });
      const notice = page.getByText("changed while you were editing", { exact: false });
      await expect(notice).toBeVisible();
      await expect(description).toHaveValue("Mine: keeps two ledgers.");
      await page.getByRole("button", { name: "Use the new version", exact: true }).click();
      await expect(description).toHaveValue("Theirs.");
    } finally {
      await request.delete(url + "/" + id);
    }
  });
}

for (const kind of ["characters", "personas"] as const) {
  test(kind + " editor saves Other names under Name in Metadata", async ({ page, request }, testInfo) => {
    const character = kind === "characters";
    const name = (character ? "Lois Vale " : "Clark Vale ") + testInfo.project.name;
    const url = character ? "/api/characters" : "/api/characters/personas";
    const res = await request.post(url, {
      data: character ? { data: { name, extensions: { nameColor: "#3b82f6" } } } : { name, nameColor: "#3b82f6" },
    });
    expect(res.ok(), await res.text()).toBeTruthy();
    const { id } = await res.json();
    const path = url + "/" + id;
    const savedAliases = async () => {
      const row = await (await request.get(path)).json();
      if (!character) return row.nameAliases ?? [];
      const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      return data.extensions?.nameAliases ?? [];
    };
    try {
      await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
      await page.route("**/api/app-settings/ui", (route) =>
        route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
      );
      await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
      const open = async () => {
        await page.goto("/");
        await clickTopbarPanel(page, kind);
        await page.getByText(name, { exact: true }).first().click();
        await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
      };
      const save = page.locator(".mari-editor-header .mari-editor-action--save");
      await open();
      // One field, in Metadata, right after Name (the Colors tab no longer has one).
      const field = page.locator('[data-card-field="other-names"]');
      await expect(field).toHaveCount(1);
      expect(
        await field.evaluate((element) => {
          const previous = element.parentElement?.previousElementSibling;
          return previous?.getAttribute("data-mari-field") ?? null;
        }),
      ).toBe("name");
      const input = field.getByRole("textbox", { name: "Other names" });
      await input.fill("Kal-El, Mr. Kent, kal-el");
      await input.press("Enter");
      await expect(field.getByRole("button", { name: /^Remove / })).toHaveCount(2);
      await expect(field.getByText("Kal-El", { exact: true })).toHaveCSS("color", "rgb(59, 130, 246)");
      await field.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath("other-names.png"), animations: "disabled" });
      await save.click();
      await expect.poll(savedAliases).toEqual(["Kal-El", "Mr. Kent"]);
      await open();
      await expect(field.getByText("Mr. Kent", { exact: true })).toBeVisible();
      await field.getByRole("button", { name: "Remove Kal-El" }).click();
      await save.click();
      await expect.poll(savedAliases).toEqual(["Mr. Kent"]);
    } finally {
      await request.delete(path);
    }
  });
}

for (const kind of ["characters", "personas"] as const) {
  test(
    kind + " editor's Tags and Other names fields have 16px text on a touch screen",
    async ({ page, request }, testInfo) => {
      // iOS zooms into a focused field whose text is under 16px (#11299).
      const character = kind === "characters";
      const name = (character ? "Ivy Moss " : "Fern Moss ") + testInfo.project.name;
      const url = character ? "/api/characters" : "/api/characters/personas";
      const card = { name, tags: ["Fantasy", "Knight"] };
      const res = await request.post(url, { data: character ? { data: card } : card });
      expect(res.ok(), await res.text()).toBeTruthy();
      const { id } = await res.json();
      try {
        await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
        await page.route("**/api/app-settings/ui", (route) =>
          route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
        );
        await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
        await page.goto("/");
        await clickTopbarPanel(page, kind);
        await page.getByText(name, { exact: true }).first().click();
        await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
        const tags = page.getByRole("combobox", { name: "Tags", exact: true });
        const otherNames = page
          .locator('[data-card-field="other-names"]')
          .getByRole("textbox", { name: "Other names" });
        await expect(page.locator('[data-mari-field="tags"]').getByText("Knight", { exact: true })).toBeVisible();
        const touch = testInfo.project.name.startsWith("mobile-");
        // The default Font Size, then the smallest, whose root is 12px.
        for (const fontSize of [17, 12]) {
          await page.evaluate(async (size) => {
            const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
            useUIStore.getState().setFontSize(size);
          }, fontSize);
          for (const field of [tags, otherNames]) {
            await expect
              .poll(() =>
                field.evaluate((element) => ({
                  coarse: matchMedia("(pointer: coarse)").matches,
                  root: parseFloat(getComputedStyle(document.documentElement).fontSize),
                  text: parseFloat(getComputedStyle(element).fontSize),
                })),
              )
              .toEqual({
                coarse: touch,
                root: fontSize,
                // Every other text field's size on a touch screen; with a mouse the chip box keeps its smaller text.
                text: touch ? Math.max(fontSize, 16) : fontSize * 0.8125,
              });
          }
        }
      } finally {
        await request.delete(url + "/" + id);
      }
    },
  );
}

for (const kind of ["characters", "personas"] as const) {
  test(
    kind + " editor gives Colors" + (kind === "characters" ? " and Voice" : "") + " their own tabs",
    async ({ page, request }, testInfo) => {
      const character = kind === "characters";
      const name = (character ? "Wren Vale " : "Ash Vale ") + testInfo.project.name;
      const url = character ? "/api/characters" : "/api/characters/personas";
      const res = await request.post(url, { data: character ? { data: { name } } : { name } });
      expect(res.ok(), await res.text()).toBeTruthy();
      const { id } = await res.json();
      try {
        await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
        await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
        const content = page.locator(".mari-editor-content");
        // A tab id from a saved link or Prof. Mari lands on its own section.
        for (const tab of character ? ["voice", "colors"] : ["colors"]) {
          await page.goto("/");
          await page.evaluate(
            async ({ character, id, tab }) => {
              const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
              const state = useUIStore.getState();
              (character ? state.openCharacterDetail : state.openPersonaDetail)(id, { initialTab: tab });
            },
            { character, id, tab },
          );
          await expect(content.locator(`[data-editor-section="${tab}"]`)).toBeVisible();
        }
        // Opening the card that is already open on another section moves there, without a reload.
        await page.evaluate(
          async ({ character, id }) => {
            const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
            const state = useUIStore.getState();
            (character ? state.openCharacterDetail : state.openPersonaDetail)(id, { initialTab: "appearance" });
          },
          { character, id },
        );
        await expect(content.locator('[data-editor-section="appearance"]')).toBeVisible();
        await page.evaluate(
          async ({ character, id }) => {
            const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
            const state = useUIStore.getState();
            (character ? state.openCharacterDetail : state.openPersonaDetail)(id, { initialTab: "colors" });
          },
          { character, id },
        );
        const colors = content.locator('[data-editor-section="colors"]');
        await expect(colors).toBeVisible();
        await expect(colors.locator("[data-roleplay-color-preview]")).toBeVisible();
        // The appearance text no longer carries the colors with it.
        await openEditorSection(page, "Appearance");
        await expect(content.locator('[data-editor-section="appearance"]')).toBeVisible();
        await expect(content.locator('[data-editor-section="colors"]')).toBeHidden();
        await expect(content.locator('[data-editor-subsection="colors"]')).toHaveCount(0);
        if (character) {
          await openEditorSection(page, "Voice");
          await expect(content.locator('[data-editor-section="voice"]')).toBeVisible();
          await openEditorSection(page, "Conversation");
          await expect(page.locator('[data-component="ConvoProfileFields"]')).toBeVisible();
          await expect(content.locator('[data-editor-subsection="voice"]')).toHaveCount(0);
        }
      } finally {
        await request.delete(url + "/" + id);
      }
    },
  );
}

for (const kind of ["characters", "personas"] as const) {
  test(kind + " editor keeps a pool's value while its maximum is retyped", async ({ page, request }, testInfo) => {
    const character = kind === "characters";
    const name = (character ? "Hale Pike " : "Wren Pike ") + testInfo.project.name;
    const url = character ? "/api/characters" : "/api/characters/personas";
    const res = await request.post(url, { data: character ? { data: { name } } : { name } });
    expect(res.ok(), await res.text()).toBeTruthy();
    const { id } = await res.json();
    const path = "/api/characters/" + id;
    const rpgStats = {
      enabled: true,
      attributes: [],
      hp: { value: 80, max: 100 },
      pools: [{ name: "HP", value: 80, max: 100, color: "#ef4444" }],
    };
    const seeded = await request.patch(path, { data: { data: { extensions: { rpgStats } } } });
    expect(seeded.ok(), await seeded.text()).toBeTruthy();
    const savedPool = async () => {
      const row = await (await request.get(path)).json();
      const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      const pool = data.extensions?.rpgStats?.pools?.[0];
      return pool ? `${pool.value}/${pool.max}` : null;
    };
    try {
      await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
      await page.route("**/api/app-settings/ui", (route) =>
        route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
      );
      await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
      // The value is the shared draft number field, a text box with a numeric keyboard, since #10746.
      const value = page.getByRole("textbox", { name: "HP value", exact: true });
      const max = page.getByRole("spinbutton", { name: "HP max", exact: true });
      const open = async () => {
        await page.goto("/");
        await clickTopbarPanel(page, kind);
        await page.getByText(name, { exact: true }).first().click();
        await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toHaveValue(name);
        await openEditorSection(page, "Game stats");
        await expect(max).toBeVisible();
      };
      const save = page.locator(".mari-editor-header .mari-editor-action--save");
      await open();
      await expect(value).toHaveValue("80");
      // Clear, then type 200: the field passes through 2 and 20, and the value stays 80.
      await max.fill("");
      await expect(max).toHaveValue("");
      await max.pressSequentially("200");
      await expect(max).toHaveValue("200");
      await expect(value).toHaveValue("80");
      await save.click();
      await expect.poll(savedPool).toBe("80/200");
      await open();
      await expect(value).toHaveValue("80");
      await expect(max).toHaveValue("200");
      // A lower maximum clamps the value.
      await max.click();
      await max.press("ControlOrMeta+a");
      await max.pressSequentially("50");
      await expect(value).toHaveValue("50");
      await save.click();
      await expect.poll(savedPool).toBe("50/50");
      await open();
      await expect(value).toHaveValue("50");
      await expect(max).toHaveValue("50");
      // A value typed above the maximum stops at it once the field commits (#10746 keeps the draft until then).
      await value.fill("90");
      await value.press("Enter");
      await expect(value).toHaveValue("50");
    } finally {
      await request.delete(url + "/" + id);
    }
  });
}
