// The Engine's client on the on-device core (#11270), in Chromium and in WebKit, as a phone app will put them together:
// the core's page (mobile/core/) in one browser context, the interface in another with storage of its own, and the
// bed's relay passing the interface's requests to the core's page over the protocol (bed.ts). Checks, in order, on one
// bed whose files outlast the core's page:
// - the core starts on empty files and the interface draws Home, with nothing on either page but what KNOWN names;
// - through the client: a connection to the fake provider, a character, a chat and a message, whose reply streams in
//   piece by piece and is there when the chat is opened again;
// - Stop during a streamed reply reaches the core, and the provider sees its request end;
// - a character's avatar goes up, and comes back unchanged;
// - the core's page reloaded on the same files finds the chat, and the interface carries on without a reload;
// - a request time limit changed in Settings is saved, and is there once the core's page and the interface load again;
// - hiding the core's page writes what was pending into the files at once;
// - a long streamed reply arrives whole; while the interface reads one slowly, the page holds no more than a piece and
//   one read of it; and a 20 MiB upload and download arrive whole;
// - a 200 MiB archive goes up as a profile import sends it, with a few MiB of it at most in the core's page;
// - file calls through the core's worker cost little more than on the page, and their bytes are transferred;
// - a reply paced at 100 ms reaches the relay piece by piece, each as it comes;
// - Professor Mari answers a question on a phone where nobody chose her runtime;
// - she saves a persona, which is on her Changes page, outlasts a restart of the core and is undone there; in Manual
//   mode a change waits for Apply or Don't apply; a step that a phone lacks is not offered again;
// - her `mari` commands run there: she deletes a character, a persona and a lorebook once Delete is chosen, and Put it
//   back restores each; she reads a wiki page; she makes a picture and gives it to a character, and cannot look at one;
//   a command mixed with other shell text is refused and changes nothing;
// - a web view below the floor is refused with a plain line, and the relay's requests get 503 with it.
// It records the numbers on the way, the core page's longest main-thread block among them, and attaches them, with
// everything the pages logged, to the report.
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { join } from "node:path";
import { Readable } from "node:stream";
import { expect, test, type BrowserContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import {
  CLIENT_DIST,
  CORE_BUNDLE,
  ENDLESS,
  FLOOD,
  FLOOD_TEXT_BYTES,
  PACED,
  PACED_PAUSE_MS,
  PACED_PIECES,
  PAINTED,
  PIECE_PAUSE_MS,
  REPLY_PIECES,
  WIKI,
  WIKI_TEXT,
  now,
  startBed,
  type Bed,
} from "./bed.ts";

test.describe.configure({ mode: "serial" });

/**
 * What the pages show today that a phone build brings, each with why. Anything else an interface answer, a console
 * error or an uncaught error says fails the check. When one of these goes away, take it out.
 */
const KNOWN = {
  answers: [
    {
      match: /^503 GET \/api\/capability-packages\/catalog$/u,
      why: "The phone cannot reach raw.githubusercontent.com when the test simulates a DNS failure.",
    },
  ],
  interfaceConsole: [
    {
      // Linux WebKit (CI) only, as the other browser suites allow it (core-flows.e2e.ts).
      match: /^Viewport argument key "interactive-widget" not recognized and ignored\.$/u,
      why: "The client's viewport asks Android Chrome to resize for the keyboard; WebKitGTK does not know the key.",
    },
    {
      // The browser's own line for each answer above, which the answer list judges.
      match: /^Failed to load resource: the server responded with a status of 503/u,
      why: "The browser's line for an answer already judged above.",
    },
  ],
  coreConsole: [
    {
      // WebKit only, in the policy and floor checks, which inspect the page's workers and open a page of their own.
      match: /^Refused to apply a stylesheet because its hash, its nonce, or 'unsafe-inline' appears in neither/u,
      why: "The core's page has no style; WebKit reports one of its driver's, which the page's policy refuses.",
    },
  ],
};

const MiB = 1024 * 1024;

type Seen = { step: string; page: "core" | "interface"; kind: string; text: string };

let bed: Bed;
let coreContext: BrowserContext;
let uiContext: BrowserContext;
let core: Page;
let ui: Page;
let step = "start";
const seen: Seen[] = [];
const numbers: Record<string, unknown> = {};
/** The core page's longest main-thread block (embedder.mjs) while the core starts, and during the steps named. */
const mainThread: Record<string, unknown> = {};
numbers.mainThread = mainThread;
const made: { chatId?: string; characterId?: string } = {};

function watch(page: Page, name: Seen["page"], origin: () => string) {
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      seen.push({ step, page: name, kind: `console ${message.type()}`, text: message.text().split("\n")[0]! });
    }
  });
  page.on("pageerror", (error) => seen.push({ step, page: name, kind: "pageerror", text: error.message }));
  page.on("crash", () => seen.push({ step, page: name, kind: "pageerror", text: "The page crashed" }));
  // The core page's links to the bed; one that closes on its own is a problem.
  page.on("websocket", (socket) => {
    const path = socket.url().replace(/^ws:\/\/[^/]+/u, "");
    socket.on("socketerror", (error) => seen.push({ step, page: name, kind: "socket", text: `${path} ${error}` }));
    socket.on("close", () => {
      if (!page.isClosed()) seen.push({ step, page: name, kind: "socket", text: `${path} closed` });
    });
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      const path = response.url().replace(origin(), "/");
      seen.push({
        step,
        page: name,
        kind: "answer",
        text: `${response.status()} ${response.request().method()} ${path}`,
      });
    }
  });
  page.on("requestfailed", (request) => {
    const path = request.url().replace(origin(), "/");
    seen.push({
      step,
      page: name,
      kind: "failed",
      text: `${request.method()} ${path} ${request.failure()?.errorText}`,
    });
  });
}

/** What the pages said in `steps` that KNOWN does not name. */
function unknownProblems(steps: string[]) {
  const known = (list: Array<{ match: RegExp }>, text: string) => list.some(({ match }) => match.test(text));
  return seen
    .filter((entry) => steps.includes(entry.step))
    .filter((entry) => {
      if (entry.kind === "pageerror") return true;
      // Reloading the core's page closes its links on purpose.
      if (entry.kind === "socket") return !["reload", "limits restart", "mari restart"].includes(entry.step);
      if (entry.page === "interface" && entry.kind === "answer") return !known(KNOWN.answers, entry.text);
      if (entry.page === "interface" && entry.kind === "console error")
        return !known(KNOWN.interfaceConsole, entry.text);
      if (entry.page === "core" && entry.kind === "console error") return !known(KNOWN.coreConsole, entry.text);
      return false;
    });
}

/**
 * What the interface asks by itself with a POST and the server only reads for: the route takes a list of ids in its body
 * and answers their rows (characters.routes.ts, listSummariesByIds). The interface sends other POSTs by itself too
 * (achievements/track, chats/:id/touch, connections/refresh-local-context, capability-packages/rulesets/language); each of
 * those can save something, so none of them belongs here. Read a route's code before you add it.
 */
const POSTS_THAT_ONLY_READ = new Set(["/api/characters/summaries"]);

/**
 * The same for one step in which the core's page went away after `since` (bed.ts's now()). The interface polls the
 * core every 30 s and reads again after each of Professor Mari's turns. The relay answers 502 to a request the page had
 * not answered by then, and breaks off an answer that had begun (pageGone in relay.ts). Each read cut off accounts for
 * its own 502 and the browser's line for it, or for the browser's line for its own broken answer; a write cut off, or any
 * other 502 or error, on the same path too, is a problem.
 */
