import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  COMFYUI_SAMPLER_OPTIONS,
  COMFYUI_SCHEDULER_OPTIONS,
} from "../packages/shared/src/constants/image-generation-defaults.js";
import { waitForModelEditor } from "./connections-panel.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

const LORAS = [
  { id: "style.safetensors", name: "style.safetensors" },
  { id: "detail.safetensors", name: "detail.safetensors" },
];

/** Opens a field's full list with its chevron and picks `row` from it. */
async function pickFromAll(page: Page, showAll: Locator, title: string, rows: number, row: string) {
  await showAll.click();
  const picker = page.getByRole("dialog", { name: title, exact: true });
  await expect(picker).toBeVisible();
  // A phone sheet slides up after a frame; press a row once it has landed (see chooseOption in select-field.ts).
  const sheet = picker.locator(".mari-modal-panel");
  if (await sheet.count()) await expect(sheet).toHaveCSS("transform", "none");
  await expect(picker.locator("[data-pick-row]")).toHaveCount(rows);
  await picker
    .locator("[data-pick-row]")
    .filter({ has: page.getByText(row, { exact: true }) })
    .first()
    .click();
  await expect(picker).toHaveCount(0);
}

// #10082: a datalist only offers the options matching its field's text, so the filled-in Sampler, Scheduler and
// LoRA fields offered nothing else until they were cleared. Their chevron now lists every option.
test("filled-in ComfyUI Sampler, Scheduler and LoRA fields list every option", async ({ page, request }, info) => {
  const connection = await (
    await request.post("/api/connections", {
      data: {
        name: "ComfyUI choice fields fixture",
        provider: "image_generation",
        imageGenerationSource: "comfyui",
        imageService: "comfyui",
        baseUrl: "http://127.0.0.1:9",
        model: "checkpoint.safetensors",
      },
    })
  ).json();
  try {
    await page.route("**/api/connections/*/models*", (route) =>
      route.fulfill({ json: { models: [{ id: "checkpoint.safetensors", name: "checkpoint" }], loras: LORAS } }),
    );
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      theme: info.project.name === "desktop-chromium" ? "light" : "dark",
    });
    await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), version);
    await page.goto("/");
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openConnectionDetail(id);
    }, connection.id);
    await waitForModelEditor(page);
    const editor = page.locator(".mari-editor-shell");
    await editor.getByRole("button", { name: /ComfyUI generation setup/ }).click();

    const sampler = editor.getByLabel("Sampler", { exact: true });
    await expect(sampler).toHaveValue("euler_ancestral");
    const showAllSamplers = editor.getByRole("button", { name: "Show all options for Sampler", exact: true });
    // #10089: a Tab that an input method uses to pick a candidate stays with it, so focus stays in the search box.
    // Such a key comes marked isComposing, or only with keyCode 229, as WebKit sends it.
    await showAllSamplers.click();
    const samplers = page.getByRole("dialog", { name: "Sampler", exact: true });
    const samplerSearch = samplers.getByRole("searchbox");
    await expect(samplerSearch).toBeVisible();
    const imeTabs = await samplerSearch.evaluate((input) =>
      [true, false].map((isComposing) => {
        input.focus();
        const event = new KeyboardEvent("keydown", { key: "Tab", isComposing, bubbles: true, cancelable: true });
        if (!isComposing) Object.defineProperty(event, "keyCode", { value: 229 });
        const taken = !input.dispatchEvent(event);
        return { taken, focusStayed: document.activeElement === input };
      }),
    );
    expect(imeTabs).toEqual([
      { taken: false, focusStayed: true },
      { taken: false, focusStayed: true },
    ]);
    await page.keyboard.press("Escape");
    await expect(samplers).toHaveCount(0);
    await pickFromAll(page, showAllSamplers, "Sampler", COMFYUI_SAMPLER_OPTIONS.length, "DPM++ 2M");
    await expect(sampler).toHaveValue("dpmpp_2m");

    // The chevron follows its field in the tab order and opens from the keyboard.
    const scheduler = editor.getByLabel("Scheduler", { exact: true });
    await expect(scheduler).toHaveValue("normal");
    const showAllSchedulers = editor.getByRole("button", { name: "Show all options for Scheduler", exact: true });
    await scheduler.focus();
    // WebKit on macOS visits buttons with Option+Tab.
    const tab = info.project.name === "mobile-webkit" ? "Alt+Tab" : "Tab";
    await page.keyboard.press(tab);
    await expect(showAllSchedulers).toBeFocused();
    await page.keyboard.press("Enter");
    const schedulers = page.getByRole("dialog", { name: "Scheduler", exact: true });
    await expect(schedulers).toBeVisible();
    // #10089: Tab and Shift+Tab go round the picker's own controls instead of leaving for the page behind it. The
    // picker moves focus itself, so plain Tab from the list reaches the rows on WebKit too, whose own Tab skips buttons.
    const schedulerList = schedulers.getByRole("listbox", { name: "Scheduler", exact: true });
    const schedulerRows = schedulers.locator("[data-pick-row]");
    await expect(schedulerList).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(schedulerRows.first()).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(schedulerList).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(schedulerRows.last()).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(schedulerList).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(schedulers).toHaveCount(0);
    await expect(showAllSchedulers).toBeFocused();
    await pickFromAll(page, showAllSchedulers, "Scheduler", COMFYUI_SCHEDULER_OPTIONS.length, "Karras");
    await expect(scheduler).toHaveValue("karras");

    const firstLora = editor.getByLabel("LoRA 1", { exact: true });
    await firstLora.fill("style.safetensors");
    await pickFromAll(
      page,
      editor.getByRole("button", { name: "Show all options for LoRA 1", exact: true }),
      "LoRA 1",
      LORAS.length,
      "detail.safetensors",
    );
    await expect(firstLora).toHaveValue("detail.safetensors");
    // A name the list doesn't have can still be typed.
    await editor.getByLabel("LoRA 2", { exact: true }).fill("custom.safetensors");

    await editor.getByRole("button", { name: "Save", exact: true }).click();
    const profile = async () => {
      const row = await (await request.get(`/api/connections/${connection.id}`)).json();
      return JSON.parse(row.defaultParameters ?? "{}").imageGeneration?.comfyui;
    };
    await expect.poll(async () => (await profile())?.sampler).toBe("dpmpp_2m");
    const saved = await profile();
    expect(saved.scheduler).toBe("karras");
    expect(saved.loras.map((lora: { model: string }) => lora.model)).toEqual([
      "detail.safetensors",
      "custom.safetensors",
    ]);
  } finally {
    await page.close();
    await request.delete(`/api/connections/${connection.id}`);
  }
});
