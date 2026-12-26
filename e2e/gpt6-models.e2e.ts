import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForModelEditor } from "./connections-panel.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

// GPT-6 Astra, 6.1, 6.2 and 6.3 Astra always reason, so their lightest level is Low and they offer no Off (#9604).
for (const [model, lightest] of [
  ["gpt-6-sol", "Off"],
  ["gpt-6-luna", "Off"],
  ["gpt-6.1-sol", "Low"],
  ["gpt-6.2-sol", "Low"],
  ["gpt-6.2-astra", "Low"],
  ["gpt-6.3-astra", "Low"],
] as const) {
  test(`${model} selection and reasoning ${lightest}/Maximum persist`, async ({ page, request }, info) => {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      theme: info.project.name === "desktop-chromium" ? "light" : "dark",
    });
    await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
    const created = await request.post("/api/connections", {
      // A chat Model is created without a model id; the editor picks it.
      data: { name: `${model} fixture`, provider: "openai" },
    });
    expect(created.ok()).toBeTruthy();
    const { id } = await created.json();
    const open = async () => {
      await page.evaluate(async (id) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().openConnectionDetail(id);
      }, id);
      await waitForModelEditor(page);
      await expect(page.getByPlaceholder("Model name", { exact: true })).toHaveValue(`${model} fixture`);
    };
    try {
      await page.goto("/");
      await open();
      await page.getByRole("searchbox", { name: "Search models or type a model ID", exact: true }).fill(model);
      await page.screenshot({ path: info.outputPath("model-picker.png"), animations: "disabled" });
      const choice = page.locator(`[data-model-section="all"] [data-model-id="${model}"] [data-model-option]`);
      await expect(choice).toHaveCount(1);
      await expect(choice).toContainText("1.1m context");
      await expect(choice).toContainText("128k max output");
      await choice.click();
      const defaults = page.getByRole("switch", { name: "Use custom defaults for this model", exact: true });
      await defaults.scrollIntoViewIfNeeded();
      await defaults.press("Space");
      await expect(defaults).toBeChecked();
      const reasoning = page.getByText("Reasoning Effort", { exact: true }).locator("../../..");
      const lowest = reasoning.getByRole("button", { name: lightest, exact: true });
      const maximum = reasoning.getByRole("button", { name: "Max", exact: true });
      if (lightest === "Low") await expect(reasoning.getByRole("button", { name: "Off", exact: true })).toHaveCount(0);
      for (const [button, effort] of [
        [lowest, lightest === "Off" ? null : "low"],
        [maximum, "maximum"],
      ] as const) {
        await button.click();
        await expect(button).toHaveAttribute("aria-pressed", "true");
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await expect
          .poll(async () => {
            const row = await (await request.get(`/api/connections/${id}`)).json();
            return {
              model: row.model,
              maxContext: row.maxContext,
              effort: JSON.parse(row.defaultParameters)?.reasoningEffort,
            };
          })
          .toEqual({ model, maxContext: 1_050_000, effort });
        await page.reload();
        await open();
        await expect(button).toHaveAttribute("aria-pressed", "true");
      }
      await maximum.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("reasoning-saved.png"), animations: "disabled" });
    } finally {
      await page.close();
      await request.delete(`/api/connections/${id}`);
    }
  });
}