function problemsButReadsCutOff(name: string, since: number) {
  const noAnswer = "Failed to load resource: the server responded with a status of 502 (Bad Gateway)";
  const accounted = bed.relay.traced
    .filter((trace) => trace.ended === "gone" && trace.endedAt! >= since)
    .filter(({ method, path }) => method === "GET" || (method === "POST" && POSTS_THAT_ONLY_READ.has(path)))
    .flatMap(({ method, path, headAt }) => {
      const read = `${method} ${path} `;
      if (headAt === null) return [`502 ${method} ${path}`, noAnswer];
      // Each engine has its own words for a broken answer: the ones it gave for this very request.
      const broken = seen.find(
        (entry) =>
          entry.step === name && entry.page === "interface" && entry.kind === "failed" && entry.text.startsWith(read),
      );
      return broken ? [`Failed to load resource: ${broken.text.slice(read.length)}`] : [];
    });
  return unknownProblems([name]).filter((entry) => {
    const at = accounted.indexOf(entry.text);
    if (at >= 0) accounted.splice(at, 1);
    return at < 0;
  });
}

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
const summary = (values: number[]) => ({
  median: Number(median(values).toFixed(2)),
  worst: Number(Math.max(...values).toFixed(2)),
  calls: values.length,
});

/**
 * Closes the first-run notices that stand over the screen: What's new and the
 * chat window's welcome.
 */
async function dismissNotices(page: Page) {
  for (let round = 0; round < 3; round += 1) {
    const button = page.getByRole("button", { name: "Got it", exact: true }).first();
    // A notice may still be moving in, or leave on its own while it is clicked.
    const closed =
      (await button.isVisible()) &&
      (await button.click({ timeout: 5_000 }).then(
        () => true,
        () => false,
      ));
    if (!closed) await page.waitForTimeout(400);
  }
}

/** The help that opens over a chat of a mode the first time, a moment after the chat; Escape closes it. */
async function closeChatHelp(page: Page, wait = 0) {
  const help = page.getByRole("dialog", { name: "Chat help overlay" });
  const open =
    wait > 0
      ? await help.waitFor({ timeout: wait }).then(
          () => true,
          () => false,
        )
      : await help.isVisible();
  if (!open) return;
  await page.keyboard.press("Escape");
  await help.waitFor({ state: "hidden" });
}

/** Opens the Characters panel; its button closes it when it is open already. */
async function openCharacters(page: Page) {
  const create = page.getByRole("button", { name: "Create character", exact: true });
  if (!(await create.isVisible())) {
    await page
      .getByRole("button", { name: /^Characters/u })
      .first()
      .click();
  }
  await create.waitFor();
}

/**
 * The chat's card under Recent chats on Home. It is looked for there alone: the closed Chats sidebar keeps a hidden row
 * with the same name in the page. Until Home's list is drawn that row is the first match on the page, and a click that
 * begins then waits for the hidden row until its time runs out, with the card on screen.
 */
function recentChatCard(page: Page) {
  return page.locator('[data-component="RecentChats"]').getByText("Ada - Roleplay", { exact: true });
}

/** Sends a message in the open chat through its message box. */
async function send(page: Page, text: string) {
  await page.locator("textarea.mari-chat-input-textarea").fill(text);
  await page.getByRole("button", { name: "Send", exact: true }).click();
}

/** Watches the chat's text and keeps each state of the reply that holds `start`, with when it was seen. */
async function watchReply(page: Page, start: string) {
  await page.evaluate((start) => {
    const holder = window as unknown as { __bedReply: Array<{ text: string; at: number }> };
    holder.__bedReply = [];
    const timer = setInterval(() => {
      const text = [...document.querySelectorAll(".mari-message-content")]
        .map((element) => element.textContent ?? "")
        .find((content) => content.includes(start));
      if (text && holder.__bedReply.at(-1)?.text !== text) holder.__bedReply.push({ text, at: performance.now() });
      if (holder.__bedReply.length > 500) clearInterval(timer);
    }, 40);
  }, start);
  return () =>
    page.evaluate(() => (window as unknown as { __bedReply: Array<{ text: string; at: number }> }).__bedReply);
}

/** A request from Node to the relay, read whole: what an interface's request costs end to end, less the browser. */
function getFromRelay(path: string) {
  return new Promise<number>((done, fail) => {
    const started = performance.now();
    httpRequest(new URL(path, bed.interfaceUrl), (response) => {
      response.resume();
      response.on("end", () => done(performance.now() - started));
    })
      .on("error", fail)
      .end();
  });
}

/**
 * Loads the core's page again on the same files, and says how long it took to be ready. The apps end the answer to a
 * change only once it is on disk. The bed's relay does not, so what is still to be written is written first.
 */
async function reloadCore() {
  await bed.relay.flush();
  const opened = Date.now();
  await core.reload();
  await expect(core.locator("#state")).toHaveText(/^The Engine's core is ready/u);
  return Date.now() - opened;
}

function attach(testInfo: TestInfo) {
  return Promise.all([
    testInfo.attach("numbers", { body: JSON.stringify(numbers, null, 2), contentType: "application/json" }),
    testInfo.attach("what the pages said", { body: JSON.stringify(seen, null, 2), contentType: "application/json" }),
  ]);
}

/** Whether the config records no trace of its own here (WebKit), so the bed traces the interface's page. */
const tracesInterface = (testInfo: TestInfo) => testInfo.project.use.trace === "off";

test.beforeAll(async ({ browser }, testInfo) => {
  bed = await startBed();
  coreContext = await browser.newContext();
  uiContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  // Snapshots of the page around each action, and no pictures, which made a failed test's trace 26 MB instead of 4.
  if (tracesInterface(testInfo)) await uiContext.tracing.start({ snapshots: true });
  core = await coreContext.newPage();
  ui = await uiContext.newPage();
  // A random Mini Mari visit can cover "Put them back" and stay open under the pointer (#11839).
  await ui.addInitScript(() => {
    if (window === window.top) sessionStorage.setItem("marinara:chibi-professor-mari-toast-seen", "true");
  });
  // On a holiday, the seasonal greeting opens over Home a moment after the other notices.
  await ui.addLocatorHandler(ui.locator("[data-seasonal-greeting]"), () =>
    ui.getByRole("button", { name: "Keep it", exact: true }).click(),
  );
  watch(core, "core", () => bed.coreUrl);
  watch(ui, "interface", () => bed.interfaceUrl);
  const bundle = readFileSync(CORE_BUNDLE);
  numbers.bundle = { bytes: bundle.byteLength, gzipBytes: gzipSync(bundle).byteLength };
});

test.afterAll(async ({}, testInfo) => {
  // Kept beside the report for the work list of later slices, and for CI's artifacts.
  const out = join("test-results", "web-core-bed");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `${testInfo.project.name}-numbers.json`), `${JSON.stringify(numbers, null, 2)}\n`);
  writeFileSync(join(out, `${testInfo.project.name}-pages.json`), `${JSON.stringify(seen, null, 2)}\n`);
  if (bed) {
    writeFileSync(join(out, `${testInfo.project.name}-exchanges.json`), `${JSON.stringify(bed.relay.traced)}\n`);
  }
  await coreContext?.close();
  await uiContext?.close();
  await bed?.close();
});

test.beforeEach(async ({}, testInfo) => {
  if (tracesInterface(testInfo)) await uiContext.tracing.startChunk({ title: testInfo.title });
});

test.afterEach(async ({}, testInfo) => {
  await attach(testInfo);
  // Only a failed test's trace is kept, as retain-on-failure keeps it in Chromium.
  if (tracesInterface(testInfo)) {
    const failed = testInfo.status !== testInfo.expectedStatus;
    await uiContext.tracing.stopChunk(failed ? { path: testInfo.outputPath("interface-trace.zip") } : {});
  }
});

