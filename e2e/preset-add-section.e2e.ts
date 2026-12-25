import { expect, test, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { openEditorSection } from "./editor-sections.js";
import { prepareApp } from "./ui-state-fixture.js";

// Add Section opens the shared picker: sections grouped by what they insert, searchable, a sheet on phones (#11148).

type SavedSection = { name: string; isMarker: string; markerConfig: string | { type: string } | null };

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

test("Add Section groups, searches and adds preset sections", async ({ page, request }, info) => {
  const suffix = `${info.project.name}-${Date.now().toString(36)}`;
  await prepareApp(page, { ui: { theme: info.project.name.includes("mobile") ? "light" : "dark" } });
  const preset = (await (
    await request.post("/api/prompts", { data: { name: `Add Section ${suffix}`, description: "" } })
  ).json()) as { id: string };
  const agentName = `Tide Tracker ${suffix}`;
  const agentResponse = await request.post("/api/agents", {
    data: {
      type: `custom-tide-${suffix}`,
      name: agentName,
      description: "",
      phase: "pre_generation",
      enabled: true,
      promptTemplate: "Say the tide.",
      settings: { injectAsSection: true },
    },
  });
  expect(agentResponse.ok(), await agentResponse.text()).toBeTruthy();
  const agent = (await agentResponse.json()) as { id: string };
  const savedSections = async () =>
    ((await (await request.get(`/api/prompts/${preset.id}/full`)).json()) as { sections: SavedSection[] }).sections;

  try {
    expect(
      (
        await request.post(`/api/prompts/${preset.id}/sections`, {
          data: {
            identifier: "chat_history",
            name: "Chat History",
            content: "",
            role: "system",
            isMarker: true,
            markerConfig: { type: "chat_history" },
          },
        })
      ).ok(),
    ).toBeTruthy();
    await openPreset(page, preset.id);

    const trigger = page.locator(".mari-editor-toolbar").getByRole("button", { name: "Add Section", exact: true });
    const picker = page.getByRole("dialog", { name: "Add Section", exact: true });
    const row = (title: string) => picker.locator(`[data-pick-row][title="${title}"]`);
    await trigger.click();
    await waitForPickerWindow(picker);

    await expect(picker.locator("[data-pick-row]").first()).toHaveAttribute("title", "Prompt Block");
    const groups = picker.getByRole("group");
    await expect
      .poll(() => groups.evaluateAll((all) => all.map((group) => group.getAttribute("aria-label"))))
      .toEqual(["Characters and persona", "Lorebooks", "Chat history", "Summaries and memory", "Agent Sections"]);
    const rowsIn = (name: string) =>
      picker
        .getByRole("group", { name, exact: true })
        .locator("[data-pick-row]")
        .evaluateAll((rows) => rows.map((element) => element.getAttribute("title")));
    expect(await rowsIn("Lorebooks")).toEqual([
      "Lorebook Marker (All)",
      "Lorebook Marker (Before)",
      "Lorebook Marker (After)",
    ]);
    expect(await rowsIn("Chat history")).toEqual(["Chat History", "Recent History"]);
    expect(await rowsIn("Agent Sections")).toContain(agentName);
    await expect(row("Chat History")).toContainText("In preset");
    await expect(row("Recent History")).not.toContainText("In preset");
    await page.screenshot({ path: info.outputPath("add-section.png") });
    await row("Memory Recall").scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("add-section-groups.png") });

    // The search also reads the hint and the group, and a group without a match goes away with its header.
    const search = picker.locator('input[type="search"]');
    await search.fill("wears");
    await expect(picker.locator("[data-pick-row]")).toHaveCount(1);
    await expect(row("Current Wardrobe")).toBeVisible();
    await expect(groups).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("add-section-search.png") });

    await search.fill("");
    await row("Persona").click();
    await expect(picker).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await waitForPickerWindow(picker);
    await search.fill(agentName);
    await row(agentName).click();
    await trigger.click();
    await waitForPickerWindow(picker);
    await row("Prompt Block").click();
    await expect
      .poll(async () =>
        (await savedSections()).map((section) => {
          const config =
            typeof section.markerConfig === "string" ? JSON.parse(section.markerConfig) : section.markerConfig;
          return [section.name, config?.type ?? null];
        }),
      )
      .toEqual([
        ["Chat History", "chat_history"],
        ["Persona", "persona"],
        [`${agentName} (Agent)`, "agent_data"],
        ["New Section", null],
      ]);
    await trigger.click();
    await expect(row("Persona")).toContainText("In preset");
    await expect(row(agentName)).toContainText("In preset");
  } finally {
    await request.delete(`/api/agents/${agent.id}`);
    await request.delete(`/api/prompts/${preset.id}`);
  }
});
