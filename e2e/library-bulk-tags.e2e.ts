import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

/**
 * The Library's selection bar has Tags: every tag the page uses, each a toggle for the selected items. Picking a tag
 * that only some of them have puts it on the rest; picking it again, now that all have it, takes it off all of them.
 * An item that can't be saved is counted in the one summary, without a message of its own.
 */

async function openLibrary(page: Page) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: true, theme: "dark" });
  await page.addInitScript((v) => {
    localStorage.setItem("marinara:whats-new:seen-version", v);
  }, version);
}

test.describe("Library bulk tags", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop-chromium", "The computer layout's selection bar");
  });

  test("Tags puts a tag on the selected lorebooks without it, then takes it off all of them", async ({
    page,
    request,
  }) => {
    const tag = `bulk-${Date.now()}`;
    const make = async (name: string, tags: string[]) => {
      const response = await request.post("/api/lorebooks", { data: { name, tags } });
      expect(response.ok()).toBeTruthy();
      return ((await response.json()) as { id: string }).id;
    };
    const ids = [await make(`${tag} one`, [tag]), await make(`${tag} two`, [])];
    const tagsOf = async () =>
      Promise.all(
        ids.map(async (id) => ((await (await request.get(`/api/lorebooks/${id}`)).json()) as { tags: string[] }).tags),
      );
    try {
      await openLibrary(page);
      await page.goto("/");
      await page.locator('[data-tour="library-switch"]').filter({ visible: true }).dispatchEvent("click");
      await page
        .locator('[data-tour="library-nav"]')
        .filter({ visible: true })
        .getByText("Lorebooks", { exact: true })
        .click();
      await page.getByPlaceholder("Search lorebooks").fill(tag);
      await page.getByRole("button", { name: "Select", exact: true }).first().click();
      const bar = page.getByRole("toolbar", { name: "Selected items" });
      await bar.getByRole("button", { name: "Select all" }).click();
      await expect(bar).toContainText("2 selected");

      await bar.getByRole("button", { name: "Tags" }).click();
      await page.getByRole("menuitem", { name: `#${tag}` }).click();
      await expect.poll(tagsOf).toEqual([[tag], [tag]]);

      await bar.getByRole("button", { name: "Tags" }).click();
      await page.getByRole("menuitem", { name: `#${tag}` }).click();
      await expect.poll(tagsOf).toEqual([[], []]);
    } finally {
      for (const id of ids) await request.delete(`/api/lorebooks/${id}`).catch(() => undefined);
    }
  });
  test("A preset that can't be tagged is counted in the summary, without a message of its own", async ({
    page,
    request,
  }) => {
    const tag = `bulk-${Date.now()}`;
    const make = async (name: string, tags: string[]) => {
      const response = await request.post("/api/prompts", { data: { name, tags } });
      expect(response.ok()).toBeTruthy();
      return ((await response.json()) as { id: string }).id;
    };
    const ids = [await make(`${tag} one`, [tag]), await make(`${tag} two`, []), await make(`${tag} three`, [])];
    try {
      await openLibrary(page);
      await page.route(`**/api/prompts/${ids[2]}`, (route) =>
        route.request().method() === "PATCH"
          ? route.fulfill({ status: 500, json: { error: "Preset store unavailable" } })
          : route.fallback(),
      );
      await page.goto("/");
      await page.locator('[data-tour="library-switch"]').filter({ visible: true }).dispatchEvent("click");
      await page
        .locator('[data-tour="library-nav"]')
        .filter({ visible: true })
        .getByText("Presets", { exact: true })
        .click();
      await page.getByPlaceholder("Search presets").fill(tag);
      await page.getByRole("button", { name: "Select", exact: true }).first().click();
      const bar = page.getByRole("toolbar", { name: "Selected items" });
      await bar.getByRole("button", { name: "Select all" }).click();
      await expect(bar).toContainText("3 selected");

      await bar.getByRole("button", { name: "Tags" }).click();
      await page.getByRole("menuitem", { name: `#${tag}` }).click();
      const toasts = page.locator("[data-sonner-toast]");
      await expect(toasts.filter({ hasText: `Added #${tag} to 1` })).toHaveCount(1);
      await expect(toasts.filter({ hasText: "Couldn't change the tags on 1" })).toHaveCount(1);
      // Read once, not retried: the failed save's own error, shown before the summary, would be a third.
      expect(await toasts.count()).toBe(2);
    } finally {
      for (const id of ids) await request.delete(`/api/prompts/${id}`).catch(() => undefined);
    }
  });
});
