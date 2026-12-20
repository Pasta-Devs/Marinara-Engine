import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/**
 * The transcript's last content must end above the composer stack, in every state
 * that changes the stack's height. Each case scrolls the transcript to its end and compares the lowest
 * transcript content with the top of the stack. A positive gap means content sits under the composer.
 */
test.beforeEach(async ({ request }) => {
  await acquireMariThreadLock();
  // The fixture model answers in Classic JSON frames. Set the runtime here rather than inherit whatever an
  // earlier spec on this server left behind (#8843).
  expect((await request.put("/api/professor-mari/workspace/runtime", { data: { runtime: "classic" } })).ok()).toBe(
    true,
  );
});

test.afterEach(async ({ request }) => {
  // Put back the default runtime, as mari-runtime-recovery does, so later specs on this server get Pi.
  await request.put("/api/professor-mari/workspace/runtime", { data: { runtime: "pi" } }).catch(() => undefined);
  releaseMariThreadLock();
});

const LONG_ANSWER = Array.from(
  { length: 6 },
  (_, line) => `Line ${line + 1}: a paragraph long enough to wrap on a phone screen and take real height.`,
).join("\n\n");

async function openMariFixture(page: Page, request: APIRequestContext, baseUrl = "http://127.0.0.1:9/v1") {
  const connection = await request.post("/api/connections", {
    data: {
      name: `Composer stack fixture ${Date.now().toString(36)}`,
      provider: "custom",
      baseUrl,
      apiKey: "fixture",
      model: "fixture",
      maxContext: 65536,
    },
  });
  expect(connection.ok(), await connection.text()).toBeTruthy();
  const connectionId = ((await connection.json()) as { id: string }).id;
  const mariChat = (await (
    await request.get(`/api/chats/internal/professor-mari?connectionId=${connectionId}`)
  ).json()) as { id: string };
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
  });
  return { connectionId, chatId: mariChat.id };
}

async function seedAnswers(request: APIRequestContext, chatId: string, count: number) {
  for (let index = 0; index < count; index += 1) {
    const response = await request.post(`/api/chats/${chatId}/messages`, {
      data: { role: "assistant", content: `Answer ${index + 1}.\n\n${LONG_ANSWER}` },
    });
    expect(response.ok()).toBeTruthy();
  }
}

async function cleanup(request: APIRequestContext, connectionId: string) {
  const threads = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
    id: string;
  }>;
  for (const thread of threads)
    await request.delete(`/api/chats/internal/professor-mari/chats/${thread.id}`).catch(() => undefined);
  if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
}

