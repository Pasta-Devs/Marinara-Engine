import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import { waitForPickerWindow } from "./character-picker.js";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/**
 * Mari's top-bar pill ("Done", "Failed") and the run timer live on the server, so a
 * reload keeps them. The pill clears only when her window shows that run (the seen marker). A scripted
 * fake model runs the real workspace loop; each round can hold its answer, or fail with an HTTP error.
 */
type FixtureRound = { delayMs: number; waitUntil?: Promise<void>; status?: number; action?: Record<string, unknown> };

test.beforeEach(async ({ request }) => {
  await acquireMariThreadLock();
  const existing = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
    id: string;
  }>;
  await Promise.all(
    existing.map((chat) =>
      request.delete(`/api/chats/internal/professor-mari/chats/${chat.id}`).catch(() => undefined),
    ),
  );
});

test.afterEach(async ({ request }) => {
  // The live timer test ends while its model still holds the answer. Stop that run, or the next spec on this
  // server finds Mari still working (a quick answer then won't continue with her).
  try {
    await expect(await request.post("/api/professor-mari/workspace/abort", { data: {} })).toBeOK();
  } finally {
    releaseMariThreadLock();
  }
});

async function startFixtureProvider(rounds: FixtureRound[]) {
  const queue = [...rounds];
  const prompts: string[] = [];
  const provider: Server = createServer(async (incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ data: [{ id: "fixture" }] }));
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(chunk);
    prompts.push(Buffer.concat(chunks).toString());
    const round = queue.shift() ?? { delayMs: 0, action: { say: "Done.", commands: [], stop: true } };
    await round.waitUntil;
    setTimeout(() => {
      if (response.destroyed) return;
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
  if (!address || typeof address === "string") throw new Error("Missing fixture provider address");
  return { provider, prompts, url: `http://127.0.0.1:${address.port}/v1` };
}

async function openMari(page: Page, request: APIRequestContext, url: string) {
  const connection = await request.post("/api/connections", {
    data: {
      name: `Run pill fixture ${Date.now().toString(36)}`,
      provider: "custom",
      baseUrl: url,
      apiKey: "fixture",
      model: "fixture",
      maxContext: 65536,
    },
  });
  expect(connection.ok(), await connection.text()).toBeTruthy();
  const connectionId = ((await connection.json()) as { id: string }).id;
  const mariChat = await request.get(`/api/chats/internal/professor-mari?connectionId=${connectionId}`);
  expect(mariChat.ok(), await mariChat.text()).toBeTruthy();
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
  // An earlier spec on the shard's server can sync the chat list open, which covers Home on a phone.
  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    reduceAmbientEffects: true,
  });
  return { connectionId, chatId: ((await mariChat.json()) as { id: string }).id };
}

async function bootAndOpenMari(page: Page) {
  await page.goto("/");
  // The shortcut is ignored until the app has booted; wait for Home before pressing it.
  await expect(page.getByRole("heading", { name: "What shall we cook tonight?" })).toBeVisible({ timeout: 30_000 });
  await page
    .locator("main")
    .first()
    .click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+j");
  await expect(page.locator('[data-component="GlobalOmnibar.Mari"]').locator("textarea:visible")).toBeVisible();
}

async function closeMari(page: Page) {
  await page
    .locator('[data-component="GlobalOmnibar"]')
    .getByRole("button", { name: /^Close/ })
    .first()
    .click();
  await expect(page.locator('[data-component="GlobalOmnibar"]')).toBeHidden();
}

const pill = (page: Page) => page.locator('[data-component="TopBar.MariStatus"]');

test("Done stays across a reload until Mari opens that run", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "One pill run on desktop is enough proof.");
  test.setTimeout(120_000);
  const { provider, url } = await startFixtureProvider([
    { delayMs: 4_000, action: { say: "Here is your answer.", commands: [], stop: true } },
  ]);
  let connectionId = "";
  try {
    ({ connectionId } = await openMari(page, request, url));
    await bootAndOpenMari(page);
    await page.locator('[data-component="GlobalOmnibar.Mari"]').locator("textarea:visible").fill("Say hello");
    await page.keyboard.press("Control+Enter");
    // Close her window while the run is still going, so the result is one nobody has seen.
    await expect(page.locator('.mari-work-timeline[data-active="true"]')).toBeVisible();
    await closeMari(page);
    await expect(pill(page)).toHaveAttribute("data-state", "finished", { timeout: 60_000 });

    await page.reload();
    await expect(pill(page)).toHaveAttribute("data-state", "finished", { timeout: 30_000 });

    // Opening her window on the run marks it seen; the pill clears and stays clear after a reload.
    await page.locator('[data-component="TopBar.MariStatus"]').click();
    await expect(page.locator('[data-component="GlobalOmnibar.Mari"]').locator("textarea:visible")).toBeVisible();
    await expect(page.getByText("Here is your answer.")).toBeVisible();
    await closeMari(page);
    await expect(pill(page)).toHaveCount(0);
    await page.reload();
    await expect(pill(page)).toHaveCount(0, { timeout: 30_000 });
  } finally {
    if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
    provider.close();
  }
});

