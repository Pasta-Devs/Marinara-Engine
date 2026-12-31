import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string;
};

test("the Personas panel loads its next page on scroll, without a button @desktop-only", async ({ page, request }) => {
  const ids: string[] = [];
  try {
    // One more than a page (100).
    for (let index = 1; index <= 101; index++) {
      const saved = await request.post("/api/characters/personas", {
        data: { name: `Paging persona ${String(index).padStart(3, "0")}`, description: "Paging proof" },
      });
      expect(saved.ok()).toBeTruthy();
      ids.push(((await saved.json()) as { id: string }).id);
    }
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: true, rightPanel: "personas" });
    await page.addInitScript((seen) => localStorage.setItem("marinara:whats-new:seen-version", seen), version);
    const nextPage = page.waitForResponse((response) => /personas.*offset=100/.test(response.url()));
    await page.goto("/");
    const rows = page.getByText(/^Paging persona \d{3}$/);
    await expect(rows.first()).toBeVisible();
    await expect(page.getByRole("button", { name: /^Load more/ })).toHaveCount(0);
    // Scroll the panel to its end until the next page is asked for.
    await expect(async () => {
      await rows.last().scrollIntoViewIfNeeded();
      await expect(page.getByText("Paging persona 101", { exact: true })).toBeAttached({ timeout: 500 });
    }).toPass();
    expect((await nextPage).ok()).toBeTruthy();
  } finally {
    for (const id of ids) await request.delete(`/api/characters/personas/${id}`);
  }
});