/** Scroll the transcript to its end, then return how far its lowest content sits under the stack top. */
function contentUnderStack(page: Page) {
  return page.evaluate(() => {
    const pane = document.querySelector('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
    const transcript = pane?.querySelector<HTMLElement>('[data-component="HomeProfessorMariChat.Transcript"]');
    const stack = transcript?.querySelector<HTMLElement>(".mari-transcript-stack");
    const dock = pane?.querySelector<HTMLElement>(".mari-workspace-composer-dock");
    if (!transcript || !stack || !dock) return null;
    transcript.scrollTop = transcript.scrollHeight;
    const dockTop = dock.getBoundingClientRect().top;
    let lowest = 0;
    for (const element of Array.from(stack.querySelectorAll<HTMLElement>("*"))) {
      const rect = element.getBoundingClientRect();
      if (rect.height > 0 && rect.width > 0) lowest = Math.max(lowest, rect.bottom);
    }
    return Math.round(lowest - dockTop);
  });
}

test("the last answer ends above the composer, and stays so while the composer grows and shrinks", async ({
  page,
  request,
}) => {
  const { connectionId, chatId } = await openMariFixture(page, request);
  try {
    await seedAnswers(request, chatId, 2);
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+j");
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
    const composer = pane.locator("textarea:visible");
    await expect(composer).toBeVisible();
    await expect.poll(() => contentUnderStack(page), { message: "answers at rest" }).toBeLessThanOrEqual(1);

    await composer.fill(Array.from({ length: 12 }, (_, line) => `draft line ${line + 1}`).join("\n"));
    await expect.poll(() => contentUnderStack(page), { message: "composer at its cap" }).toBeLessThanOrEqual(1);
    await composer.fill("");
    await expect.poll(() => contentUnderStack(page), { message: "composer shrunk back" }).toBeLessThanOrEqual(1);
  } finally {
    await cleanup(request, connectionId);
  }
});

test("the empty state ends above the composer after Mari, Search, Mari", async ({ page, request }) => {
  const { connectionId } = await openMariFixture(page, request);
  try {
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+k");
    await page.locator('[data-component="GlobalOmnibar.ProfessorMariButton"]').click();
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
    await expect(pane.locator("textarea:visible")).toBeVisible();
    await expect.poll(() => contentUnderStack(page), { message: "first open" }).toBeLessThanOrEqual(1);
    await page.keyboard.press("Escape");
    await expect(pane).toHaveCount(0);
    await page.keyboard.press("Control+j");
    await expect(pane.locator("textarea:visible")).toBeVisible();
    await expect.poll(() => contentUnderStack(page), { message: "back to Mari" }).toBeLessThanOrEqual(1);
  } finally {
    await cleanup(request, connectionId);
  }
});

test("landscape: empty welcome quick options scroll clear of the composer", async ({ page, request }, testInfo) => {
  await isolateSyncedUISettings(page);
  const { connectionId } = await openMariFixture(page, request);
  try {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto("/");
    await page.getByRole("button", { name: "Ask Professor Mari", exact: true }).click();
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
    await expect(pane.locator(".mari-omnibar-empty-welcome")).toBeVisible();
    if (testInfo.project.name.includes("mobile")) {
      await expect
        .poll(
          () =>
            pane.evaluate((element) => {
              const transcript = element
                .querySelector('[data-component="HomeProfessorMariChat.Transcript"]')!
                .getBoundingClientRect();
              const dock = element.querySelector(".mari-workspace-composer-dock")!.getBoundingClientRect();
              return transcript.bottom - dock.top;
            }),
          { message: "the touch scrollport itself is clear of the composer" },
        )
        .toBeLessThanOrEqual(1);
    }
    await expect.poll(() => contentUnderStack(page), { message: "landscape quick options" }).toBeLessThanOrEqual(1);
    const option = pane.locator(".mari-suggestion-chips button").last();
    await expect(option).toBeInViewport();
    await option.click({ trial: true });
    await testInfo.attach("mari-landscape-quick-options", { body: await pane.screenshot(), contentType: "image/png" });
  } finally {
    await cleanup(request, connectionId);
  }
});

test("answers end above the composer after Mari, Search, Mari", async ({ page, request }) => {
  const { connectionId, chatId } = await openMariFixture(page, request);
  try {
    await seedAnswers(request, chatId, 2);
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+j");
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
    await expect(pane.locator("textarea:visible")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(pane).toHaveCount(0);
    await page.keyboard.press("Control+j");
    await expect(pane.locator("textarea:visible")).toBeVisible();
    await expect
      .poll(() => contentUnderStack(page), { message: "answers after Mari, Search, Mari" })
      .toBeLessThanOrEqual(1);
  } finally {
    await cleanup(request, connectionId);
  }
});

test("mobile: answers end above the composer when the keyboard opens and closes", async ({
  page,
  request,
}, testInfo) => {
  test.skip(!testInfo.project.name.includes("mobile"), "The software keyboard is a phone concern.");
  const { connectionId, chatId } = await openMariFixture(page, request);
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedAnswers(request, chatId, 2);
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("Control+j");
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
    const composer = pane.locator("textarea:visible");
    await expect(composer).toBeVisible();
    for (const round of [1, 2]) {
      await composer.focus();
      await page.setViewportSize({ width: 390, height: 500 });
      await expect.poll(() => contentUnderStack(page), { message: `keyboard open ${round}` }).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 390, height: 844 });
      await composer.blur();
      await expect.poll(() => contentUnderStack(page), { message: `keyboard closed ${round}` }).toBeLessThanOrEqual(1);
    }
  } finally {
    await cleanup(request, connectionId);
  }
});

/**
 * Scripted fake model (as in mari-run-pill and mari-live-done-marks): each round is an action, a 400, or a held answer.
 * It gives real error, chip, change and live-run states without a real model.
 */
type FixtureRound = { delayMs: number; status?: number; action?: Record<string, unknown> };
async function startFixtureModel(rounds: FixtureRound[]) {
  const queue = [...rounds];
  const provider: Server = createServer((incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ data: [{ id: "fixture" }] }));
      return;
    }
    incoming.resume();
    const round = queue.shift() ?? { delayMs: 0, action: { say: "Done.", commands: [], stop: true } };
    setTimeout(() => {
      if (round.status) {
        response.writeHead(round.status, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { message: "fixture failure" } }));
        return;
      }
      response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
      response.end(
        [
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: JSON.stringify(round.action) }, finish_reason: null }] })}`,
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}`,
          "data: [DONE]",
          "",
        ].join("\n\n"),
      );
    }, round.delayMs);
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Missing fixture model address");
  return { provider, baseUrl: `http://127.0.0.1:${address.port}/v1` };
}

