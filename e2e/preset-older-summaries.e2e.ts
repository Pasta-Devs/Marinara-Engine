import { expect, test, type Page } from "@playwright/test";
import { openEditorSection } from "./editor-sections.js";
import { prepareApp } from "./ui-state-fixture.js";

// Adding Older Summaries places it where it works at once: right before Recent History, else after Chat Summary (#11149).

async function openPreset(page: Page, presetId: string) {
  await page.goto("/");
  await expect(page.locator('[data-component="AppShell"]')).toBeVisible();
  await page.evaluate(async (id) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().openPresetDetail(id);
  }, presetId);
  await expect(page.locator(".mari-editor-shell .mari-editor-title-input")).toBeVisible();
  await openEditorSection(page, "Sections");
}

const cases = [
  {
    name: "before Recent History",
    sections: ["chat_summary", "chat_history", "lorebook", "recent_history"],
    expected: ["chat_summary", "chat_history", "lorebook", "older_summaries", "recent_history"],
  },
  {
    name: "after Chat Summary without Recent History",
    sections: ["chat_summary", "lorebook", "chat_history"],
    expected: ["chat_summary", "older_summaries", "lorebook", "chat_history"],
  },
];

for (const { name, sections, expected } of cases) {
  test(`Older Summaries is added ${name}`, async ({ page, request }, info) => {
    await prepareApp(page, { ui: { theme: info.project.name.includes("mobile") ? "light" : "dark" } });
    const preset = (await (
      await request.post("/api/prompts", {
        data: { name: `Older ${info.project.name}-${Date.now().toString(36)}`, description: "" },
      })
    ).json()) as { id: string };
    try {
      const ids: string[] = [];
      // The last one is stored but left out of the order, so it is never sent. Adding a section must not bring it back.
      for (const type of [...sections, "persona"]) {
        const created = await request.post(`/api/prompts/${preset.id}/sections`, {
          data: {
            identifier: type,
            name: type,
            content: "",
            role: "system",
            isMarker: true,
            markerConfig: { type },
          },
        });
        expect(created.ok(), await created.text()).toBeTruthy();
        ids.push(((await created.json()) as { id: string }).id);
      }
      const reordered = await request.put(`/api/prompts/${preset.id}/sections/reorder`, {
        data: { sectionIds: ids.slice(0, -1) },
      });
      expect(reordered.ok(), await reordered.text()).toBeTruthy();
      await openPreset(page, preset.id);
      await page.locator(".mari-editor-toolbar").getByRole("button", { name: "Add Section", exact: true }).click();
      const row = page.locator('[data-pick-row][title="Older Summaries"]');
      await expect(row).toContainText("Older summaries that Semantic retrieval finds for each reply");
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("add-section.png") });
      await row.click();

      await expect
        .poll(async () => {
          const full = (await (await request.get(`/api/prompts/${preset.id}/full`)).json()) as {
            preset: { sectionOrder: string | string[] };
            sections: Array<{ id: string; markerConfig: string | { type: string } }>;
          };
          const order = full.preset.sectionOrder;
          const types = new Map(
            full.sections.map(({ id, markerConfig }) => [
              id,
              (typeof markerConfig === "string" ? JSON.parse(markerConfig) : markerConfig).type,
            ]),
          );
          return (typeof order === "string" ? (JSON.parse(order) as string[]) : order).map((id) => types.get(id));
        })
        .toEqual(expected);

      const added = page.locator(".mari-editor-shell").getByText("Older Summaries", { exact: true }).first();
      await added.click();
      await expect(page.getByText("Places the older summaries that Semantic retrieval finds")).toBeVisible();
      await page.screenshot({ path: info.outputPath("older-summaries.png") });
    } finally {
      await request.delete(`/api/prompts/${preset.id}`);
    }
  });
}
