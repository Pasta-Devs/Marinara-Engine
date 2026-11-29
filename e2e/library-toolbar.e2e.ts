import { expect, test, type Frame, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

/**
 * Every Library page builds its toolbar with LibraryToolbar, so each control is in the same spot on every page.
 * These checks failed before: Agents and Assets had the sort before List / Gallery, Presets showed its kind filter
 * as pills, a narrow split side lost Characters' full-width search (its rules hung off a filter copy that Characters
 * no longer had) and Assets' List / Gallery switch, and a narrow card squeezed a model's name to "d…".
 */

type Box = { x: number; y: number; width: number; height: number };

async function toolbar(target: Page | Frame) {
  return target.evaluate(() => {
    const bar = [...document.querySelectorAll<HTMLElement>(".ov-gallery__tools:has(> .ov-search)")].find(
      (el) => el.getClientRects().length,
    );
    if (!bar) return null;
    const box = (el: Element | null | undefined): Box | null => {
      if (!el || !el.getClientRects().length) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    return {
      bar: box(bar)!,
      search: box(bar.querySelector(".ov-search")),
      sort: box(bar.querySelector('select[aria-label^="Sort"]')),
      view: box(
        [...bar.querySelectorAll('[role="group"][aria-label="View"]')].find((el) => el.getClientRects().length),
      ),
      pills: bar.querySelectorAll(".ov-pill").length,
    };
  });
}

async function openLibrary(page: Page) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: true, theme: "dark" });
  await page.addInitScript((v) => {
    localStorage.setItem("marinara:whats-new:seen-version", v);
  }, version);
}

test.describe("Library toolbar", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop-chromium", "The computer layout and its split view");
  });

  test("List / Gallery sits just before the sort on every page, and the kind filter is one dropdown", async ({
    page,
  }) => {
    await openLibrary(page);
    await page.goto("/");
    await page.locator('[data-tour="library-switch"]').filter({ visible: true }).dispatchEvent("click");
    const nav = page.locator('[data-tour="library-nav"]').filter({ visible: true });
    for (const section of ["Characters", "Personas", "Lorebooks", "Presets", "Agents", "Assets"]) {
      await nav.getByText(section, { exact: true }).click();
      await expect(
        page.locator("main.mari-main .ov-gallery__tools:has(> .ov-search)").filter({ visible: true }),
      ).toHaveCount(1);
      const found = await toolbar(page);
      expect(found?.view, `${section}: List / Gallery`).toBeTruthy();
      expect(found?.sort, `${section}: sort`).toBeTruthy();
      expect(found!.view!.x, `${section}: List / Gallery before the sort`).toBeLessThan(found!.sort!.x);
      expect(
        Math.abs(found!.view!.y + found!.view!.height / 2 - (found!.sort!.y + found!.sort!.height / 2)),
      ).toBeLessThan(4);
      expect(found!.pills, `${section}: no filter pills`).toBe(0);
    }
  });

  test("a narrow split side keeps a full-width search, with List / Gallery beside the sort", async ({
    page,
    request,
  }) => {
    const account = await request.post("/api/connection-accounts", {
      data: {
        provider: "openai",
        name: "Narrow card",
        apiKey: "fixture-not-a-real-key",
        baseUrl: "http://127.0.0.1:9/v1",
        model: "dev",
      },
    });
    expect(account.ok()).toBeTruthy();
    const created = (await account.json()) as { account: { id: string }; connectionId: string };
    try {
      await openLibrary(page);
      // The second side of a split is the app in a frame of its own; a frame 350 px wide is the narrow side.
      await page.route("**/__split-host", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<body style="margin:0"><iframe id="side" style="border:0;width:350px;height:860px"></iframe></body>',
        }),
      );
      await page.goto("/__split-host");
      for (const id of ["characters", "personas", "lorebooks", "assets", "connections"]) {
        const src = `/?ovSplitPane=${encodeURIComponent(JSON.stringify({ kind: "library", id }))}`;
        await page.locator("#side").evaluate((frame, url) => frame.setAttribute("src", url), src);
        const side = page.frameLocator("#side");
        await expect(side.locator(".ov-gallery__tools:has(> .ov-search)").filter({ visible: true })).toHaveCount(1, {
          timeout: 20_000,
        });
        const frame = page.frames().find((f) => f.url().includes("ovSplitPane"))!;
        const found = (await toolbar(frame))!;
        expect(found.search!.width, `${id}: search spans the toolbar`).toBeGreaterThan(found.bar.width - 2);
        if (id === "connections") {
          const name = side.locator(".ov-conn-row__name b", { hasText: /^dev$/ }).first();
          await expect(name).toBeVisible();
          const clipped = await name.evaluate((el) => el.scrollWidth - el.clientWidth);
          expect(clipped, "the model name is not cut short").toBeLessThanOrEqual(1);
          continue;
        }
        expect(found.view, `${id}: List / Gallery in the toolbar`).toBeTruthy();
        expect(found.sort, `${id}: sort`).toBeTruthy();
        expect(found.view!.y, `${id}: below the search`).toBeGreaterThan(found.search!.y + found.search!.height - 1);
        if (id !== "assets") {
          // Assets has more filters, so List / Gallery may take a third line; elsewhere it shares the sort's.
          expect(
            Math.abs(found.view!.y + found.view!.height / 2 - (found.sort!.y + found.sort!.height / 2)),
          ).toBeLessThan(6);
        }
      }
    } finally {
      await request.delete(`/api/connections/${created.connectionId}`).catch(() => undefined);
      await request.delete(`/api/connection-accounts/${created.account.id}`).catch(() => undefined);
    }
  });
});
