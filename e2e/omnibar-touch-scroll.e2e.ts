import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/**
 * User report: after a tapped Search result opened a record, Search could not be scrolled by touch the next
 * time it opened. Real touches go through CDP, so the browser's own touch scrolling runs: open by the
 * pull-down, scroll, tap a character, reopen, scroll again, and the page behind still scrolls after close.
 * A press at a row's edge opens its record as well (#11667).
 */

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function touchInput(cdp: CDPSession) {
  const send = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  return {
    async swipe(x: number, fromY: number, toY: number, steps = 12) {
      await send("touchStart", x, fromY);
      for (let step = 1; step <= steps; step += 1) {
        await send("touchMove", x, fromY + ((toY - fromY) * step) / steps);
        await sleep(16);
      }
      await send("touchEnd", x, toY);
    },
    async tap(x: number, y: number) {
      await send("touchStart", x, y);
      await sleep(60);
      await send("touchEnd", x, y);
    },
  };
}

async function openByPull(page: Page, touch: ReturnType<typeof touchInput>) {
  const bar = (await page.locator('[data-component="TopBar"]').boundingBox())!;
  const y = bar.y + bar.height / 2;
  await touch.swipe(bar.x + bar.width * 0.25, y, y + 300, 20);
  await expect(page.locator('[data-component="GlobalOmnibar"]')).toBeVisible();
}

/** Swipes up over the result list and returns how far it scrolled. */
async function swipeResults(page: Page, touch: ReturnType<typeof touchInput>) {
  const list = page.locator('[data-component="GlobalOmnibar.Results"]');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const box = (await list.boundingBox())!;
  const before = await list.evaluate((node) => node.scrollTop);
  await touch.swipe(box.x + box.width / 2, box.y + box.height * 0.8, box.y + box.height * 0.2);
  await expect.poll(() => list.evaluate((node) => node.scrollTop)).toBeGreaterThan(before + 20);
  // The swipe flings the list on, and a tap during the fling only stops it, as on a phone: wait until it rests.
  await expect
    .poll(async () => {
      const top = await list.evaluate((node) => node.scrollTop);
      await sleep(100);
      return (await list.evaluate((node) => node.scrollTop)) === top;
    })
    .toBe(true);
}

/** The box of the first character row that lies whole inside the result list. The list must be at rest. */
async function characterRowInView(page: Page) {
  const row = await page.locator('[data-component="GlobalOmnibar.Results"]').evaluate((list) => {
    const view = list.getBoundingClientRect();
    return [...list.querySelectorAll('[data-result-id^="character:"]')]
      .map((node) => node.getBoundingClientRect())
      .filter((box) => box.top >= view.top && box.bottom <= view.bottom)
      .map(({ x, y, width, height }) => ({ x, y, width, height }))[0];
  });
  expect(row, "a character row is in view").toBeDefined();
  return row!;
}

test("Search still scrolls by touch after a tapped result opened a record", async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "real touch scrolling goes through Chromium's CDP");
  const ids: string[] = [];
  for (let index = 0; index < 24; index += 1) {
    const created = await request.post("/api/characters", {
      data: { data: { name: `Touch Scroll ${String(index).padStart(2, "0")}`, description: "A row to scroll past." } },
    });
    expect(created.ok()).toBeTruthy();
    ids.push(((await created.json()) as { id: string }).id);
  }
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.goto("/");
    const touch = touchInput(await page.context().newCDPSession(page));
    const omnibar = page.locator('[data-component="GlobalOmnibar"]');
    const search = omnibar.getByRole("searchbox", { name: "Search Marinara" });
    // A group shows its first 8 rows and a Show more row that opens the rest (#9493), so the list is long enough to
    // scroll once it is open.
    const searchAll = async () => {
      await search.fill("touch scroll");
      const characters = omnibar.locator('[data-result-id^="character:"]');
      await expect(characters).toHaveCount(8);
      await omnibar.getByText("Show 16 more", { exact: true }).click();
      await expect(characters).toHaveCount(24);
    };

    await openByPull(page, touch);
    await searchAll();
    await swipeResults(page, touch);

    // Tap a character row in view: Search closes and the character opens. The swipe stops somewhere else on each run,
    // so a fixed point can fall between two rows.
    const row = await characterRowInView(page);
    await touch.tap(row.x + row.width / 2, row.y + row.height / 2);
    await expect(omnibar).toBeHidden();

    await openByPull(page, touch);
    await searchAll();
    await swipeResults(page, touch);

    // The row's edge opens it too. By mouse, because Chromium moves a touch onto a button that is close by.
    const edge = await characterRowInView(page);
    await page.mouse.click(edge.x + edge.width / 2, edge.y + 3);
    await expect(omnibar).toBeHidden();

    await openByPull(page, touch);
    await searchAll();
    await swipeResults(page, touch);

    // Closed again, the page behind still scrolls by touch: the open editor, which lies over Home.
    const close = (await omnibar.getByRole("button", { name: "Close", exact: true }).boundingBox())!;
    await touch.tap(close.x + close.width / 2, close.y + close.height / 2);
    await expect(omnibar).toBeHidden();
    const scroller = await page.evaluateHandle(
      () =>
        [...document.querySelectorAll<HTMLElement>("*")].find((node) => {
          const style = getComputedStyle(node);
          const box = node.getBoundingClientRect();
          return (
            /(auto|scroll)/u.test(style.overflowY) &&
            node.scrollHeight > node.clientHeight + 80 &&
            box.height > 200 &&
            node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height * 0.8))
          );
        }) ?? null,
    );
    const element = scroller.asElement();
    expect(element, "the open editor scrolls").toBeTruthy();
    if (element) {
      const box = (await element.boundingBox())!;
      const before = await element.evaluate((node) => node.scrollTop);
      await touch.swipe(box.x + box.width / 2, box.y + box.height * 0.8, box.y + box.height * 0.3);
      await expect.poll(() => element.evaluate((node) => node.scrollTop)).toBeGreaterThan(before + 20);
    }
  } finally {
    await Promise.all(ids.map((id) => request.delete(`/api/characters/${id}`).catch(() => undefined)));
  }
});