test("Failed stays across a reload until Mari opens that run", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "One pill run on desktop is enough proof.");
  test.setTimeout(120_000);
  // The model fails only once her window is closed: a failure she shows in her window counts as seen.
  const windowClosed = deferred();
  const { provider, url } = await startFixtureProvider([
    { delayMs: 3_000, waitUntil: windowClosed.promise, status: 400 },
  ]);
  let connectionId = "";
  try {
    ({ connectionId } = await openMari(page, request, url));
    await bootAndOpenMari(page);
    await page.locator('[data-component="GlobalOmnibar.Mari"]').locator("textarea:visible").fill("Fail please");
    await page.keyboard.press("Control+Enter");
    await closeMari(page);
    windowClosed.resolve();
    await expect(pill(page)).toHaveAttribute("data-state", "error", { timeout: 60_000 });

    await page.reload();
    await expect(pill(page)).toHaveAttribute("data-state", "error", { timeout: 30_000 });

    await pill(page).click();
    await expect(page.locator('[data-component="GlobalOmnibar.Mari"]').locator("textarea:visible")).toBeVisible();
    await closeMari(page);
    await expect(pill(page)).toHaveCount(0);
    await page.reload();
    await expect(pill(page)).toHaveCount(0, { timeout: 30_000 });
  } finally {
    windowClosed.resolve();
    if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
    provider.close();
  }
});

