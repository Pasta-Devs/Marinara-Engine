import assert from "node:assert/strict";
import { mock } from "node:test";
import { startDecorativeInterval } from "../../../packages/client/src/hooks/use-scene-pause.js";
import {
  describeRenderError,
  getClientRuntimeDiagnostics,
  recordClientError,
  recordClientReload,
  recordClientRuntimeEvent,
  registerClientRuntimeDiagnostics,
} from "../../../packages/client/src/lib/client-runtime-diagnostics.js";
import {
  forceRefreshSpa,
  getMissingScriptRecovery,
  registerPreloadErrorRecovery,
  reloadBrowser,
} from "../../../packages/client/src/lib/browser-runtime.js";
import { formatSupportDiagnostics, resolveClientOs } from "../../../packages/client/src/lib/support-diagnostics.js";

const key = "marinara-client-runtime-events";
const privateText = "PRIVATE_PROMPT_AND_CHAT_TEXT";
const data = new Map<string, string>();
let writes = 0;
let storageThrows = false;
let writeThrows = false;
let stop: (() => void) | undefined;
const storage = {
  getItem(name: string) {
    if (storageThrows) throw new Error("storage blocked");
    return data.get(name) ?? null;
  },
  setItem(name: string, value: string) {
    writes++;
    if (storageThrows || writeThrows) throw new Error("storage full");
    data.set(name, value);
  },
};
const documentStub = Object.assign(new EventTarget(), {
  visibilityState: "visible",
  documentElement: { dataset: {} as DOMStringMap },
  getElementById: () => ({ getBoundingClientRect: () => ({ height: 800, top: 0 }) }),
});
const navigations: string[] = [];
const asked: string[] = [];
let askServer: (signal: AbortSignal) => Promise<Response> = async () => new Response();
const windowStub = Object.assign(new EventTarget(), {
  innerHeight: 800,
  visualViewport: { height: 500, offsetTop: 12 },
  matchMedia: () => ({ matches: true }),
  location: {
    href: "https://example.test/",
    reload() {
      assert.equal(getClientRuntimeDiagnostics().events.at(-1)?.kind, "reload-requested");
      navigations.push("reload");
    },
    replace(url: string) {
      assert.equal(getClientRuntimeDiagnostics().events.at(-1)?.kind, "reload-requested");
      navigations.push(url);
    },
  },
});
const stubs = {
  window: windowStub,
  document: documentStub,
  localStorage: storage,
  sessionStorage: {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => data.set(name, value),
  },
  navigator: { standalone: true },
  fetch: (url: string, init: RequestInit) => {
    asked.push(url);
    return askServer(init.signal!);
  },
  performance: { getEntriesByType: () => [{ type: "reload" }] },
};
const previous = Object.fromEntries(
  Object.keys(stubs).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]),
);
for (const [name, value] of Object.entries(stubs))
  Object.defineProperty(globalThis, name, { configurable: true, value });
const start = () => {
  stop?.();
  stop = registerClientRuntimeDiagnostics("2.4.5+abcd1234");
};

