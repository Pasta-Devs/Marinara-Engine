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
    // The last one is stored but left out of the order, so it is never sent. Adding a section must not bring it back.
    // It comes from a preset file, because a reorder keeps the sections its list leaves out (#11385).
    const imported = await request.post("/api/import/marinara", {
      data: {
        type: "marinara_preset",
        version: 1,
        exportedAt: new Date().toISOString(),
        data: {
          preset: { name: `Older ${info.project.name}-${Date.now().toString(36)}`, sectionOrder: sections },
          sections: [...sections, "persona"].map((type) => ({
            id: type,
            identifier: type,
            name: type,
            content: "",
            role: "system",
            enabled: true,
            isMarker: true,
            markerConfig: { type },
          })),
        },
      },
    });
    expect(imported.ok(), await imported.text()).toBeTruthy();
    const preset = (await imported.json()) as { id: string };
    const readTypes = async () => {
      const full = (await (await request.get(`/api/prompts/${preset.id}/full`)).json()) as {
        preset: { sectionOrder: string | string[] };
        sections: Array<{ id: string; markerConfig: string | { type: string } }>;
      };
      const order = full.preset.sectionOrder;
      const types = new Map<string, string>(
        full.sections.map(({ id, markerConfig }) => [
          id,
          (typeof markerConfig === "string" ? JSON.parse(markerConfig) : markerConfig).type,
        ]),
      );
      return {
        stored: [...types.values()],
        order: (typeof order === "string" ? (JSON.parse(order) as string[]) : order).map((id) => types.get(id)),
      };
    };
    try {
      const before = await readTypes();
      expect(before.order).toEqual(sections);
      expect(before.stored).toContain("persona");
      await openPreset(page, preset.id);
      await page.locator(".mari-editor-toolbar").getByRole("button", { name: "Add Section", exact: true }).click();
      const row = page.locator('[data-pick-row][title="Older Summaries"]');
      await expect(row).toContainText("Older summaries that Semantic retrieval finds for each reply");
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("add-section.png") });
      await row.click();

      await expect.poll(async () => (await readTypes()).order).toEqual(expected);
      expect((await readTypes()).stored).toContain("persona");

      const added = page.locator(".mari-editor-shell").getByText("Older Summaries", { exact: true }).first();
      await added.click();
      await expect(page.getByText("Places the older summaries that Semantic retrieval finds")).toBeVisible();
      await page.screenshot({ path: info.outputPath("older-summaries.png") });
    } finally {
      await request.delete(`/api/prompts/${preset.id}`);
    }
  });
}
