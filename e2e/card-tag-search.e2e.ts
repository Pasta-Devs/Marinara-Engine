import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolateSyncedUISettings, prepareApp, seedUIState } from "./ui-state-fixture.js";
import { clickTopbarPanel } from "./topbar-navigation.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test("AND tags work in character and persona sidebars and libraries without extra controls", async ({
  page,
  request,
}, info) => {
  const prefix = `Tag search ${info.testId}`;
  const created: string[] = [];
  try {
    for (const kind of ["characters", "personas"] as const) {
      const endpoint = `/api/characters${kind === "personas" ? "/personas" : ""}`;
      for (const [suffix, tags] of [
        ["Both", ["male", "genshin", "Modern AU"]],
        ["One", ["male", "romance"]],
        ["Female", ["female", "genshin"]],
      ] as const) {
        const card = { name: `${prefix} ${kind} ${suffix}`, tags };
        const response = await request.post(endpoint, { data: kind === "characters" ? { data: card } : card });
        expect(response.ok(), await response.text()).toBeTruthy();
        created.push(`${endpoint}/${((await response.json()) as { id: string }).id}`);
      }
    }
    await isolateSyncedUISettings(page);
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
    await page.goto("/");
    for (const kind of ["characters", "personas"] as const) {
      if (kind === "personas") await page.goto("/");
      await clickTopbarPanel(page, kind);
      const name = `${prefix} ${kind} Both`;
      const search = page.getByPlaceholder(`Search ${kind}/tags`, { exact: true });
      await search.fill("male genshin");
      await expect(page.getByText(name, { exact: true })).toBeVisible();
      await expect(page.getByText(`${prefix} ${kind} One`, { exact: true })).toHaveCount(0);
      await expect(page.getByText(`${prefix} ${kind} Female`, { exact: true })).toHaveCount(0);
      await page.screenshot({ path: info.outputPath(`${kind}-sidebar-and.png`) });
      await search.fill("male genshin -tag:male");
      await expect(page.getByText(name, { exact: true })).toHaveCount(0);
      await search.fill(name);
      await expect(page.getByText(name, { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Open Library", exact: true }).click();
      const library = page.locator('[data-component="CharacterLibraryView"]');
      const librarySearch = library.getByPlaceholder(`Search ${kind}`, { exact: true });
      await librarySearch.fill('male "Modern AU"');
      await expect(library.getByRole("button").filter({ hasText: name }).first()).toBeVisible();
      await expect(library.getByText(`${prefix} ${kind} One`, { exact: true })).toHaveCount(0);
      await librarySearch.fill("male,genshin");
      await expect(library.getByRole("button").filter({ hasText: name }).first()).toBeVisible();
      await librarySearch.fill("male，genshin");
      await expect(library.getByRole("button").filter({ hasText: name }).first()).toBeVisible();
      await librarySearch.fill("male ＂Modern AU＂");
      await expect(library.getByRole("button").filter({ hasText: name }).first()).toBeVisible();
      await page.screenshot({ path: info.outputPath(`${kind}-library-and.png`) });
    }
  } finally {
    for (const endpoint of created) await request.delete(endpoint);
  }
});

// The Tags dropdown's delete reaches every character, one in a closed folder too, and never fails silently.
test("the Characters sidebar removes a tag from every character, or says why not @desktop-only", async ({
  page,
  request,
}, info) => {
  const name = `Remove tag ${info.testId}`;
  const [tag, kept, phantom] = [`Drop ${info.testId}`, `Keep ${info.testId}`, `Gone ${info.testId}`];
  const ids: string[] = [];
  let folder = "";
  const tagsOf = async (id: string) => {
    const card = (await (await request.get(`/api/characters/${id}`)).json()) as { data: string };
    return (JSON.parse(card.data) as { tags: string[] }).tags;
  };
  try {
    for (const [suffix, tags] of [
      ["Loose", [tag, kept]],
      ["Filed", [kept, tag]],
      ["Other", [kept]],
    ] as const) {
      const response = await request.post("/api/characters", { data: { data: { name: `${name} ${suffix}`, tags } } });
      expect(response.ok(), await response.text()).toBeTruthy();
      ids.push(((await response.json()) as { id: string }).id);
    }
    const group = await request.post("/api/characters/groups", { data: { name, characterIds: [ids[1]] } });
    expect(group.ok(), await group.text()).toBeTruthy();
    folder = ((await group.json()) as { id: string }).id;

    await prepareApp(page);
    await page.goto("/");
    await clickTopbarPanel(page, "characters");
    await expect(page.getByText(`${name} Loose`, { exact: true })).toBeVisible();
    await expect(page.getByText(`${name} Filed`, { exact: true })).toHaveCount(0);
    const deleteButton = (value: string) => page.getByRole("button", { name: `Delete tag "${value}"`, exact: true });
    const toast = (text: string) => page.locator("[data-sonner-toast]").filter({ hasText: text });
    const trigger = page.locator("[data-character-tag-filter-trigger]");
    // Confirming closes the Tags dropdown, so each check opens it again.
    const openTags = async () => {
      if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
    };
    const removeTag = async (value: string) => {
      await openTags();
      await deleteButton(value).click();
      await page
        .getByRole("dialog")
        .filter({ hasText: `Remove tag "${value}" from all characters?` })
        .getByRole("button", { name: "Remove", exact: true })
        .click();
    };

    await removeTag(tag);
    await expect.poll(() => Promise.all(ids.map(tagsOf))).toEqual([[kept], [kept], [kept]]);
    await openTags();
    await expect(deleteButton(kept)).toBeVisible();
    await expect(deleteButton(tag)).toHaveCount(0);

    // A card that could not change: the person is told, and the tag stays listed.
    await page.route("**/api/characters/bulk-tags", (route) =>
      route.fulfill({ json: { updatedIds: [ids[0]], unchangedIds: [], failedIds: [ids[1]] } }),
    );
    await removeTag(kept);
    await expect(toast("Failed to remove tag from some characters")).toBeVisible();
    await openTags();
    await expect(deleteButton(kept)).toBeVisible();
    await page.unroute("**/api/characters/bulk-tags");

    // A listed tag that no card carries (a stale list) is said too, not passed over.
    await page.route("**/api/characters/catalog/tags", async (route) =>
      route.fulfill({ json: [...((await (await route.fetch()).json()) as string[]), phantom] }),
    );
    await page.reload();
    await clickTopbarPanel(page, "characters");
    await removeTag(phantom);
    await expect(toast(`No character has the tag "${phantom}".`)).toBeVisible();
    expect(await Promise.all(ids.map(tagsOf))).toEqual([[kept], [kept], [kept]]);
  } finally {
    if (folder) await request.delete(`/api/characters/groups/${folder}`);
    for (const id of ids) await request.delete(`/api/characters/${id}`);
  }
});