async function openWindowAndSend(page: Page, text: string) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What shall we cook tonight?" })).toBeVisible({ timeout: 30_000 });
  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  // The app's own rule: Cmd+J on Apple platforms (WebKit on a Mac reports one for the iPhone too), Ctrl+J elsewhere.
  const shortcut = await page.evaluate(async () => {
    const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
    return isApplePlatform() ? "Meta+j" : "Control+j";
  });
  await page.keyboard.press(shortcut);
  const pane = page.locator('[data-component="GlobalOmnibar.Mari"]:not([aria-hidden="true"])');
  const composer = pane.locator("textarea:visible");
  await expect(composer).toBeVisible();
  // Submitting before Mari loads the connection opens the provider picker and leaves the draft unsent.
  await expect(pane.getByRole("button", { name: /^Provider: Composer stack fixture / })).toBeVisible();
  await composer.fill(text);
  await page.keyboard.press("Control+Enter");
  return pane;
}

test("an error card with Retry ends above the composer", async ({ page, request }) => {
  const model = await startFixtureModel([{ delayMs: 0, status: 400 }]);
  const { connectionId, chatId } = await openMariFixture(page, request, model.baseUrl);
  void chatId;
  try {
    await seedAnswers(request, chatId, 1);
    await openWindowAndSend(page, "Fail on purpose");
    await expect(page.locator(".mari-run-error")).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => contentUnderStack(page), { message: "error card with Retry" }).toBeLessThanOrEqual(1);
  } finally {
    model.provider.close();
    await cleanup(request, connectionId);
  }
});

test("suggestion chips end above the composer", async ({ page, request }) => {
  const model = await startFixtureModel([
    {
      delayMs: 0,
      action: {
        say: "Pick one of these.",
        commands: [],
        stop: true,
        suggestions: ["Tell me more", "Show my lorebooks", "Something else entirely", "Start over"],
      },
    },
  ]);
  const { connectionId, chatId } = await openMariFixture(page, request, model.baseUrl);
  void chatId;
  try {
    await seedAnswers(request, chatId, 1);
    const pane = await openWindowAndSend(page, "Give me choices");
    await expect(pane.getByText("Show my lorebooks")).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => contentUnderStack(page), { message: "chips and Next list" }).toBeLessThanOrEqual(1);
  } finally {
    model.provider.close();
    await cleanup(request, connectionId);
  }
});

test("a change card ends above the composer", async ({ page, request }) => {
  const tool = (action: string, extra: Record<string, unknown>) => ({
    name: "app_data",
    arguments: { action, ...extra },
  });
  const model = await startFixtureModel([
    {
      delayMs: 0,
      action: {
        say: "",
        // She reads the characters skill before her first character write, as the skill gate (#7949) requires.
        commands: [
          tool("skill.get", { id: "builtin-characters" }),
          tool("character.create", { apply: true, data: { name: `Stack Probe ${Date.now().toString(36)}` } }),
        ],
        stop: false,
      },
    },
    // #10518: the finished pane shows the saved reply, which is her last round's words.
    { delayMs: 0, action: { say: "Created it.", commands: [], stop: true } },
  ]);
  const { connectionId, chatId } = await openMariFixture(page, request, model.baseUrl);
  void chatId;
  try {
    await seedAnswers(request, chatId, 1);
    const pane = await openWindowAndSend(page, "Make a character");
    await expect(pane.getByText("Created it.")).toBeVisible({ timeout: 60_000 });
    await expect(pane.getByRole("region", { name: /^Changed Stack Probe / })).toBeVisible();
    await expect.poll(() => contentUnderStack(page), { message: "change card" }).toBeLessThanOrEqual(1);
  } finally {
    model.provider.close();
    await cleanup(request, connectionId);
  }
});

test("the live run line ends above the composer while Mari works", async ({ page, request }) => {
  const model = await startFixtureModel([
    {
      delayMs: 6_000,
      action: {
        say: "Finished.",
        commands: [{ name: "app_data", arguments: { action: "character.list" } }],
        stop: true,
      },
    },
  ]);
  const { connectionId, chatId } = await openMariFixture(page, request, model.baseUrl);
  void chatId;
  try {
    await seedAnswers(request, chatId, 1);
    await openWindowAndSend(page, "Look around");
    await expect(page.locator('.mari-work-timeline[data-active="true"]')).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => contentUnderStack(page), { message: "live run line" }).toBeLessThanOrEqual(1);
  } finally {
    model.provider.close();
    await cleanup(request, connectionId);
  }
});
