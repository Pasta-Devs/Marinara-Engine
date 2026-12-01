import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

// #10009: negative image tags sit under the Appearance card's image tags and share its checkmark.
const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;
type Owner = "character" | "persona";

function endpoint(owner: Owner, id?: string) {
  return `/api/characters${owner === "persona" ? "/personas" : ""}${id ? `/${id}` : ""}`;
}
async function createEntity(request: APIRequestContext, owner: Owner, name: string) {
  const response = await request.post(endpoint(owner), {
    data: owner === "character" ? { data: { name, extensions: { appearance: "Long dark hair." } } } : { name },
  });
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}
/** The stored negative tags and checkmark, wherever the owner keeps them. */
async function stored(request: APIRequestContext, owner: Owner, id: string) {
  const response = await request.get(endpoint(owner, id));
  expect(response.ok(), await response.text()).toBeTruthy();
  const entity = (await response.json()) as Record<string, unknown>;
  const data =
    owner === "persona"
      ? entity
      : typeof entity.data === "string"
        ? (JSON.parse(entity.data) as Record<string, unknown>)
        : (entity.data as Record<string, unknown>);
  const source = owner === "persona" ? data : ((data.extensions ?? {}) as Record<string, unknown>);
  return {
    name: String(data.name),
    negative: String(source.imageNegativeTags ?? ""),
    enabled: source.imageAppearanceEnabled === true || source.imageAppearanceEnabled === "true",
  };
}
async function openCard(page: Page, owner: Owner, id: string) {
  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    appAccentPulseMode: false,
  });
  await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), APP_VERSION);
  await page.goto("/");
  await page.evaluate(
    async ({ owner, id }) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      if (owner === "character") useUIStore.getState().openCharacterDetail(id);
      else useUIStore.getState().openPersonaDetail(id);
    },
    { owner, id },
  );
  const editor = page.locator(".mari-editor-shell");
  const saved = await stored(page.request, owner, id);
  await expect(
    editor.getByPlaceholder(owner === "character" ? "Character name" : "Persona name", { exact: true }).first(),
  ).toHaveValue(saved.name);
  const compact = editor.getByRole("button", { name: "Editor sections", exact: true });
  const navigation = editor.getByRole("navigation", { name: "Editor sections", exact: true });
  await expect.poll(async () => (await compact.isVisible()) || (await navigation.isVisible())).toBe(true);
  if (await compact.isVisible()) {
    await compact.click();
    await editor
      .getByRole("menu", { name: "Editor sections", exact: true })
      .getByRole("menuitemradio", { name: "Card", exact: true })
      .click();
  } else await navigation.getByRole("button", { name: "Card", exact: true }).click();
  const appearance = editor.locator(`#${owner}-card-appearance`);
  await appearance.scrollIntoViewIfNeeded();
  return { editor, appearance };
}
async function capture(page: Page, info: TestInfo, section: Locator, name: string) {
  await page.mouse.move(0, 0);
  const path = info.outputPath(`${name}.png`);
  await section.screenshot({ path });
  await info.attach(name, { path, contentType: "image/png" });
}

for (const owner of ["character", "persona"] as const) {
  test(`${owner} negative image tags tick the checkmark, light the tab and persist`, async ({ page, request }, info) => {
    const id = await createEntity(request, owner, `Negative ${owner} ${info.testId}`);
    try {
      const { editor, appearance } = await openCard(page, owner, id);
      const tabs = appearance.getByRole("tablist", { name: "Appearance versions" });
      await tabs.getByRole("tab", { name: /Image tags/ }).click();
      const checkmark = appearance.getByRole("checkbox", { name: "Use for image prompts" });
      await expect(checkmark).not.toBeChecked();
      await expect(appearance.getByLabel("In use")).toHaveCount(0);

      const negative = appearance.getByRole("textbox", { name: "Negative tags", exact: true });
      await negative.fill("bangs, blunt bangs");
      // Empty tags and negatives: typing a negative ticks the box, or it would silently do nothing.
      await expect(checkmark).toBeChecked();
      await expect(appearance.getByLabel("In use")).toHaveCount(1);
      await expect(appearance.getByText("NovelAI applies them to this character alone")).toBeVisible();
      await capture(page, info, appearance, `${owner}-image-tags-tab`);

      // Prose still feeds image prompts while the tags are empty; the hint says the negatives come along.
      await tabs.getByRole("tab", { name: "Prose", exact: true }).click();
      await expect(appearance.getByText("Image prompts also get the negative tags")).toBeVisible();
      await capture(page, info, appearance, `${owner}-prose-tab`);

      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await expect.poll(async () => (await stored(request, owner, id)).negative).toBe("bangs, blunt bangs");
      expect((await stored(request, owner, id)).enabled).toBe(true);

      // Unticked tags stay put but greyed, and the dot goes out.
      await tabs.getByRole("tab", { name: /Image tags/ }).click();
      await checkmark.uncheck();
      await expect(appearance.getByLabel("In use")).toHaveCount(0);
      await expect(negative).toHaveValue("bangs, blunt bangs");
    } finally {
      await request.delete(endpoint(owner, id));
    }
  });
}