try {
  // Old-page observations survive reopening. Unknown stored fields never do.
  data.set(
    key,
    JSON.stringify([
      {
        at: 1,
        page: "old-page",
        build: "2.4.5+old",
        kind: "reload-requested",
        reason: "chunk-recovery",
        secret: privateText,
      },
    ]),
  );
  start();
  const first = getClientRuntimeDiagnostics();
  assert.equal(first.events[0]?.reason, "chunk-recovery");
  assert.equal(first.events[0]?.page, "old-page");
  assert.equal(first.build, "2.4.5+abcd1234");
  assert.deepEqual(first.view, [500, 12, 800, 0]);
  assert.equal(first.standalone, true);
  assert.equal(first.navigation, "reload");
  assert.equal(first.persistence, "local");
  assert.ok(!JSON.stringify(first).includes(privateText));
  assert.equal(registerClientRuntimeDiagnostics("duplicate-registration"), stop, "registration is idempotent");

  const error = new TypeError(`${privateText}: Minified React error #185`);
  error.stack = `TypeError: ${privateText}\n at render (https://private-host.test/assets/ChatArea-abc123.js:1:42)\n at /private/${privateText}.js`;
  recordClientError("render-error", error);
  const captured = getClientRuntimeDiagnostics().events.at(-1);
  assert.equal(captured?.error, "TypeError");
  assert.equal(captured?.reactCode, 185);
  assert.equal(captured?.asset, "ChatArea-abc123.js:1:42");
  const beforeDuplicates = writes;
  for (let index = 0; index < 1000; index++) recordClientError("render-error", error);
  assert.equal(writes, beforeDuplicates, "duplicate error storms cannot write on every rejection");
  windowStub.dispatchEvent(Object.assign(new Event("error"), { error }));
  windowStub.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: error }));
  assert.ok(getClientRuntimeDiagnostics().events.some((event) => event.kind === "javascript-error"));
  assert.ok(getClientRuntimeDiagnostics().events.some((event) => event.kind === "promise-error"));

  const hostileError = new Error();
  Object.defineProperty(hostileError, "name", {
    get() {
      throw new Error(privateText);
    },
  });
  assert.doesNotThrow(() => recordClientError("render-error", hostileError));

  // #11902: Firefox throws exceptions that are no Error and whose JSON is {}. The window and the report still name them
  // and the component, and the report leaves out what a card's author or the user may have written.
  const thrownBy = (thrown: object) => Object.setPrototypeOf({}, thrown) as object;
  const firefoxStack =
    "\nCreatorNotesHtml@https://private-host.test/assets/CreatorNotesHtml-abc123.js:1:77\ndiv@unknown:0:0\n";
  const chromeStack = "\n    at xe (https://private-host.test/assets/BotBrowserView-abc123.js:2:9)\n    at div";
  for (const { thrown, stack, shown, recorded } of [
    {
      thrown: thrownBy({ name: "NS_ERROR_NOT_AVAILABLE", message: "", result: 0x80040111 }),
      stack: firefoxStack,
      shown: "NS_ERROR_NOT_AVAILABLE\nat CreatorNotesHtml (CreatorNotesHtml-abc123.js:1:77)",
      recorded: {
        error: "NS_ERROR_NOT_AVAILABLE",
        component: "CreatorNotesHtml",
        asset: "CreatorNotesHtml-abc123.js:1:77",
      },
    },
    {
      thrown: new DOMException(privateText, "NotFoundError"),
      stack: chromeStack,
      shown: `${privateText} (8)\nat xe (BotBrowserView-abc123.js:2:9)`,
      recorded: { error: "NotFoundError", code: 8, component: "xe", asset: "BotBrowserView-abc123.js:2:9" },
    },
    {
      thrown: { name: privateText, code: privateText },
      stack: null,
      shown: `${privateText} (${privateText})`,
      recorded: { error: "Object" },
    },
    {
      thrown: Promise.resolve(),
      stack: "\n    at Lazy",
      shown: "Promise\nat Lazy",
      recorded: { error: "Promise", component: "Lazy" },
    },
    { thrown: undefined, stack: undefined, shown: "Undefined", recorded: { error: "Undefined" } },
    { thrown: privateText, stack: null, shown: privateText, recorded: { error: "String" } },
  ]) {
    assert.equal(describeRenderError(thrown, stack), shown);
    recordClientError("render-error", thrown, stack);
    const { at: _at, page: _page, build: _build, view: _view, ...event } = getClientRuntimeDiagnostics().events.at(-1)!;
    assert.deepEqual(event, { kind: "render-error", ...recorded });
  }
  recordClientRuntimeEvent("message-edited");
  recordClientRuntimeEvent("image-arrived");
  documentStub.visibilityState = "hidden";
  documentStub.dispatchEvent(new Event("visibilitychange"));
  windowStub.dispatchEvent(new Event("pagehide"));
  const firstPage = getClientRuntimeDiagnostics().page;
  start();
  assert.notEqual(getClientRuntimeDiagnostics().page, firstPage);
  assert.ok(
    getClientRuntimeDiagnostics().events.some((event) => event.page === firstPage && event.kind === "page-hide"),
  );
  assert.ok(getClientRuntimeDiagnostics().events.some((event) => event.kind === "message-edited"));
  assert.ok(!JSON.stringify(getClientRuntimeDiagnostics()).includes(privateText));
  assert.ok(!JSON.stringify(getClientRuntimeDiagnostics()).includes("private-host"));

  // Existing full reloads are marked before navigating, without new reloads.
  const beforeReload = navigations.length;
  reloadBrowser("render-recovery");
  await forceRefreshSpa({ reason: "version-update", queryParamKey: "v", queryParamValue: "new" });
  assert.equal(navigations.length, beforeReload + 2);
  assert.equal(navigations.at(-1), "https://example.test/?v=new");
  assert.equal(getClientRuntimeDiagnostics().events.at(-1)?.reason, "version-update");

  // A script that fails to load: the page reloads only once the server answers.
  mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  registerPreloadErrorRecovery();
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  const failScript = () => {
    const event = Object.assign(new Event("vite:preloadError", { cancelable: true }), { payload: error });
    windowStub.dispatchEvent(event);
    assert.equal(event.defaultPrevented, false, "the import keeps failing with its own error");
    assert.equal(getMissingScriptRecovery(error), "asking", "no error text shows while the server is asked");
    assert.equal(getMissingScriptRecovery(new Error("another crash")), null, "another crash shows its own error");
  };
  const lastReloadKey = "mari-preload-recovery-at";
  const unreachable = async () => {
    throw new TypeError("Failed to fetch");
  };
  let reloads = navigations.length;

  // Any answer means a newer build replaced the script, and the cooldown keeps a broken build from looping.
  askServer = async () => new Response(null, { status: 503 });
  failScript();
  await settle();
  assert.deepEqual(asked, ["/api/health"]);
  assert.equal(navigations.length, ++reloads);
  assert.match(navigations.at(-1)!, /chunk_reload=/);
  assert.equal(getClientRuntimeDiagnostics().events.at(-1)?.reason, "chunk-recovery");
  let questions = asked.length;
  failScript();
  assert.equal(asked.length, questions, "a script cut off by the reload starts nothing new");
  // The person kept the page (a browser asks before it drops unsaved edits), so the error shows with its Reload button.
  mock.timers.tick(10_000);
  await settle();
  assert.equal(getMissingScriptRecovery(error), null);
  failScript();
  await settle();
  assert.equal(asked.length, ++questions);
  assert.equal(navigations.length, reloads, "a script still missing after the reload does not reload again");
  assert.equal(getMissingScriptRecovery(error), null, "and its error shows");

  // No answer: no reload, and the server is asked again until it answers.
  data.delete(lastReloadKey);
  askServer = unreachable;
  failScript();
  await settle();
  assert.equal(getMissingScriptRecovery(error), "unreachable");
  questions = asked.length;
  mock.timers.tick(3_000);
  await settle();
  assert.equal(asked.length, ++questions, "the server is asked again every few seconds");
  documentStub.visibilityState = "hidden";
  documentStub.dispatchEvent(new Event("visibilitychange"));
  assert.equal(asked.length, questions);
  documentStub.visibilityState = "visible";
  documentStub.dispatchEvent(new Event("visibilitychange"));
  windowStub.dispatchEvent(new Event("online"));
  await settle();
  assert.equal(asked.length, (questions += 2), "and at once when the tab shows or is back online");
  assert.equal(navigations.length, reloads, "the page never reloads while the server is silent");
  askServer = async () => new Response();
  mock.timers.tick(3_000);
  await settle();
  assert.equal(navigations.length, ++reloads);
  questions = asked.length;
  mock.timers.tick(10_000);
  windowStub.dispatchEvent(new Event("online"));
  await settle();
  assert.equal(asked.length, questions, "no question follows the reload");

  // A server that takes the question and never answers counts as silent, and one that comes and goes cannot make the
  // page reload in a loop.
  askServer = (signal) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }));
  failScript();
  mock.timers.tick(5_000);
  await settle();
  assert.equal(getMissingScriptRecovery(error), "unreachable");
  askServer = async () => new Response();
  mock.timers.tick(3_000);
  await settle();
  assert.equal(navigations.length, reloads, "a second reload waits for the cooldown");
  data.set(lastReloadKey, String(Date.now() - 20_000));
  mock.timers.tick(3_000);
  await settle();
  assert.equal(navigations.length, ++reloads);
  mock.timers.reset();

  // The party icon, tracker and flying sprites advance only while somebody uses the window.
  mock.timers.enable({ apis: ["setInterval"] });
  const visibility = (value: DocumentVisibilityState) => {
    documentStub.visibilityState = value;
    documentStub.dispatchEvent(new Event("visibilitychange"));
  };
  visibility("hidden");
  let ticks = 0;
  const stopCycling = startDecorativeInterval(() => ticks++, 180);
  mock.timers.tick(360);
  assert.equal(ticks, 0, "a hidden chat starts still");
  visibility("visible");
  windowStub.dispatchEvent(new Event("marinara:effects-paused"));
  mock.timers.tick(180);
  assert.equal(ticks, 1, "one clock runs in a visible window, however often it hears that nothing is paused");
  visibility("hidden");
  mock.timers.tick(360);
  assert.equal(ticks, 1);
  visibility("visible");
  mock.timers.tick(180);
  assert.equal(ticks, 2, "resume without catching up on hidden frames");
  // App.tsx's two flags, each with the event it sends: the window lost the focus, and 30 seconds without input.
  for (const [flag, event] of [
    ["marinaraEffectsPaused", "marinara:effects-paused"],
    ["marinaraIdleRest", "marinara:idle-rest"],
  ] as const) {
    const before: number = ticks;
    documentStub.documentElement.dataset[flag] = "true";
    windowStub.dispatchEvent(new Event(event));
    mock.timers.tick(360);
    assert.equal(ticks, before, `${flag} holds the frame`);
    delete documentStub.documentElement.dataset[flag];
    windowStub.dispatchEvent(new Event(event));
    mock.timers.tick(180);
    assert.equal(ticks, before + 1, `${flag} is over, so the loop goes on`);
  }
  stopCycling();
  const last = ticks;
  windowStub.dispatchEvent(new Event("marinara:idle-rest"));
  mock.timers.tick(180);
  assert.equal(ticks, last, "a closed chat stays stopped");
  mock.timers.reset();

  // Bounded history, malformed/oversized storage, and no inferred crash cause.
  for (let index = 0; index < 30; index++) recordClientRuntimeEvent("message-edited");
  assert.equal(getClientRuntimeDiagnostics().events.length, 16);
  data.set(key, "malformed");
  start();
  assert.equal(getClientRuntimeDiagnostics().events.length, 1);
  assert.equal(getClientRuntimeDiagnostics().persistence, "local");
  data.set(key, "x".repeat(20_000));
  start();
  assert.equal(getClientRuntimeDiagnostics().events.length, 1);
  assert.equal(getClientRuntimeDiagnostics().navigation, "reload");
  assert.ok(!getClientRuntimeDiagnostics().events.some((event) => event.kind === "reload-requested"));

  // Full/blocked storage retains current-page observations in memory and never
  // prevents recovery; it explicitly cannot promise previous-page persistence.
  writeThrows = true;
  recordClientReload("settings-refresh");
  assert.equal(getClientRuntimeDiagnostics().persistence, "unavailable");
  assert.equal(getClientRuntimeDiagnostics().events.at(-1)?.reason, "settings-refresh");
  assert.doesNotThrow(() => reloadBrowser("render-recovery"));
  storageThrows = true;
  start();
  assert.equal(getClientRuntimeDiagnostics().persistence, "unavailable");
  assert.equal(getClientRuntimeDiagnostics().events.at(-1)?.kind, "page-start");
  for (let index = 0; index < 20; index++) recordClientRuntimeEvent(index % 2 ? "image-arrived" : "message-edited");
  recordClientError("javascript-error", new TypeError("Minified React error #185"));
  recordClientReload("settings-refresh");
  const relevant = getClientRuntimeDiagnostics().events.slice(-5);
  for (let index = 0; index < 6; index++) windowStub.dispatchEvent(new Event("pageshow"));
  const runtime = getClientRuntimeDiagnostics();
  const report = formatSupportDiagnostics({
    version: "2.4.5",
    build: "2.4.5+different-server",
    commit: "different-server",
    serverOs: "Linux",
    clientOs: "iOS",
    browser: "synthetic",
    gpu: "synthetic",
    connectionName: null,
    connectionProvider: null,
    model: null,
    clientRuntime: runtime,
  });
  const copiedRuntime = JSON.parse(report.split("Client runtime: ")[1]!.split("\n")[0]!);
  assert.equal(runtime.events.length, 16, "copying diagnostics keeps the full local recovery history");
  assert.deepEqual(
    copiedRuntime.events,
    relevant,
    "support reports keep the latest five useful events without page visibility noise crowding out errors",
  );
  assert.ok(report.includes("2.4.5+different-server"));
  assert.ok(report.includes('"build":"2.4.5+abcd1234"'));
  assert.ok(report.includes('"persistence":"unavailable"'));
  assert.ok(!report.includes(privateText));
  console.info(
    "Client diagnostics: bounded persistence, reload markers, error deduplication, privacy and unavailable-storage proofs passed.",
  );
} finally {
  stop?.();
  for (const name of Object.keys(stubs)) {
    const descriptor = previous[name];
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
}

assert.equal(
  resolveClientOs(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_6) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36",
    "MacIntel",
  ),
  "macOS 15.6",
);
assert.equal(
  resolveClientOs(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.0 Safari/605.1.15",
    "MacIntel",
    5,
  ),
  "iPadOS (WebKit 605.1.15)",
);
const copiedSupportDiagnostics = formatSupportDiagnostics({
  version: "2.4.2",
  build: "2.4.2+abcdef123456",
  commit: "abcdef123456",
  serverOs: "Linux 6.8.0 (x64)",
  serverMemory: { heapUsedMiB: 768, heapLimitMiB: 1536, rssMiB: 1024 },
  clientOs: "macOS 15.6",
  browser: "Marinara test shell",
  gpu: "Test GPU",
  connectionName: "Sol",
  connectionProvider: "openai",
  model: "gpt-5.6-sol",
});
for (const expectedLine of [
  "Version: 2.4.2",
  "Build: 2.4.2+abcdef123456",
  "Commit: abcdef123456",
  "Server OS: Linux 6.8.0 (x64)",
  "Server memory: heap 768 / 1536 MiB; RSS 1024 MiB",
  "Background wake lock: not reported",
  "Last detected freeze: none detected",
  "Client OS: macOS 15.6",
  "Browser / app shell: Marinara test shell",
  "GPU: Test GPU",
  "Active connection: Sol",
  "Connection provider: openai",
  "LLM model: gpt-5.6-sol",
]) {
  assert.ok(copiedSupportDiagnostics.includes(expectedLine), `Support diagnostics must include ${expectedLine}`);
}