for (const settingsFail of [false, true]) {
  const when = settingsFail ? " when Settings cannot be read" : "";
  test(`a message sent before her connection has loaded still goes out after her window closes${when}`, async ({
    page,
    request,
  }, testInfo) => {
    test.skip(!testInfo.project.name.includes("desktop"), "One early send on desktop is enough proof.");
    test.setTimeout(120_000);
    const answer = "Here is the answer to an early message.";
    const windowClosed = deferred();
    const { provider, url } = await startFixtureProvider([
      { delayMs: 0, action: { say: answer, commands: [], stop: true } },
    ]);
    let connectionId = "";
    try {
      ({ connectionId } = await openMari(page, request, url));
      // Only her chat says which Connection she uses here, so her window cannot know it before it closes (#11683).
      await page.route(
        (target) => target.pathname === "/api/chats/internal/professor-mari",
        async (route) => {
          await windowClosed.promise;
          await route.continue().catch(() => undefined);
        },
      );
      if (settingsFail) await page.route(featureModelsPath, (route) => route.fulfill({ status: 500, json: {} }));
      await bootAndOpenMari(page);
      await mariPane(page).locator("textarea:visible").fill("Say hello early");
      await page.keyboard.press("Control+Enter");
      await closeMari(page);
      windowClosed.resolve();
      await expect(pill(page)).toHaveAttribute("data-state", "finished", { timeout: 60_000 });

      // The message and its answer are in her thread, and nothing is left in the box to send twice.
      await pill(page).click();
      await expect(mariPane(page).getByText(answer)).toBeVisible();
      await expect(mariPane(page).locator(".mari-user-request")).toHaveCount(1);
      await expect(mariPane(page).locator("textarea:visible")).toHaveValue("");
      await closeMari(page);
      await expect(pill(page)).toHaveCount(0);
    } finally {
      windowClosed.resolve();
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });
}

for (const modelDownloaded of [false, true]) {
  const outcome = modelDownloaded ? "goes to the built-in model" : "asks for a model when the built-in one is missing";
  test(`a message sent before her connection has loaded ${outcome}`, async ({ page, request }, testInfo) => {
    test.skip(!testInfo.project.name.includes("desktop"), "One early send on desktop is enough proof.");
    const sent = deferred();
    const prompts: unknown[] = [];
    const { provider, url } = await startFixtureProvider([]);
    let connectionId = "";
    let chatId = "";
    try {
      ({ connectionId, chatId } = await openMari(page, request, url));
      await page.route(featureModelsPath, (route) =>
        route.fulfill({ json: { mariConnectionId: LOCAL_SIDECAR_CONNECTION_ID } }),
      );
      // Her window knows neither her chat nor whether the model is on disk when the message is sent.
      await page.route(
        (target) => target.pathname === "/api/chats/internal/professor-mari",
        async (route) => {
          await sent.promise;
          await route.continue().catch(() => undefined);
        },
      );
      await page.route("**/api/sidecar/status", async (route) => {
        await sent.promise;
        const response = await route.fetch();
        await route.fulfill({ response, json: { ...(await response.json()), modelDownloaded } }).catch(() => undefined);
      });
      // No local model runs here: only which connection the message asks for matters.
      await page.route("**/api/professor-mari/workspace/prompt", async (route) => {
        prompts.push(route.request().postDataJSON().connectionId);
        await route.fulfill({ status: 400, json: { error: "fixture refusal" } });
      });
      await bootAndOpenMari(page);
      const box = mariPane(page).locator("textarea:visible");
      await box.fill("Say hello locally");
      await page.keyboard.press("Control+Enter");
      await expect(box).toHaveValue("");
      sent.resolve();
      if (modelDownloaded) {
        await expect.poll(() => prompts).toEqual([LOCAL_SIDECAR_CONNECTION_ID]);
      } else {
        await expect(mariPane(page).getByRole("button", { name: "Select provider", exact: true })).toHaveAttribute(
          "aria-expanded",
          "true",
        );
        await expect(box).toHaveValue("Say hello locally");
        expect(prompts).toEqual([]);
      }
    } finally {
      sent.resolve();
      if (chatId) await request.delete(`/api/chats/internal/professor-mari/chats/${chatId}`).catch(() => undefined);
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });
}

test("the live timer resumes from the run's start after a reload", async ({ page, request }, testInfo) => {
  test.skip(!testInfo.project.name.includes("desktop"), "One live run on desktop is enough proof.");
  test.setTimeout(120_000);
  const { provider, url } = await startFixtureProvider([
    { delayMs: 25_000, action: { say: "Finished at last.", commands: [], stop: true } },
  ]);
  let connectionId = "";
  try {
    ({ connectionId } = await openMari(page, request, url));
    await bootAndOpenMari(page);
    await page.locator('[data-component="GlobalOmnibar.Mari"]').locator("textarea:visible").fill("Take your time");
    await page.keyboard.press("Control+Enter");
    await expect(page.locator('.mari-work-timeline[data-active="true"]')).toBeVisible();
    // Let the run age for a few seconds before the reload, so a restarted timer would read near zero.
    await page.waitForTimeout(4_000);

    await page.reload();
    await bootAndOpenMari(page);
    const elapsed = page.getByLabel(/s elapsed$/);
    await expect(elapsed.first()).toBeVisible({ timeout: 20_000 });
    const label = (await elapsed.first().getAttribute("aria-label")) ?? "0s elapsed";
    const seconds = Number.parseInt(label, 10);
    expect(seconds, `timer after reload reads "${label}"`).toBeGreaterThanOrEqual(3);
  } finally {
    if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
    provider.close();
  }
});

const mariPane = (page: Page) => page.locator('[data-component="GlobalOmnibar.Mari"]');
const statusPath = "/api/professor-mari/workspace/status";
const featureModelsPath = "**/api/app-settings/feature-model-connections";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const round = (say: string, command?: string): FixtureRound => ({
  delayMs: 0,
  action: { say, commands: command ? [{ name: "bash", arguments: { command } }] : [], stop: !command },
});

test.describe("a turn that goes wrong late", () => {
  test.skip(({ isMobile }) => isMobile, "One run on desktop is enough proof.");
  test.beforeEach(async ({ request }) => {
    await expect(await request.put("/api/professor-mari/workspace/runtime", { data: { runtime: "classic" } })).toBeOK();
  });
  test.afterEach(async ({ request }) => {
    await request.put("/api/professor-mari/workspace/runtime", { data: { runtime: "pi" } });
  });

  test("a finished answer with a failed step does not say that the attempt failed", async ({ page, request }) => {
    const { provider, url } = await startFixtureProvider([
      round("The first check.", "mari db tables"),
      round("The second check.", "mari frobnicate everything --now"),
      round("Here is the whole report."),
    ]);
    let connectionId = "";
    try {
      ({ connectionId } = await openMari(page, request, url));
      await bootAndOpenMari(page);
      await mariPane(page).locator("textarea:visible").fill("Run the checks");
      await page.keyboard.press("Control+Enter");
      await expect(mariPane(page).getByText("Here is the whole report.")).toBeVisible({ timeout: 30_000 });
      // The step keeps its warning. Only the line for a turn that failed stays away (#12184).
      await expect(mariPane(page).locator('.mari-work-timeline[data-active="false"]').last()).toContainText("1 failed");
      await expect(mariPane(page).getByRole("button", { name: "Regenerate", exact: true })).toBeVisible();
      await expect(mariPane(page).getByText("That attempt failed")).toHaveCount(0);
    } finally {
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });

  /** breakReply() ends the reply the way a lost connection does, closeReply() without an error. The server goes on. */
  const loseReplies = (page: Page, beforeItBegins = false) =>
    page.addInitScript((beforeItBegins) => {
      const realFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        if (!String(input).includes("/workspace/prompt")) return realFetch(input, init);
        const lost = new TypeError("network error");
        if (beforeItBegins) {
          void realFetch(input, init);
          return new Promise((_, reject) => Object.assign(window, { breakReply: () => reject(lost) }));
        }
        const response = await realFetch(input, init);
        const reader = response.body!.getReader();
        let closed = false;
        const body = new ReadableStream({
          start: (controller) =>
            Object.assign(window, {
              breakReply: () => controller.error(lost),
              closeReply: () => {
                closed = true;
                controller.close();
              },
            }),
          pull: async (controller) => {
            const { done, value } = await reader.read();
            if (closed) return;
            if (done) controller.close();
            else controller.enqueue(value);
          },
        });
        return new Response(body, { status: response.status, headers: response.headers });
      };
    }, beforeItBegins);
  const breakReply = (page: Page) =>
    page.evaluate(() => (window as unknown as { breakReply: () => void }).breakReply());
  const closeReply = (page: Page) =>
    page.evaluate(() => (window as unknown as { closeReply: () => void }).closeReply());

  for (const when of [
    "while you look at the page",
    "without an error",
    "after the page gave up on her",
    "before it heard of her",
  ]) {
    test(`her answer comes in when the connection broke ${when}`, async ({ page, request }) => {
      test.setTimeout(150_000);
      const finish = deferred();
      const { provider, prompts, url } = await startFixtureProvider([
        round("The first check.", "mari db tables"),
        { ...round("Here is the whole report."), waitUntil: finish.promise },
      ]);
      let connectionId = "";
      try {
        ({ connectionId } = await openMari(page, request, url));
        await loseReplies(page, when === "before it heard of her");
        await bootAndOpenMari(page);
        const pane = mariPane(page);
        await pane.locator("textarea:visible").fill("Run the checks");
        await page.keyboard.press("Control+Enter");
        await expect.poll(() => prompts.length).toBe(2);
        const retry = pane.getByRole("button", { name: "Retry", exact: true });
        if (when === "after the page gave up on her") {
          await page.route(`**${statusPath}*`, (route) => route.abort());
          await breakReply(page);
          await expect(retry).toBeVisible({ timeout: 60_000 });
          // The server is back and says that she is done, but the thread cannot be read yet: the failure stays.
          const thread = "**/api/chats/*/messages?*";
          let refused = 0;
          await page.route(thread, (route) => {
            refused += 1;
            return route.abort();
          });
          finish.resolve();
          await page.unroute(`**${statusPath}*`);
          await expect.poll(() => refused, { timeout: 30_000 }).toBeGreaterThan(0);
          await page.waitForTimeout(500);
          await expect(retry).toBeVisible();
          await page.unroute(thread);
        } else if (when === "before it heard of her") {
          // The page knows already that she is done when its own request fails.
          const heard = page.waitForResponse(
            async (response) =>
              response.url().endsWith(statusPath) && (await response.json()).latestRun?.outcome === "finished",
          );
          finish.resolve();
          await heard;
          await breakReply(page);
        } else {
          await (when === "without an error" ? closeReply(page) : breakReply(page));
          // She still works, so the page waits with her and keeps what she said.
          await page.waitForTimeout(2_500);
          await expect(pane.locator('.mari-work-timeline[data-active="true"]')).toBeVisible();
          await expect(pane.getByText("The first check.")).toBeVisible();
        }
        finish.resolve();
        await expect(pane.getByText("Here is the whole report.")).toBeVisible({ timeout: 30_000 });
        await expect(pane.getByRole("button", { name: "Regenerate", exact: true })).toBeVisible();
        await expect(retry).toHaveCount(0);
        await expect(pane.getByText("That attempt failed")).toHaveCount(0);
        expect(prompts).toHaveLength(2);
      } finally {
        finish.resolve();
        if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
        provider.close();
      }
    });
  }

  test("the message you queued after the connection broke gets its answer below hers", async ({ page, request }) => {
    test.setTimeout(120_000);
    const first = deferred();
    const second = deferred();
    const { provider, prompts, url } = await startFixtureProvider([
      round("The first check.", "mari db tables"),
      { ...round("Here is the whole report."), waitUntil: first.promise },
      { ...round("And here is the summary."), waitUntil: second.promise },
    ]);
    let connectionId = "";
    try {
      ({ connectionId } = await openMari(page, request, url));
      await loseReplies(page);
      await bootAndOpenMari(page);
      const pane = mariPane(page);
      const send = async (text: string) => {
        await pane.locator("textarea:visible").fill(text);
        await page.keyboard.press("Control+Enter");
      };
      await send("Run the checks");
      await expect.poll(() => prompts.length).toBe(2);
      await breakReply(page);
      const queued = page.waitForResponse((response) => response.url().includes("/workspace/pending"));
      await send("Sum it up");
      await queued;
      first.resolve();
      await expect.poll(() => prompts.length).toBe(3);
      // Her first answer is on the page while she works on the next message.
      const report = pane.getByText("Here is the whole report.");
      const summary = pane.getByText("And here is the summary.");
      await expect(report).toBeVisible({ timeout: 15_000 });
      await expect(pane.locator(".mari-user-request")).toHaveCount(2);
      await expect(pane.locator('.mari-work-timeline[data-active="true"]')).toBeVisible();
      second.resolve();
      await expect(summary).toBeVisible({ timeout: 30_000 });
      await expect(report).toHaveCount(1);
      await expect(pane.getByRole("button", { name: "Retry", exact: true })).toHaveCount(0);
      expect(prompts).toHaveLength(3);
    } finally {
      first.resolve();
      second.resolve();
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });

  test("the connection breaks while she works on the message you queued", async ({ page, request }) => {
    test.setTimeout(120_000);
    const first = deferred();
    const second = deferred();
    const { provider, prompts, url } = await startFixtureProvider([
      { ...round("Here is the whole report."), waitUntil: first.promise },
      round("The second check.", "mari db tables"),
      { ...round("And here is the summary."), waitUntil: second.promise },
    ]);
    let connectionId = "";
    try {
      ({ connectionId } = await openMari(page, request, url));
      await loseReplies(page);
      await bootAndOpenMari(page);
      const pane = mariPane(page);
      const send = async (text: string) => {
        await pane.locator("textarea:visible").fill(text);
        await page.keyboard.press("Control+Enter");
      };
      await send("Run the checks");
      await expect.poll(() => prompts.length).toBe(1);
      const queued = page.waitForResponse((response) => response.url().includes("/workspace/pending"));
      await send("Sum it up");
      await queued;
      first.resolve();
      await expect.poll(() => prompts.length).toBe(3);
      const step = pane.getByText("The second check.");
      await expect(step).toBeVisible();
      await breakReply(page);
      // Her first answer is over. The one she writes now is not, so the page waits with her.
      await page.waitForTimeout(2_500);
      await expect(step).toBeVisible();
      await expect(pane.locator('.mari-work-timeline[data-active="true"]')).toBeVisible();
      second.resolve();
      await expect(pane.getByText("And here is the summary.")).toBeVisible({ timeout: 30_000 });
      await expect(pane.getByText("Here is the whole report.")).toHaveCount(1);
      await expect(pane.locator(".mari-user-request")).toHaveCount(2);
      await expect(pane.getByRole("button", { name: "Retry", exact: true })).toHaveCount(0);
      expect(prompts).toHaveLength(3);
    } finally {
      first.resolve();
      second.resolve();
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });

  test("an answer to another window's message does not hide behind the one before it", async ({ page, request }) => {
    test.setTimeout(120_000);
    const second = deferred();
    const { provider, prompts, url } = await startFixtureProvider([
      round("The first check.", "mari db tables"),
      round("Here is the whole report."),
      { ...round("And here is the summary."), waitUntil: second.promise },
    ]);
    let connectionId = "";
    try {
      const chat = await openMari(page, request, url);
      connectionId = chat.connectionId;
      await bootAndOpenMari(page);
      const pane = mariPane(page);
      await pane.locator("textarea:visible").fill("Run the checks");
      await page.keyboard.press("Control+Enter");
      await expect(pane.getByText("Here is the whole report.")).toBeVisible();
      const run = request.post("/api/professor-mari/workspace/prompt", { data: { ...chat, message: "Sum it up" } });
      await expect.poll(() => prompts.length).toBe(3);
      await expect(pane.locator('.mari-work-timeline[data-active="true"]')).toBeVisible({ timeout: 15_000 });
      second.resolve();
      await run;
      await expect(pane.getByText("And here is the summary.")).toBeVisible({ timeout: 30_000 });
      await expect(pane.getByText("Here is the whole report.")).toHaveCount(1);
    } finally {
      second.resolve();
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });

  test("Search opens the waiting card of another thread, with the keyboard and the mouse", async ({
    page,
    request,
  }) => {
    test.setTimeout(150_000);
    const bookIds: string[] = [];
    for (const name of ["Card behind Search", "Book of the second thread"])
      bookIds.push(((await (await request.post("/api/lorebooks", { data: { name } })).json()) as { id: string }).id);
    const { provider, url } = await startFixtureProvider([
      round("I clear out the old book.", `mari lorebooks delete ${bookIds[0]} --cascade --apply`),
      round("Have a look at the card."),
      round("I describe the other book.", `mari lorebooks update ${bookIds[1]} --description Described --apply`),
      round("The other book has its text."),
    ]);
    let connectionId = "";
    try {
      ({ connectionId } = await openMari(page, request, url));
      await bootAndOpenMari(page);
      const pane = mariPane(page);
      const card = pane.locator('[data-needs-you="true"]');
      const say = async (text: string) => {
        await pane.locator("textarea:visible").fill(text);
        await page.keyboard.press("Control+Enter");
      };
      await say("Clean up");
      await expect(card).toBeVisible({ timeout: 30_000 });

      // The second thread has a change of its own. It is saved and only offers Undo, so it does not wait.
      const restarted = await request.post("/api/chats/internal/professor-mari/restart");
      const secondId = ((await restarted.json()) as { id: string }).id;
      await page.reload();
      await bootAndOpenMari(page);
      await say("Describe a book");
      const second = pane.getByText("The other book has its text.");
      await expect(second).toBeVisible({ timeout: 30_000 });
      await expect(card).toHaveCount(0);
      const { pendingApprovals } = (await (await request.get(statusPath)).json()) as { pendingApprovals: unknown[] };
      expect(pendingApprovals).toHaveLength(2);

      const row = page.locator('[data-component="GlobalOmnibar"] [data-command-center-result-row]').first();
      const search = async () => {
        await page.keyboard.press("Control+k");
        await expect(row).toHaveAttribute("data-result-id", "ask-professor-mari");
      };
      const cardHasFocus = async () => {
        await expect(pane.getByText("Have a look at the card.")).toBeVisible();
        await expect.poll(() => card.evaluate((element) => element.contains(document.activeElement))).toBe(true);
      };
      const pickSecond = async () => {
        await page.locator('[data-component="GlobalOmnibar"]').getByRole("tab", { name: "Chats", exact: true }).click();
        await pane.locator(`[data-professor-mari-chat-id="${secondId}"] button`).first().click();
        await expect(second).toBeVisible();
      };
      await search();
      await page.getByRole("searchbox", { name: "Search Marinara" }).press("Enter");
      await cardHasFocus();

      // Asked for while its thread is open: that is done at once, so the thread you pick next stays.
      await search();
      await row.click();
      await cardHasFocus();
      await pickSecond();
      await page.waitForTimeout(1_500);
      await expect(second).toBeVisible();

      await search();
      await row.click();
      await cardHasFocus();
    } finally {
      for (const id of bookIds) await request.delete(`/api/lorebooks/${id}`).catch(() => undefined);
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });

  test("Needs you opens the thread that holds the card", async ({ page, request }) => {
    test.setTimeout(120_000);
    const book = (await (
      await request.post("/api/lorebooks", { data: { name: "Card in another thread" } })
    ).json()) as {
      id: string;
    };
    const { provider, url } = await startFixtureProvider([
      round("I clear out the old book.", `mari lorebooks delete ${book.id} --cascade --apply`),
      round("Have a look at the card."),
    ]);
    let connectionId = "";
    try {
      ({ connectionId } = await openMari(page, request, url));
      await bootAndOpenMari(page);
      const card = mariPane(page).locator('[data-needs-you="true"]');
      await mariPane(page).locator("textarea:visible").fill("Clean up");
      await page.keyboard.press("Control+Enter");
      await expect(card).toBeVisible({ timeout: 30_000 });
      await closeMari(page);

      // Her current thread is a new one now, and the card belongs to the old one.
      await expect(await request.post("/api/chats/internal/professor-mari/restart")).toBeOK();
      await page.reload();
      await expect(pill(page)).toHaveAttribute("data-state", "approval", { timeout: 30_000 });
      await pill(page).click();
      await expect(mariPane(page).getByText("Have a look at the card.")).toBeVisible();
      await mariPane(page).getByRole("button", { name: "Put it back", exact: true }).click();
      await expect(card).toHaveCount(0);
      await closeMari(page);
      await expect(pill(page)).toHaveCount(0);
    } finally {
      await request.delete(`/api/lorebooks/${book.id}`).catch(() => undefined);
      if (connectionId) await request.delete(`/api/connections/${connectionId}`).catch(() => undefined);
      provider.close();
    }
  });
});

async function openMariFromHome(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Ask Professor Mari", exact: true }).tap();
  await expect(mariPane(page).locator("textarea:visible")).toBeVisible();
}

test.describe("mobile Professor Mari", () => {
  test.skip(({ isMobile }) => !isMobile, "These cases use the phone's touch controls.");
  test.beforeEach(async ({ request }) => {
    await expect(await request.put("/api/professor-mari/workspace/runtime", { data: { runtime: "classic" } })).toBeOK();
  });
  test.afterEach(async ({ request }) => {
    await request.put("/api/professor-mari/workspace/runtime", { data: { runtime: "pi" } });
  });

  test("Working becomes Done without a refresh when a status request stalls", async ({ page, request }) => {
    test.setTimeout(100_000);
    const modelReply = deferred();
    const releasePoll = deferred();
    const pollHeld = deferred();
    const answer = "Here is the answer for the stalled status test.";
    const { provider, url, prompts } = await startFixtureProvider([
      { delayMs: 0, waitUntil: modelReply.promise, action: { say: answer, commands: [], stop: true } },
    ]);
    let connectionId = "";
    try {
      const chat = await openMari(page, request, url);
      connectionId = chat.connectionId;
      let stallNextPoll = false;
      await page.route("**" + statusPath, async (route) => {
        if (stallNextPoll) {
          stallNextPoll = false;
          pollHeld.resolve();
          await releasePoll.promise;
        }
        await route.continue().catch(() => undefined);
      });
      await openMariFromHome(page);
      // This page has no reply stream to trigger a status refresh when the run ends.
      const run = request.post("/api/professor-mari/workspace/prompt", {
        data: { ...chat, message: "Please answer the stalled status test." },
      });
      await expect.poll(() => prompts.length).toBe(1);
      await page.waitForResponse(async (response) => {
        if (!response.url().endsWith(statusPath)) return false;
        return (await response.json().catch(() => null))?.active === true;
      });
      await closeMari(page);
      await expect(pill(page)).toHaveAttribute("data-state", "working");

      stallNextPoll = true;
      modelReply.resolve();
      const result = await run;
      await expect(result).toBeOK();
      expect(await result.text()).toContain('"type":"done"');
      await pollHeld.promise;
      // The stalled route stays held. A new poll must deliver the finished status.
      await expect(pill(page)).toHaveAttribute("data-state", "finished", { timeout: 25_000 });
      await pill(page).tap();
      await expect(mariPane(page).getByText(answer, { exact: true })).toBeVisible();
    } finally {
      modelReply.resolve();
      releasePoll.resolve();
      provider.closeAllConnections();
      provider.close();
      if (connectionId) await request.delete("/api/connections/" + connectionId);
    }
  });

  test("Save and send edits the saved message after Stop", async ({ page, request }) => {
    const interruptedReplies = deferred();
    const releaseStop = deferred();
    const stopHeld = deferred();
    const original = "Original request before Stop";
    const edited = "Revised request after Stop";
    const answer = "Here is the answer to the revised request.";
    const replacement = "Here is a second answer.";
    const releaseReplacement = deferred();
    const { provider, url, prompts } = await startFixtureProvider([
      { delayMs: 0, waitUntil: interruptedReplies.promise },
      { delayMs: 0, waitUntil: interruptedReplies.promise },
      { delayMs: 0, action: { say: answer, commands: [], stop: true } },
      { delayMs: 0, waitUntil: releaseReplacement.promise, action: { say: replacement, commands: [], stop: true } },
      { delayMs: 0, action: { say: "Recovered the edit.", commands: [], stop: true } },
    ]);
    let connectionId = "";
    try {
      const chat = await openMari(page, request, url);
      connectionId = chat.connectionId;
      const messagesPath = "/api/chats/" + chat.chatId + "/messages";
      const userRows = async () =>
        ((await (await request.get(messagesPath)).json()) as { id: string; role: string; content: string }[]).filter(
          (row) => row.role === "user",
        );
      const pane = mariPane(page);
      await openMariFromHome(page);
      await pane.locator("textarea:visible").fill(original);
      await pane.getByRole("button", { name: "Send to Professor Mari" }).tap();
      await expect.poll(() => prompts.length).toBe(1);
      const [saved] = await userRows();
      if (!saved) throw new Error("The original message was not saved");
      expect(saved.content).toBe(original);
      for (const data of [{ mariPresetId: "office" }, { mariEditRevision: "forged" }]) {
        const patch = await request.patch(messagesPath + "/" + saved.id + "/extra", { data });
        expect(patch.status()).toBe(400);
        const post = await request.post(messagesPath, { data: { role: "user", content: "Forged", extra: data } });
        expect(post.status()).toBe(400);
      }

      const stop = pane.getByRole("button", { name: "Stop Professor Mari", exact: true });
      await stop.tap();
      const row = pane.locator(".mari-user-request").last();
      const edit = row.getByRole("button", { name: "Edit message", exact: true });
      const saveAndSend = async (text: string) => {
        await edit.tap();
        await row.getByRole("textbox", { name: "Edit message", exact: true }).fill(text);
        const patch = page.waitForResponse(
          (response) =>
            response.request().method() === "PATCH" && new URL(response.url()).pathname.startsWith(messagesPath + "/"),
        );
        await row.getByRole("button", { name: "Save and send", exact: true }).tap();
        const result = await patch;
        expect(new URL(result.url()).pathname).toBe(messagesPath + "/" + saved.id);
        expect(result.ok()).toBe(true);
      };
      await saveAndSend("First revision");
      await expect.poll(() => prompts.length).toBe(2);

      // Stop the resend on the server, but hold its acknowledgement to widen the gap between runs.
      await page.route("**/api/professor-mari/workspace/abort", async (route) => {
        const response = await route.fetch();
        stopHeld.resolve();
        await releaseStop.promise;
        await route.fulfill({ response });
      });
      const reloaded = page.waitForResponse((response) => new URL(response.url()).pathname === messagesPath);
      await stop.tap();
      await stopHeld.promise;
      await reloaded;
      await expect(stop).toBeHidden();
      await expect(edit).toBeDisabled();
      releaseStop.resolve();
      await saveAndSend(edited);
      await expect(pane.getByText(answer, { exact: true })).toBeVisible();
      expect(prompts).toHaveLength(3);
      expect(prompts[2]).toContain(edited);
      expect(await userRows()).toEqual([expect.objectContaining({ id: saved.id, content: edited })]);
      // Regenerate excludes the previous reply from the prompt but keeps it on disk until the new answer arrives.
      const answers = async () =>
        ((await (await request.get(messagesPath)).json()) as { role: string; content: string }[])
          .filter((message) => message.role === "assistant")
          .map((message) => message.content);
      await page.route(
        "**/api/professor-mari/workspace/prompt",
        (route) => route.fulfill({ status: 403, json: { error: "Refused before saving" } }),
        { times: 1 },
      );
      await pane.getByRole("button", { name: "Regenerate", exact: true }).last().tap();
      await waitForPickerWindow(page.getByRole("dialog", { name: "Regenerate response", exact: true }));
      await page.getByRole("button", { name: "Regenerate", exact: true }).last().tap();
      await pane.getByRole("button", { name: "Retry", exact: true }).tap();
      await expect.poll(() => prompts.length).toBe(4);
      expect(prompts[3]).not.toContain(answer);
      expect(await answers()).toEqual([answer]);
      releaseReplacement.resolve();
      await expect.poll(answers).toEqual([replacement]);
      expect(await userRows()).toEqual([expect.objectContaining({ id: saved.id, content: edited })]);
      // The edit commits, but a proxy loses the response. Retry must use the saved revision and answer IDs.
      await page.route(
        "**" + messagesPath + "/" + saved.id,
        async (route) => {
          const committed = await route.fetch();
          expect(committed.ok()).toBeTruthy();
          await route.fulfill({ status: 502, json: { error: "Edit response lost" } });
        },
        { times: 1 },
      );
      const lost = "Saved without a response";
      await edit.tap();
      await row.getByRole("textbox", { name: "Edit message", exact: true }).fill(lost);
      await row.getByRole("button", { name: "Save and send", exact: true }).tap();
      await waitForPickerWindow(page.getByRole("dialog", { name: "Send the edited message?", exact: true }));
      await page.getByRole("button", { name: "Save and send", exact: true }).last().tap();
      await pane.getByRole("button", { name: "Retry", exact: true }).tap();
      await expect.poll(answers).toEqual(["Recovered the edit."]);
      expect(await userRows()).toEqual([expect.objectContaining({ id: saved.id, content: lost })]);
      // A closed tab between PATCH and prompt must leave Retry attached to the edited turn.
      const savedRows = await (await request.get(messagesPath)).json();
      const replyIds = [savedRows.at(-1).id];
      const update = messagesPath + "/" + saved.id;
      const refused = await request.patch(update, {
        data: { content: "Stale edit", mariPresetId: "office", mariReplyIds: ["another-answer"] },
      });
      expect(refused.status()).toBe(409);
      expect((await userRows())[0]?.content).toBe(lost);
      const pending = await request.patch(update, {
        data: { content: "Interrupted edit", mariPresetId: "office", mariReplyIds: replyIds },
      });
      expect(pending.ok()).toBeTruthy();
      const raw = (await (await request.get(messagesPath)).json())[0].extra;
      const extra = typeof raw === "string" ? JSON.parse(raw) : raw;
      expect(extra.mariRunError.message).toBeTruthy();
      expect(extra.mariFailedReplacement).toEqual({ editRevision: extra.mariEditRevision, replyIds });
    } finally {
      releaseReplacement.resolve();
      interruptedReplies.resolve();
      releaseStop.resolve();
      provider.closeAllConnections();
      provider.close();
      if (connectionId) await request.delete("/api/connections/" + connectionId);
    }
  });
  for (const response of ["stale", "stalled"] as const) {
    test(`Stop recovers from a ${response} message reload without restoring the sent text`, async ({
      page,
      request,
    }) => {
      const modelReply = deferred();
      const reloadStarted = deferred();
      const releaseReload = deferred();
      const original = "Keep this stopped question in the thread";
      const { provider, url, prompts } = await startFixtureProvider([{ delayMs: 0, waitUntil: modelReply.promise }]);
      let connectionId = "";
      try {
        const chat = await openMari(page, request, url);
        connectionId = chat.connectionId;
        const pane = mariPane(page);
        const composer = pane.locator("textarea:visible");
        const providerButton = pane.getByRole("button", { name: /^Provider:/ });
        await openMariFromHome(page);
        await composer.fill(original);
        await pane.getByRole("button", { name: "Send to Professor Mari" }).tap();
        await expect.poll(() => prompts.length).toBe(1);
        await expect(providerButton).toBeDisabled();

        const messagesPath = "/api/chats/" + chat.chatId + "/messages";
        await page.route(
          (url) => url.pathname === messagesPath,
          async (route) => {
            reloadStarted.resolve();
            if (response === "stale") {
              await route.fulfill({ json: [] });
            } else {
              await releaseReload.promise;
              await route.continue().catch(() => undefined);
            }
          },
          { times: 1 },
        );

        await pane.getByRole("button", { name: "Stop Professor Mari", exact: true }).tap();
        await reloadStarted.promise;
        // The held read never finishes on its own. The UI must eventually leave its busy state.
        await expect(providerButton).toBeEnabled({ timeout: 15_000 });
        await expect(composer).toHaveValue("");
        await expect(pane.locator(".mari-user-request").getByText(original, { exact: true })).toBeVisible();
        expect(await (await request.get(messagesPath)).json()).toEqual([
          expect.objectContaining({ role: "user", content: original }),
        ]);
        expect(prompts).toHaveLength(1);
      } finally {
        releaseReload.resolve();
        modelReply.resolve();
        provider.closeAllConnections();
        provider.close();
        if (connectionId) await request.delete("/api/connections/" + connectionId);
      }
    });
  }
});
