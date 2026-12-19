import { expect, firefox, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";
import { settled } from "./settle.js";

/**
 * Dragging Prof. Mari while floating must keep its frame rate whatever her thread holds. Two things made the drag
 * slow as the thread grew, in Firefox: the float wrote its rectangle as custom properties on its host, which every
 * node in her thread inherits, so each move restyled the whole thread; and every closed run, phase, step and
 * reasoning disclosure kept its body mounted (thousands of nodes on a long thread). This compares the frame rate
 * of one drag on an empty thread with one on a long, real-shaped thread (e2e/fixtures/mari-long-thread.json).
 */

// Playwright's trace and video recorders snapshot the whole DOM on every action, which costs more the longer her
// thread is and would be measured as the drag's own slowdown.
test.use({ trace: "off", video: "off", screenshot: "off" });

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;
const DRAG_STEPS = 60;
/**
 * The long thread's drag keeps at least this share of the empty thread's frame rate. Measured in headed Firefox on a
 * GPU: the unfixed build gives about 8 fps against 60 to 140 on an empty thread (0.06 to 0.13); with only the lazy
 * disclosure bodies it gives 0.65; with both fixes 0.96 to 1.0 at 60 Hz, and 0.76 to 0.94 at 144 Hz.
 */
const MIN_FPS_RATIO = 0.75;

async function startFrameSampler(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __sampling: boolean };
    w.__frames = [];
    w.__sampling = true;
    const tick = (time: number) => {
      w.__frames.push(time);
      if (w.__sampling) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** Frames per second across the sampled window (first to last frame), or 0 when there were fewer than two. */
async function stopFrameSampler(page: Page): Promise<number> {
  return page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __sampling: boolean };
    w.__sampling = false;
    const frames = w.__frames;
    const first = frames[0];
    const last = frames[frames.length - 1];
    if (frames.length < 2 || first === undefined || last === undefined) return 0;
    return ((frames.length - 1) * 1000) / (last - first);
  });
}

/** A point on her header that is not a control: presses on those are clicks, not the start of a move. */
async function grabPoint(page: Page) {
  return page.evaluate(() => {
    const header = document.querySelector<HTMLElement>(".mari-float-panel > header");
    if (!header) throw new Error("no floating Prof. Mari header");
    const rect = header.getBoundingClientRect();
    for (let x = rect.left + 8; x < rect.right - 8; x += 8) {
      const y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (hit && header.contains(hit) && !hit.closest("button, a, input, select, textarea, label, [role='tab']")) {
        return { x, y };
      }
    }
    throw new Error("no free grab point on her header");
  });
}

async function dragHeader(page: Page, dx: number, dy: number) {
  const start = await grabPoint(page);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= DRAG_STEPS; step++) {
    await page.mouse.move(start.x + (dx * step) / DRAG_STEPS, start.y + (dy * step) / DRAG_STEPS);
  }
  await page.mouse.up();
}

/** Frame rate while she is dragged across the screen, then back to where she was. */
async function measureDragFps(page: Page): Promise<number> {
  await startFrameSampler(page);
  await dragHeader(page, 120, 40);
  return stopFrameSampler(page);
}

async function openFloatingMari(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Ask Professor Mari" }).first().click();
  await page.getByRole("button", { name: "Float Prof. Mari" }).click();
  await expect(page.locator(".mari-float-panel").first()).toBeVisible();
  await settled(page.locator(".mari-float-panel").first());
}

test.beforeEach(async ({ request }) => {
  await acquireMariThreadLock();
  // The float needs a desktop-width window; each run starts from an empty Mari thread.
  const chats = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
    id: string;
  }>;
  for (const chat of chats) {
    await request.delete(`/api/chats/internal/professor-mari/chats/${chat.id}`).catch(() => undefined);
  }
});

test.afterEach(async ({ request }) => {
  try {
    const chats = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
      id: string;
    }>;
    for (const chat of chats) {
      await request.delete(`/api/chats/internal/professor-mari/chats/${chat.id}`).catch(() => undefined);
    }
  } finally {
    releaseMariThreadLock();
  }
});

/**
 * Firefox is where the lag shows (Blink does not pay the inherited-variable restyle per move). The default run is
 * Chromium; set MARI_FLOAT_FIREFOX=1 (with MARI_FLOAT_FIREFOX_PATH if the build is elsewhere) to run it in Firefox
 * on a real display. The Playwright Firefox build must match the installed Playwright.
 */
test("Prof. Mari keeps her drag frame rate on a long thread", async ({
  page: chromiumPage,
  request,
  baseURL,
  browserName,
}) => {
  test.setTimeout(900_000);
  const firefoxBrowser =
    process.env.MARI_FLOAT_FIREFOX === "1"
      ? await firefox.launch({
          headless: process.env.MARI_FLOAT_HEADED !== "1",
          executablePath: process.env.MARI_FLOAT_FIREFOX_PATH,
        })
      : null;
  const page = firefoxBrowser ? await (await firefoxBrowser.newContext({ baseURL })).newPage() : chromiumPage;
  try {
    // Headless WebKit on CI does not tick animation frames steadily during a synthetic drag (the empty thread sampled
    // fewer than two), so there is no frame rate to compare there. It still seeds, floats and drags the long thread.
    const compareFps = browserName !== "webkit" || process.env.MARI_FLOAT_FIREFOX === "1";
    await runDragComparison(page, request, compareFps);
  } finally {
    await firefoxBrowser?.close();
  }
});

async function runDragComparison(page: Page, request: APIRequestContext, compareFps: boolean) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), APP_VERSION);
  await isolateSyncedUISettings(page);
  await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: false, sidebarOpen: false });

  await openFloatingMari(page);
  const emptyFps = await measureDragFps(page);

  // Give her thread a long history, then float her again on it.
  const chats = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
    id: string;
  }>;
  const chatId = chats[0]?.id;
  if (!chatId) throw new Error("Prof. Mari has no thread after floating her");
  // A thread shaped like a real one (e2e/fixtures/mari-long-thread.json: generated text, real sizes).
  const thread = JSON.parse(
    readFileSync(new URL("./fixtures/mari-long-thread.json", import.meta.url), "utf8"),
  ) as Array<{
    role: string;
    content: string;
    extra: unknown;
  }>;
  // Only Mari can write run metadata. Serve the saved history on the read used when her panel opens.
  const start = Date.now() - thread.length * 1000;
  const messages = thread.map((message, index) => ({
    ...message,
    id: `drag-${index}`,
    chatId,
    createdAt: new Date(start + index * 1000).toISOString(),
  }));
  await page.route(`**/api/chats/${chatId}/messages?*`, (route) => route.fulfill({ json: messages }));
  await openFloatingMari(page);
  // The thread loads after the window shows: measure only once the fixture's newest message and its collapsed
  // run disclosures are on screen, so the drag is not timed on an empty or half-drawn thread.
  const newest = thread.at(-1)?.content.split("\n")[0]?.split(/\s+/).slice(0, 6).join(" ");
  if (!newest) throw new Error("the long-thread fixture has no messages");
  const panel = page.locator(".mari-float-panel");
  await expect(panel.getByText(newest).first()).toBeVisible({ timeout: 30_000 });
  await expect(panel.locator("details.mari-run").first()).toBeAttached();
  const longFps = await measureDragFps(page);

  console.log(`Prof. Mari drag fps: empty thread ${emptyFps.toFixed(1)}, long thread ${longFps.toFixed(1)}`);
  if (!compareFps) return;
  expect(emptyFps).toBeGreaterThan(0);
  expect(longFps).toBeGreaterThanOrEqual(emptyFps * MIN_FPS_RATIO);
}