test("the core starts on empty files, and the interface draws Home with nothing on either page but what is known", async () => {
  step = "home";
  expect([...bed.files.files.keys()]).toEqual([]);
  const opened = Date.now();
  await core.goto(bed.coreUrl);
  await expect(core.locator("#state")).toHaveText(/^The Engine's core is ready \((\d+) ms after the page opened\)\.$/u);
  numbers.coreReadyMs = Date.now() - opened;
  numbers.coreReadyOwnMs = Number(/\((\d+) ms/u.exec((await core.locator("#state").textContent()) ?? "")?.[1]);
  mainThread.start = await bed.measure({ kind: "block" });

  const requests: string[] = [];
  const count = (request: { url(): string }) => void requests.push(request.url());
  ui.on("request", count);
  const catalog = ui.waitForResponse(
    (response) =>
      response.request().method() === "GET" && new URL(response.url()).pathname === "/api/capability-packages/catalog",
  );
  const started = Date.now();
  await ui.goto(bed.interfaceUrl);
  // A phone without data asks for the language first.
  await ui
    .getByRole("dialog", { name: "Choose your language" })
    .getByRole("button", { name: "Continue", exact: true })
    .click();
  await expect(ui.getByRole("button", { name: "Start a new conversation" })).toBeVisible();
  numbers.homeDrawnMs = Date.now() - started;
  // What Home asks for once it is drawn and settles.
  await ui.waitForTimeout(3_000);
  ui.off("request", count);
  const offline = await catalog;
  expect(offline.status()).toBe(503);
  expect(await offline.json()).toMatchObject({ code: "catalog_unreachable" });
  numbers.homeRequests = {
    all: requests.length,
    api: requests.filter((url) => new URL(url).pathname.startsWith("/api/")).length,
  };
  numbers.coreHeapAtHome = (await bed.measureDirect(1, "/api/health")).usedJSHeapSize;
  await ui.getByRole("button", { name: "Skip tutorial", exact: true }).click();
  await ui
    .getByRole("dialog", { name: "Are you new to roleplaying with AI?" })
    .getByRole("button", { name: "No", exact: true })
    .click();
  await dismissNotices(ui);
  expect(unknownProblems(["start", "home"])).toEqual([]);
});

test("the core runs in a worker under the page's own policy: no script or connection outside the page's origin", async () => {
  step = "policy";
  const [worker] = core.workers();
  expect(worker, "the core's page started one worker").toBeTruthy();
  expect(new URL(worker!.url()).pathname).toBe("/core-worker.mjs");
  // A script from data: and a request to another origin, which the policy refuses (index.html) and which would work
  // with none; and new Function, which the core's Ajv needs and the policy allows.
  const tryAll = async (otherOrigin: string) => {
    // A string, so the type check does not look for the module.
    const dataScript: string = "data:text/javascript,export default 1";
    const outcome = (attempt: () => Promise<unknown>) =>
      attempt().then(
        () => "allowed",
        (error: Error) => `refused (${error.name})`,
      );
    return {
      dataScript: await outcome(() => import(dataScript)),
      otherOrigin: await outcome(() => fetch(otherOrigin, { mode: "no-cors" })),
      newFunction: await outcome(async () => new Function("return 1")()),
    };
  };
  const inWorker = await worker!.evaluate(tryAll, bed.interfaceUrl);
  const onPage = await core.evaluate(tryAll, bed.interfaceUrl);
  numbers.workerPolicy = { inWorker, onPage };
  expect(onPage).toEqual({
    dataScript: "refused (TypeError)",
    otherOrigin: "refused (TypeError)",
    newFunction: "allowed",
  });
  expect(inWorker).toEqual(onPage);
  // Each refusal is the policy's, which the engine reports as such.
  const refusals = seen.filter((entry) => entry.step === "policy" && entry.page === "core");
  expect(refusals.length).toBeGreaterThanOrEqual(2);
  expect(
    refusals.every((entry) => /Content Security Policy|Refused to/u.test(entry.text)),
    JSON.stringify(refusals),
  ).toBe(true);
});

test("through the interface: a connection, a character, a chat and a message whose reply streams in and stays", async () => {
  step = "chat";
  await ui.getByRole("button", { name: "Connect a model to start chatting" }).click();
  const add = ui.getByRole("dialog", { name: /^(Add account|Add models to )/u });
  await add.locator('[data-add-connection-service="custom"]').click();
  await add.getByLabel("Server address", { exact: true }).fill(`${bed.provider.origin}/v1`);
  await add.locator("[data-add-connection-connect]").click();
  const connected = ui.getByRole("dialog", { name: /is connected/u });
  await connected.getByRole("checkbox", { name: "Images" }).uncheck();
  await connected.getByRole("button", { name: "Done", exact: true }).click();
  await expect(connected).toHaveCount(0);

  await openCharacters(ui);
  await ui.getByRole("button", { name: "Create character", exact: true }).click();
  const create = ui.getByRole("dialog", { name: /Create character/u });
  await create.getByPlaceholder("Character name…").fill("Ada");
  const createdCharacter = ui.waitForResponse(
    (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/characters",
  );
  await create.getByRole("button", { name: "Create character", exact: true }).click();
  made.characterId = ((await (await createdCharacter).json()) as { id: string }).id;

  await ui.locator('[data-drag-kind="character"]').filter({ hasText: "Ada" }).hover();
  await ui.getByRole("button", { name: "Start a new chat with Ada", exact: true }).click();
  await ui
    .getByRole("dialog", { name: "Choose a chat mode" })
    .getByRole("button", { name: /^Roleplay/u })
    .click();
  await ui.getByText("Name & connection", { exact: true }).waitFor();
  await ui.getByRole("button", { name: "Skip", exact: true }).click();
  await dismissNotices(ui);
  await closeChatHelp(ui, 6_000);
  made.chatId = (await ui.evaluate(() => localStorage.getItem("marinara-active-chat-id"))) ?? undefined;
  expect(made.chatId).toBeTruthy();

  const reply = await watchReply(ui, REPLY_PIECES[0]!);
  const before = bed.relay.traced.length;
  await send(ui, "Hi Ada");
  const whole = REPLY_PIECES.join("");
  await expect(ui.locator(".mari-message-content").filter({ hasText: whole })).toBeVisible({ timeout: 30_000 });
  const states = await reply();
  // The chat grew as the reply came, and the relay passed the core's answer on in pieces as the provider sent them.
  expect(states.length, JSON.stringify(states)).toBeGreaterThanOrEqual(3);
  const generate = bed.relay.traced.slice(before).find((trace) => trace.path.startsWith("/api/generate"));
  expect(generate?.ended).toBe("end");
  const times = generate!.pieces.map(([at]) => at);
  expect(times.length).toBeGreaterThanOrEqual(REPLY_PIECES.length);
  expect(times.at(-1)! - times[0]!).toBeGreaterThanOrEqual((REPLY_PIECES.length - 1) * PIECE_PAUSE_MS * 0.75);
  numbers.replyFirstPieceMs = times[0]! - generate!.startedAt;

  // Opened again from Home.
  await closeChatHelp(ui);
  await ui.getByRole("button", { name: "Home", exact: true }).first().click();
  await expect(ui.getByRole("button", { name: "Start a new conversation" })).toBeVisible();
  await recentChatCard(ui).click();
  await expect(ui.locator(".mari-message-content").filter({ hasText: whole })).toBeVisible();
  await expect(ui.locator(".mari-message-content").filter({ hasText: "Hi Ada" })).toBeVisible();
  expect(unknownProblems(["chat"])).toEqual([]);
});

test("Stop during a streamed reply reaches the core: the provider sees its request end", async () => {
  step = "stop";
  const calls = bed.provider.calls.length;
  await closeChatHelp(ui);
  await send(ui, `${ENDLESS} keep going`);
  await expect
    .poll(() => bed.provider.calls.slice(calls).find((call) => call.prompt.includes(ENDLESS))?.sentAt.length ?? 0)
    .toBeGreaterThanOrEqual(3);
  const call = bed.provider.calls.slice(calls).find((entry) => entry.prompt.includes(ENDLESS))!;
  expect(call.ended).toBeNull();
  const stopped = Date.now();
  await ui.getByRole("button", { name: "Stop generating", exact: true }).click();
  await expect.poll(() => call.ended, { timeout: 10_000 }).toBe("left");
  numbers.stopReachedProviderMs = Date.now() - stopped;
  expect(unknownProblems(["stop"])).toEqual([]);
});

test("a character's avatar goes up, and comes back unchanged", async () => {
  step = "avatar";
  // The client's own favicon.
  const picture = readFileSync(join(CLIENT_DIST, "favicon.png"));
  await closeChatHelp(ui);
  await openCharacters(ui);
  await ui.locator('[data-drag-kind="character"]').filter({ hasText: "Ada" }).click();
  const upload = ui.getByRole("button", { name: "Upload avatar" }).first();
  await upload.waitFor();
  const chooser = ui.waitForEvent("filechooser");
  const stored = ui.waitForResponse(
    (response) => response.request().method() !== "GET" && /\/api\/.*avatar/u.test(new URL(response.url()).pathname),
  );
  const served = ui.waitForResponse((response) => /^\/api\/avatars\/file\//u.test(new URL(response.url()).pathname));
  await upload.click();
  await (await chooser).setFiles({ name: "ada.png", mimeType: "image/png", buffer: picture });
  const up = await stored;
  expect(up.ok(), `${up.status()} ${await up.text()}`).toBe(true);
  const back = await served;
  expect(back.status()).toBe(200);
  expect(Buffer.from(await back.body()).equals(picture)).toBe(true);
  expect(unknownProblems(["avatar"])).toEqual([]);
});

test("the core's page reloaded on the same files finds the chat, and the interface carries on without a reload", async () => {
  step = "reload";
  await ui.evaluate(() => Object.assign(window, { __bedStillHere: true }));
  const left = now();
  numbers.coreReloadReadyMs = await reloadCore();
  await closeChatHelp(ui);
  await ui.getByRole("button", { name: "Home", exact: true }).first().click();
  await recentChatCard(ui).click();
  const whole = REPLY_PIECES.join("");
  await expect(ui.locator(".mari-message-content").filter({ hasText: whole }).first()).toBeVisible();
  await send(ui, "Still there?");
  await expect(ui.locator(".mari-message-content").filter({ hasText: whole })).toHaveCount(2, { timeout: 30_000 });
  expect(await ui.evaluate(() => (window as unknown as { __bedStillHere?: boolean }).__bedStillHere)).toBe(true);
  expect(problemsButReadsCutOff("reload", left)).toEqual([]);
});

test("a request time limit changed in Settings is saved, and is there after the core starts again", async () => {
  step = "limits";
  // The button opens Settings and closes it again.
  const settings = ui.getByRole("button", { name: /^Settings/u }).first();
  const search = ui.getByRole("searchbox", { name: "Search all settings", exact: true });
  const limit = ui.getByRole("textbox", { name: "Text generation", exact: true });
  const openLimits = async () => {
    await settings.click();
    await search.fill("request timeouts");
    await ui.getByRole("button", { name: /Advanced › Request timeouts/u }).click();
  };
  const closeSettings = async () => {
    await settings.click();
    await expect(limit).toBeHidden();
  };
  await openLimits();
  await expect(limit).toHaveValue("300");
  await limit.fill("1234");
  await limit.blur();
  await ui.getByRole("button", { name: "Save timeouts", exact: true }).click();
  await expect(ui.getByText(/^Timeouts saved\. Close the app and open it again/u)).toBeVisible();
  await closeSettings();
  expect(unknownProblems(["limits"])).toEqual([]);

  step = "limits restart";
  const left = now();
  await reloadCore();
  // Loaded again, so that the limit comes from the core and not from what the page remembers.
  await ui.reload();
  await openLimits();
  await expect(limit).toHaveValue("1234");
  await closeSettings();
  expect(problemsButReadsCutOff("limits restart", left)).toEqual([]);
});

test("hiding the core's page writes what was pending into the files at once", async () => {
  step = "hidden";
  const marker = `Flushed on hiding ${Date.now()}`;
  const decoder = new TextDecoder();
  const holding = () =>
    [...bed.files.files].filter(([, bytes]) => decoder.decode(bytes).includes(marker)).map(([path]) => path);
  const status = await ui.evaluate(
    (name) =>
      fetch("/api/lorebooks/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name }),
      }).then((response) => response.status),
    marker,
  );
  expect(status).toBe(200);
  // The store writes 750 ms after a change unless asked sooner.
  expect(holding()).toEqual([]);
  const events = bed.relay.events.length;
  await core.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect
    .poll(() => bed.relay.events.slice(events).find((event) => event.message.t === "flushed")?.message)
    .toEqual({ t: "flushed", cause: "hidden" });
  expect(holding().length).toBeGreaterThan(0);
  await core.evaluate(() => {
    delete (document as unknown as { visibilityState?: string }).visibilityState;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(unknownProblems(["hidden"])).toEqual([]);
});

/** Makes a chat with Ada through the interface's page, for answers the chat on screen should not hold. */
function makeChat(name: string) {
  return ui.evaluate(
    async ({ name, characterId }) => {
      const response = await fetch("/api/chats/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, mode: "roleplay", characterIds: [characterId] }),
      });
      return ((await response.json()) as { id: string }).id;
    },
    { name, characterId: made.characterId! },
  );
}

test("a 20 MiB upload and download pass through whole", async () => {
  step = "bytes";
  const chatId = await makeChat("Twenty MiB");
  await bed.measure({ kind: "block" });
  const up = await ui.evaluate(
    async ({ chatId, size }) => {
      const line = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
      const content = Array.from({ length: size / 64 }, (_, index) =>
        `${index.toString(36)}|${line}`.slice(0, 64),
      ).join("");
      (window as unknown as { __bedContent: string }).__bedContent = content;
      const started = performance.now();
      const posted = await fetch(`/api/chats/${chatId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "user", content }),
      });
      // Its answer carries the message back whole, so it is read too, as the interface reads its answers.
      await posted.arrayBuffer();
      return { posted: posted.status, uploadMs: performance.now() - started };
    },
    { chatId, size: 20 * MiB },
  );
  mainThread.upload20MiB = await bed.measure({ kind: "block" });
  const down = await ui.evaluate(async (chatId) => {
    const content = (window as unknown as { __bedContent: string }).__bedContent;
    const digest = async (text: string) =>
      [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    const started = performance.now();
    const answer = await fetch(`/api/chats/${chatId}/messages`);
    const text = await answer.text();
    const downloadMs = performance.now() - started;
    const rows = JSON.parse(text) as Array<{ content: string }>;
    const back = rows.find((row) => row.content.length === content.length)?.content ?? "";
    const removed = await fetch(`/api/chats/${chatId}?force=true`, { method: "DELETE" });
    return {
      got: answer.status,
      removed: removed.status,
      bytes: new TextEncoder().encode(text).byteLength,
      same: (await digest(back)) === (await digest(content)),
      downloadMs,
    };
  }, chatId);
  mainThread.download20MiB = await bed.measure({ kind: "block" });
  const moved = { ...up, ...down };
  expect(moved).toMatchObject({ posted: 200, got: 200, same: true });
  expect(moved.bytes).toBeGreaterThan(20 * MiB);
  const rate = (bytes: number, ms: number) => Number((bytes / MiB / (ms / 1000)).toFixed(1));
  numbers.upload20MiB = { ms: Math.round(moved.uploadMs), mibPerSecond: rate(20 * MiB, moved.uploadMs) };
  numbers.download20MiB = { ms: Math.round(moved.downloadMs), mibPerSecond: rate(moved.bytes, moved.downloadMs) };
  numbers.deleteChatStatus = moved.removed;
  expect(unknownProblems(["bytes"])).toEqual([]);
});

test("a 200 MiB archive goes up with a few MiB of it at most in the core's page", async () => {
  step = "archive";
  // The profile import writes its upload to the app's storage, then answers 400, since these bytes are no archive. What
  // the relay sent and the storage has not been given yet is in the page.
  const PATH = "/api/backup/import-profile?preview=true";
  const MOST_HELD = 8 * MiB;
  const block = Buffer.alloc(MiB, "An archive of a phone's whole library. ");
  const SIZE = 200 * MiB;
  const boundary = "----bed-archive";
  const head = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="profile.zip"\r\n\r\n`;
  const tail = `\r\n--${boundary}--\r\n`;
  const [sentHash, writtenHash] = [createHash("sha256"), createHash("sha256")];
  const { files } = bed;
  const writePart = files.writePart;
  let written = 0;
  let held = 0;
  files.writePart = (path, position, bytes) => {
    if (path.endsWith("/profile.zip")) {
      held = Math.max(held, bed.relay.traced.findLast((exchange) => exchange.path === PATH)!.sent - written);
      written += bytes.byteLength;
      writtenHash.update(bytes);
    }
    return writePart.call(files, path, position, bytes);
  };
  try {
    const started = performance.now();
    const answer = await new Promise<{ status: number; text: string }>((done, fail) => {
      const upload = httpRequest(
        new URL(PATH, bed.interfaceUrl),
        {
          method: "POST",
          headers: {
            "content-type": `multipart/form-data; boundary=${boundary}`,
            "content-length": head.length + SIZE + tail.length,
          },
        },
        async (response) => {
          let text = "";
          for await (const chunk of response) text += chunk;
          done({ status: response.statusCode!, text });
        },
      );
      upload.on("error", fail);
      const parts = function* () {
        yield head;
        for (let at = 0; at < SIZE; at += MiB) {
          sentHash.update(block);
          yield block;
        }
        yield tail;
      };
      Readable.from(parts()).pipe(upload);
    });
    const ms = Math.round(performance.now() - started);
    expect(answer).toMatchObject({ status: 400, text: expect.stringContaining("Invalid profile export") });
    expect(written).toBe(SIZE);
    expect(writtenHash.digest("hex")).toBe(sentHash.digest("hex"));
    numbers.upload200MiBArchive = { ms, heldInPage: held };
    expect(held).toBeLessThan(MOST_HELD);
  } finally {
    files.writePart = writePart;
  }
  expect(unknownProblems(["archive"])).toEqual([]);
});

test("file calls through the worker cost little more than on the page, and their bytes are transferred", async () => {
  step = "hop";
  // Files outside the data folder, put in the app's storage directly: a small one, a 20 MiB one and a folder of 3,000.
  const FOLDER = "/bed-hop";
  const ENTRIES = 3000;
  bed.files.folders.add(FOLDER);
  bed.files.folders.add(`${FOLDER}/many`);
  bed.files.files.set(`${FOLDER}/small.json`, new Uint8Array(1024).fill(7));
  bed.files.files.set(`${FOLDER}/big.bin`, new Uint8Array(20 * MiB).fill(9));
  for (let index = 0; index < ENTRIES; index += 1)
    bed.files.files.set(`${FOLDER}/many/${index}.json`, new Uint8Array(16));
  try {
    type Hop = {
      onPage: Record<string, number[]>;
      throughWorker: Record<string, number[]>;
      transfers: Record<"page" | "worker", { sent: number; detached: number }>;
    };
    const hop = await bed.measure<Hop>({
      kind: "hop",
      calls: [
        { name: "small read", op: "read", args: [`${FOLDER}/small.json`], n: 50 },
        { name: "20 MiB read", op: "read", args: [`${FOLDER}/big.bin`], n: 3 },
        { name: "20 MiB write", op: "write", args: [`${FOLDER}/written.bin`], size: 20 * MiB, n: 3 },
        { name: `list of ${ENTRIES + 4}+`, op: "list", args: [], n: 5 },
      ],
    });
    // Every buffer that crossed left its sender detached: the page's reads and the worker's writes.
    expect(hop.transfers.page.sent).toBeGreaterThanOrEqual(53);
    expect(hop.transfers.worker.sent).toBeGreaterThanOrEqual(3);
    expect(hop.transfers.page.detached).toBe(hop.transfers.page.sent);
    expect(hop.transfers.worker.detached).toBe(hop.transfers.worker.sent);
    expect([...bed.files.files.get(`${FOLDER}/written.bin`)!.subarray(0, 4)]).toEqual([0x82, 0x82, 0x82, 0x82]);
    numbers.fileHop = {
      transfers: hop.transfers,
      ms: Object.fromEntries(
        Object.keys(hop.onPage).map((name) => [
          name,
          { onPage: summary(hop.onPage[name]!), throughWorker: summary(hop.throughWorker[name]!) },
        ]),
      ),
    };
  } finally {
    for (const path of [...bed.files.files.keys()]) if (path.startsWith(`${FOLDER}/`)) bed.files.files.delete(path);
    bed.files.folders.delete(`${FOLDER}/many`);
    bed.files.folders.delete(FOLDER);
  }
  expect(unknownProblems(["hop"])).toEqual([]);
});

/**
 * Asks for a reply to `word` ("[flood]" unless given) in `chatId` from the interface's page; with `slow`, it reads one
 * piece and waits.
 */
async function flood(chatId: string, slow: boolean, word = FLOOD) {
  const posted = await ui.evaluate(
    ({ chatId, word }) =>
      fetch(`/api/chats/${chatId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: "user", content: `${word} tell me everything` }),
      }).then((response) => response.status),
    { chatId, word },
  );
  expect(posted).toBe(200);
  const calls = bed.provider.calls.length;
  await ui.evaluate(
    ({ chatId, slow }) => {
      const holder = window as unknown as Record<string, unknown>;
      holder.__bedRead = !slow;
      holder.__bedStream = (async () => {
        const started = performance.now();
        const response = await fetch("/api/generate/", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chatId }),
        });
        const reader = response.body!.getReader();
        let bytes = 0;
        let tail = "";
        for (;;) {
          if (bytes > 0 && !holder.__bedRead) {
            await new Promise((resume) => setTimeout(resume, 50));
            continue;
          }
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          tail = (tail + new TextDecoder().decode(value)).slice(-200);
        }
        return { bytes, ms: performance.now() - started, status: response.status, tail };
      })();
    },
    { chatId, slow },
  );
  const call = async () => {
    await expect.poll(() => bed.provider.calls.slice(calls).some((entry) => entry.prompt.includes(word))).toBe(true);
    return bed.provider.calls.slice(calls).find((entry) => entry.prompt.includes(word))!;
  };
  const read = () =>
    ui.evaluate(() => {
      const holder = window as unknown as { __bedRead: boolean; __bedStream: Promise<unknown> };
      holder.__bedRead = true;
      return holder.__bedStream as Promise<{ bytes: number; ms: number; status: number; tail: string }>;
    });
  return { call, read };
}

test("a long streamed reply passes through whole, and the page holds little of one the interface reads slowly", async () => {
  step = "stream";
  const chatId = await makeChat("Flood");
  // The core sends the text on as small token events, so its answer is several times the provider's.
  const least = FLOOD_TEXT_BYTES * 4;
  await bed.measure({ kind: "block" });
  const fast = await flood(chatId, false);
  const whole = await fast.read();
  mainThread.streamedReply = await bed.measure({ kind: "block" });
  expect(whole.status).toBe(200);
  expect(whole.bytes).toBeGreaterThan(least);
  expect((await fast.call()).ended).toBe("finished");
  const streamed = bed.relay.traced.findLast((trace) => trace.path.startsWith("/api/generate"))!;
  numbers.streamedReply = {
    providerTextBytes: FLOOD_TEXT_BYTES,
    answerBytes: whole.bytes,
    pieces: streamed.pieces.length,
    ms: Math.round(whole.ms),
    mibPerSecond: Number((whole.bytes / MiB / (whole.ms / 1000)).toFixed(2)),
  };

  // What the page holds already (an answer the interface is still reading, the events stream); asking resets the peak.
  const before = await bed.relay.stats();
  const slow = await flood(chatId, true);
  const provider = await slow.call();
  // The generate route waits for room, so the provider finishes once the rest of its reply fits in the sockets' buffers
  // or, with an interface that takes nothing for 30 s, once the route goes on without waiting.
  await expect.poll(() => provider.ended, { timeout: 60_000 }).toBe("finished");
  await ui.waitForTimeout(1_000);
  const exchange = bed.relay.traced.findLast((trace) => trace.path.startsWith("/api/generate"))!;
  const relayed = exchange.pieces.reduce((sum, [, bytes]) => sum + bytes, 0);
  const held = await bed.relay.stats();
  const after = await slow.read();
  numbers.slowReader = {
    answerBytes: after.bytes,
    relayGotWhileUnreadBytes: relayed,
    pageHeldBytes: held.heldBytes - before.heldBytes,
    pagePeakHeldBytes: held.peakHeldBytes - before.heldBytes,
    // The rest of the answer: what is in the core's own queue, and what the generate route has not written yet.
    notAtPageBytes: after.bytes - relayed - (held.heldBytes - before.heldBytes),
    openExchanges: held.open,
  };
  // While the interface did not read, the page held at most a piece and one read of the core's answer, and sent only
  // the pieces the relay asked for (the relay breaks the answer off on any other).
  // How much the relay took meanwhile is the interface's connection's to say, not the page's. Now that the pieces are
  // joined it takes what its buffers hold: about 3.4 MB of this answer in Chromium on a Mac, and the whole answer in
  // WebKit, whose fetch reads a body whether or not the page does. Then it all came.
  expect(after.bytes).toBeGreaterThan(least);
  expect(held.peakHeldBytes - before.heldBytes).toBeLessThanOrEqual(MiB);
  expect(exchange.ended).toBe("end");
  expect(unknownProblems(["stream"])).toEqual([]);
});

test("a reply paced at 100 ms reaches the relay piece by piece, each as the provider sends it", async () => {
  step = "paced";
  const chatId = await makeChat("Paced");
  const paced = await flood(chatId, false, PACED);
  const whole = await paced.read();
  expect(whole.status).toBe(200);
  const call = await paced.call();
  expect(call.ended).toBe("finished");
  const exchange = bed.relay.traced.findLast((trace) => trace.path.startsWith("/api/generate"))!;
  expect(exchange.ended).toBe("end");
  // Each of the provider's pieces, from its write to the first piece the relay got after it: none waits for the next.
  const delays = call.sentAt.slice(0, PACED_PIECES).map((sent) => {
    const arrived = exchange.pieces.find(([at]) => at >= sent)?.[0];
    return arrived === undefined ? Infinity : arrived - sent;
  });
  numbers.pacedReply = {
    pieces: PACED_PIECES,
    apartMs: PACED_PAUSE_MS,
    firstPieceMs: Number((exchange.pieces[0]![0] - exchange.startedAt).toFixed(1)),
    delayMs: { ...summary(delays), each: delays.map((delay) => Number(delay.toFixed(1))) },
    relayPieces: exchange.pieces.length,
  };
  // A piece kept for the next would wait the whole pause; a busy machine delays one by tens of milliseconds.
  expect(Math.max(...delays)).toBeLessThan(PACED_PAUSE_MS);
  expect(unknownProblems(["paced"])).toEqual([]);
});

test("Professor Mari answers a question with no runtime chosen, on Classic, and the stored choice stays", async () => {
  step = "mari";
  const api = (path: string) => new URL(`/api/${path}`, bed.interfaceUrl);
  const [connection] = (await (await fetch(api("connections"))).json()) as Array<{ id: string }>;
  // She asks for a connection of her own first, on a computer as here.
  const chosen = await fetch(api("app-settings/feature-model-connections"), {
    method: "PUT",
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify({ mariConnectionId: connection!.id }),
  });
  expect(chosen.status).toBe(200);
  await ui.goto(bed.interfaceUrl);
  const mari = await askMari("What is a lorebook?");
  await expect(mari.getByText(REPLY_PIECES.join(""), { exact: true })).toBeVisible({ timeout: 30_000 });
  const status = await fetch(api(`professor-mari/workspace/status?connectionId=${connection!.id}`));
  // The first start stores Pi, which this build does not have, and a computer that gets the data still finds it.
  expect(await status.json()).toMatchObject({
    runtimeSelected: "pi",
    runtimeActive: "classic",
    piConsecutiveFailures: 0,
    error: null,
  });
  expect(unknownProblems(["mari"])).toEqual([]);
});

/** An answer of the core through the relay, for what the interface does not show. */
async function answerOf(path: string, method = "GET", body?: unknown) {
  const response = await fetch(new URL(`/api/${path}`, bed.interfaceUrl), {
    method,
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  expect(response.ok, `${method} ${path}: ${response.status}`).toBe(true);
  return (await response.json()) as unknown;
}
const personas = async () =>
  ((await answerOf("characters/personas/list")) as Array<{ name: string }>).map(({ name }) => name).sort();
/** What Professor Mari does when she is asked for `name`: she reads the handbook on personas and saves one. */
const makesPersona = (name: string) => [
  { name: "app_data", arguments: { action: "skill.get", id: "builtin-characters" } },
  {
    name: "app_data",
    arguments: { action: "persona.create", data: { name, description: "Repairs clocks." }, reason: name, apply: true },
  },
];
/**
 * Asks her in the interface and gives her pane. Asks once her last turn is over, as a person who read her answer does: in a
 * failed run in WebKit the question was typed while a turn ended, and the field was empty when the keys that send it came.
 * Her window also moves the focus while it opens, and text typed in that moment is lost, so it is typed until it stays.
 */
async function askMari(question: string) {
  const mari = ui.locator('[data-component="GlobalOmnibar.Mari"]');
  if (!(await mari.isVisible())) {
    await ui.getByRole("button", { name: "Home", exact: true }).first().click();
    await ui.getByRole("button", { name: "Ask Professor Mari", exact: true }).click();
  }
  const composer = mari.getByPlaceholder("Ask Professor Mari… @ to link, / for commands");
  // Stop stands where Send does for as long as she works.
  await expect(mari.getByRole("button", { name: "Stop Professor Mari", exact: true })).toHaveCount(0, {
    timeout: 30_000,
  });
  await expect(async () => {
    await composer.fill(question);
    await expect(composer).toHaveValue(question, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await composer.press("Control+Enter");
  return mari;
}

/**
 * Waits until her window has saved that her newest run was seen, so that a restart of the core cuts no such save off. The
 * window saves the run's id once it reads that the run is over, which can be a second after her answer is whole. The save
 * for the run before can still go out after the next question is asked, so the saved id has to be the newest run's.
 */
async function newestRunMarkedSeen() {
  const mark = async () => {
    const { latestRun } = (await answerOf("professor-mari/workspace/status")) as {
      latestRun: { id: string; chatId: string } | null;
    };
    if (!latestRun) return "she has run nothing since the core started";
    const path = `app-settings/professor-mari-seen-run:${latestRun.chatId}`;
    const { value } = (await answerOf(path)) as { value: string | null };
    if (value !== latestRun.id) return "the saved id is not her newest run's";
    const saving = bed.relay.traced.some(
      (trace) => trace.method === "PUT" && trace.path === `/api/${path}` && trace.ended === null,
    );
    return saving ? "a save is still open" : "saved";
  };
  await expect.poll(mark, { timeout: 30_000 }).toBe("saved");
}

/**
 * Types into her field from before `card` arrives until a third of a second after it, as a person who writes the next
 * question while she works, and checks that the field kept every letter and the focus (#11482).
 */
async function typeWhileItArrives(mari: Locator, card: Locator) {
  const composer = mari.getByPlaceholder("Ask Professor Mari… @ to link, / for commands");
  await composer.fill("");
  let typed = "";
  let shown = 0;
  const until = Date.now() + 30_000;
  while (shown < 10 && Date.now() < until) {
    const letter = String.fromCharCode(97 + (typed.length % 26));
    typed += letter;
    await ui.keyboard.type(letter, { delay: 30 });
    if (shown > 0 || (await card.isVisible())) shown += 1;
  }
  await expect(card).toBeVisible();
  await expect(composer).toHaveValue(typed);
  await expect(composer).toBeFocused();
}

test("Professor Mari saves a persona: it is on her Changes page, outlasts a restart of the core, and Undo removes it", async () => {
  step = "mari saves";
  expect(await personas()).toEqual([]);
  bed.provider.mariCommands.set("Make me a persona who repairs clocks.", makesPersona("Iris"));
  const mari = await askMari("Make me a persona who repairs clocks.");
  await expect.poll(personas, { timeout: 30_000 }).toEqual(["Iris"]);
  await expect(mari.getByText("You can try again.")).toHaveCount(0);
  await ui.getByRole("tab", { name: /^Changes/u }).click();
  const undo = mari.getByRole("button", { name: "Undo the change to Iris" });
  await expect(undo).toBeVisible();
  await newestRunMarkedSeen();

  step = "mari restart";
  const left = now();
  const history = async () =>
    ((await answerOf("professor-mari/workspace/history")) as Array<{ reason: string }>).map(({ reason }) => reason);
  expect(await history()).toEqual(["Iris"]);
  await reloadCore();
  expect(await history()).toEqual(["Iris"]);
  expect(await personas()).toEqual(["Iris"]);
  await undo.click();
  await expect.poll(personas).toEqual([]);
  await expect(undo).toHaveCount(0);
  expect(unknownProblems(["mari saves"])).toEqual([]);
  expect(problemsButReadsCutOff("mari restart", left)).toEqual([]);
});

test("in Manual mode Professor Mari's change waits: Apply saves it, Don't apply drops it", async () => {
  step = "mari manual";
  await answerOf("professor-mari/workspace/permissions-mode", "PUT", { mode: "manual" });
  bed.provider.mariCommands.set("Make me a persona who sails.", makesPersona("Mona"));
  bed.provider.mariCommands.set("Make me a persona who bakes.", makesPersona("Otto"));
  // The handbook she reads beside the change comes first, and she is told to send the change again (#11470).
  const sendsAgain = (name: string) =>
    bed.provider.mariCommands.set("The change beside them is not held", makesPersona(name).slice(1));
  sendsAgain("Mona");
  const mari = await askMari("Make me a persona who sails.");
  const apply = mari.getByRole("button", { name: "Apply", exact: true });
  await expect(apply).toBeVisible({ timeout: 30_000 });
  expect(await personas()).toEqual([]);
  await apply.click();
  await expect.poll(personas, { timeout: 30_000 }).toEqual(["Mona"]);
  await expect(apply).toHaveCount(0);
  await expect(mari.getByText("Done. I applied the change you accepted.", { exact: true })).toBeVisible({
    timeout: 30_000,
  });

  sendsAgain("Otto");
  await askMari("Make me a persona who bakes.");
  await expect(apply).toBeVisible({ timeout: 30_000 });
  await mari.getByRole("button", { name: "Don't apply", exact: true }).click();
  await expect(apply).toHaveCount(0);
  await expect(mari.getByText(REPLY_PIECES.join(""), { exact: true }).last()).toBeVisible({ timeout: 30_000 });
  expect(await personas()).toEqual(["Mona"]);
  expect(unknownProblems(["mari manual"])).toEqual([]);
});

/** One of Professor Mari's `mari` commands, as she sends it. */
const mariCommand = (command: string) => [{ name: "bash", arguments: { command } }];

/** What her last step read back, as the provider got it with her next request. */
const readBack = () => bed.provider.calls.at(-1)?.prompt ?? "";

test("a step of Professor Mari's that a phone lacks says so, with no offer to try again", async () => {
  step = "mari lacks";
  await answerOf("professor-mari/workspace/permissions-mode", "PUT", { mode: "auto" });
  const write = { name: "write", arguments: { path: "fonts/clock.css", content: "body {}" } };
  bed.provider.mariCommands.set("Add a stylesheet file.", [write]);
  const mari = await askMari("Add a stylesheet file.");
  const lacking = mari.getByText("That isn't available on this device.");
  await expect(lacking).toBeVisible({ timeout: 30_000 });
  // A `mari` command that reads a file is refused the same way; the value goes in the command itself instead.
  const fromFile = mariCommand("mari themes create --name Clock --css-file fonts/clock.css --apply");
  bed.provider.mariCommands.set("Make a theme from that file.", fromFile);
  await askMari("Make a theme from that file.");
  await expect.poll(readBack, { timeout: 30_000 }).toContain("give JSON or CSS in the command itself (--json, --css)");
  // The line is under her last answer alone.
  await expect(lacking).toBeVisible({ timeout: 30_000 });
  await expect(mari.getByText("You can try again.")).toHaveCount(0);
  expect(unknownProblems(["mari lacks"])).toEqual([]);
});

test("Professor Mari deletes a character, a persona and a lorebook with a mari command, each only once Delete is chosen", async () => {
  step = "mari deletes";
  const make = async (path: string, body: object) => ((await answerOf(path, "POST", body)) as { id: string }).id;
  const character = await make("characters", { data: { name: "Corin" } });
  const persona = await make("characters/personas", { name: "Petra" });
  const lorebook = await make("lorebooks", { name: "Tower lore" });
  await make(`lorebooks/${lorebook}/entries`, { name: "Bell", content: "It rings.", keys: ["bell"] });
  const there = async (path: string) => (await fetch(new URL(`/api/${path}`, bed.interfaceUrl))).status === 200;
  const deletions = [
    ["Corin", `characters/${character}`, `mari characters delete ${character} --apply`],
    ["Petra", `characters/personas/${persona}`, `mari personas delete ${persona} --apply`],
    ["Tower lore", `lorebooks/${lorebook}`, `mari lorebooks delete ${lorebook} --cascade --apply`],
  ] as const;
  for (const [name, path, command] of deletions) {
    bed.provider.mariCommands.set(`Delete ${name}.`, mariCommand(command));
    // A delete hides the record and waits in the chat, as on a computer: Put it back restores it.
    const mari = await askMari(`Delete ${name}.`);
    const putBack = mari.getByRole("button", { name: /^Put (?:it|them) back$/u });
    await expect(putBack).toBeVisible({ timeout: 30_000 });
    expect(await there(path), `${name} is hidden`).toBe(false);
    await putBack.click();
    await expect.poll(() => there(path), { timeout: 30_000 }).toBe(true);
    await expect(putBack).toHaveCount(0);
  }
  const entries = (await answerOf(`lorebooks/${lorebook}/entries`)) as Array<{ content: string }>;
  expect(entries.map(({ content }) => content)).toEqual(["It rings."]);

  // In Manual mode the command itself waits first: nothing is touched before Apply.
  await answerOf("professor-mari/workspace/permissions-mode", "PUT", { mode: "manual" });
  for (const [name, path] of deletions) {
    const mari = await askMari(`Delete ${name}.`);
    const apply = mari.getByRole("button", { name: "Apply", exact: true });
    await expect(apply).toBeVisible({ timeout: 30_000 });
    expect(await there(path), `${name} before Apply`).toBe(true);
    await apply.click();
    // Each message has a Delete too, an icon with no text.
    const remove = mari.getByRole("button", { name: "Delete", exact: true }).filter({ hasText: "Delete" });
    await typeWhileItArrives(mari, remove);
    await remove.click();
    await expect(remove).toHaveCount(0);
    expect(await there(path), `${name} is deleted`).toBe(false);
  }
  await answerOf("professor-mari/workspace/permissions-mode", "PUT", { mode: "auto" });
  expect(unknownProblems(["mari deletes"])).toEqual([]);
});

test("Professor Mari reads a wiki page on a phone, over the app's HTTP", async () => {
  step = "mari wiki";
  const question = "What does the wiki say about the clock tower?";
  bed.provider.mariCommands.set(question, mariCommand(`mari wiki get-page --page-url ${WIKI}/wiki/Clock_Tower`));
  const mari = await askMari(question);
  await expect.poll(readBack, { timeout: 30_000 }).toContain(WIKI_TEXT);
  await expect(mari.getByText("You can try again.")).toHaveCount(0);
  expect(unknownProblems(["mari wiki"])).toEqual([]);
});

test("Professor Mari makes a picture on a phone and gives it to a character, and says plainly that she cannot look at one", async () => {
  step = "mari pictures";
  await answerOf("connections", "POST", {
    name: "Painter",
    provider: "image_generation",
    imageGenerationSource: "openai",
    baseUrl: `${bed.provider.origin}/v1`,
    apiKey: "bed-key",
    model: "bed-painter",
  });
  const { id: character } = (await answerOf("characters", "POST", { data: { name: "Sitter" } })) as { id: string };
  bed.provider.mariCommands.set(
    "Paint the sitter.",
    mariCommand("mari images generate --prompt 'A clock' --connection Painter"),
  );
  const mari = await askMari("Paint the sitter.");
  type Asset = { id: string; url: string };
  const assets = async () =>
    (
      (await answerOf("professor-mari/workspace/db/command", "POST", { argv: ["images", "list", "assets"] })) as {
        output: Asset[];
      }
    ).output;
  await expect.poll(async () => (await assets()).length, { timeout: 30_000 }).toBe(1);
  const [asset] = await assets();

  const target = `--target character-avatar --character ${character} --apply`;
  bed.provider.mariCommands.set("Use the picture.", mariCommand(`mari images assign --asset ${asset!.id} ${target}`));
  await askMari("Use the picture.");
  const avatar = async () => ((await answerOf(`characters/${character}`)) as { avatarPath: string | null }).avatarPath;
  await expect.poll(avatar, { timeout: 30_000 }).not.toBeNull();
  const shown = await fetch(new URL((await avatar())!, bed.interfaceUrl));
  expect(Buffer.from(await shown.arrayBuffer()).toString("base64")).toBe(PAINTED);
  await expect(mari.getByText("You can try again.")).toHaveCount(0);

  bed.provider.mariCommands.set("Look at the picture.", mariCommand(`mari images look ${asset!.id}`));
  await askMari("Look at the picture.");
  await expect.poll(readBack, { timeout: 30_000 }).toContain("Looking at images is not available on this device.");
  await expect(mari.getByText("You can try again.")).toHaveCount(0);
  expect(unknownProblems(["mari pictures"])).toEqual([]);
});

test("a mari command mixed with other shell text is refused on a phone, and changes nothing", async () => {
  step = "mari mixed";
  const { id } = (await answerOf("characters", "POST", { data: { name: "Bystander" } })) as { id: string };
  const command = `mari characters delete ${id} --apply && mari characters list`;
  bed.provider.mariCommands.set("Delete the bystander and list the rest.", mariCommand(command));
  const mari = await askMari("Delete the bystander and list the rest.");
  await expect.poll(readBack, { timeout: 30_000 }).toContain("or a mari command sent alone instead.");
  // Her answer is whole, so the step says that it failed and no line offers another try.
  await expect(mari.locator('.mari-work-timeline[data-active="false"]').last()).toContainText("1 failed", {
    timeout: 30_000,
  });
  await expect(mari.getByText("You can try again.")).toHaveCount(0);
  expect(await answerOf(`characters/${id}`)).toMatchObject({ id });
  expect(unknownProblems(["mari mixed"])).toEqual([]);
});

test("numbers: a request through the relay against a direct call of the core", async () => {
  step = "numbers";
  const direct = await bed.measureDirect(200, "/api/health");
  const relayedTimes: number[] = [];
  for (let index = 0; index < 200; index += 1) relayedTimes.push(await getFromRelay("/api/health"));
  const fromPage = await ui.evaluate(async () => {
    const times: number[] = [];
    for (let index = 0; index < 200; index += 1) {
      const started = performance.now();
      await (await fetch("/api/health")).arrayBuffer();
      times.push(performance.now() - started);
    }
    return times;
  });
  numbers.health = {
    directInWorker: summary(direct.times),
    throughRelayFromNode: summary(relayedTimes),
    fetchFromInterface: summary(fromPage),
  };
  numbers.coreHeapAtEnd = direct.usedJSHeapSize;
  expect(unknownProblems(["numbers"])).toEqual([]);
});

test("a web view below the floor is refused plainly, and the relay's requests get 503 with the same line", async ({
  browser,
}, testInfo) => {
  step = "floor";
  // Closing the core's page cuts off what her window still saves after her last answer, as a restart does.
  await newestRunMarkedSeen();
  // The core's page of a web view without AbortSignal.any, as Android System WebView before 116 and iOS before 17.4.
  const left = now();
  await core.close();
  const oldContext = await browser.newContext();
  await oldContext.addInitScript(() => {
    delete (AbortSignal as { any?: unknown }).any;
  });
  try {
    const old = await oldContext.newPage();
    watch(old, "core", () => bed.coreUrl);
    await old.goto(bed.coreUrl);
    const line =
      testInfo.project.name === "chromium"
        ? "This phone's Android System WebView is too old to run the Engine on the phone: it needs version 124 or later. " +
          "Update Android System WebView in Google Play, or keep using the app with an Engine on a computer."
        : "This device's iOS is too old to run the Engine on it: it needs iOS 17.4 or later. Update iOS, or keep using " +
          "the app with an Engine on a computer.";
    const said = `${line} It lacks AbortSignal.any.`;
    await expect(old.locator("#state")).toContainText(`The Engine's core stopped: ${said} (`);
    expect(old.workers()).toEqual([]);
    const answer = await ui.evaluate(async () => {
      const response = await fetch("/api/health");
      return { status: response.status, body: await response.json() };
    });
    expect(answer).toEqual({
      status: 503,
      body: { error: `The Engine's core could not start on this device: ${said}`, code: "ERR_CORE_NOT_STARTED" },
    });
    numbers.belowFloor = said;
    // The interface's own lines for that 503, and any of its requests made while the page was away.
    const expected = (entry: { kind: string; text: string }) =>
      /^503 /u.test(entry.text) || /status of 503/u.test(entry.text);
    expect(problemsButReadsCutOff("floor", left).filter((entry) => !expected(entry))).toEqual([]);
  } finally {
    await oldContext.close();
  }
});
