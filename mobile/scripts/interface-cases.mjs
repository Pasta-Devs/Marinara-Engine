// @ts-check
// What the checks of the Engine's interface on a phone's own core share, on Android's emulator (emulator-interface.mjs;
// emulator-core.mjs and emulator-http.mjs use the general parts) and on the iPhone's simulator (ios-interface.mjs): a
// stand-in provider for the core's model calls, scripts for the interface's page, and the cases both apps are driven
// through. No npm dependencies.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { toolCallEvents, toolToCall } from "./script-cases.mjs";

/**
 * The interface's page, however the check reaches it: runs an expression there and answers what it comes to.
 * @typedef {{ run(expression: string, timeoutMs?: number): Promise<any> }} Page
 */

const MIB = 1 << 20;

/** @param {number} ms */
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** @param {number} value */
export const round = (value, places = 1) => Math.round(value * 10 ** places) / 10 ** places;
/** @param {unknown} value */
export const js = (value) => JSON.stringify(value);

/**
 * @template T
 * @param {string} what @param {() => T | Promise<T>} test
 * @returns {Promise<NonNullable<T>>}
 */
export async function waitFor(what, test, timeoutMs = 90_000, everyMs = 250) {
  const end = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < end) {
    try {
      const value = await test();
      if (value) return /** @type {NonNullable<T>} */ (value);
    } catch (error) {
      lastError = error;
    }
    await sleep(everyMs);
  }
  throw new Error(`Timed out waiting for ${what}${lastError instanceof Error ? ` (${lastError.message})` : ""}`);
}

/** The median and worst of some numbers. @param {number[]} times */
export const spread = (times) => {
  const sorted = [...times].sort((a, b) => a - b);
  return { median: round(sorted[Math.floor(sorted.length / 2)] ?? NaN), worst: round(sorted.at(-1) ?? NaN) };
};

// The stand-in provider

/**
 * An OpenAI-compatible provider on this machine. The tag that comes last in the last user message decides the reply
 * (the Engine joins the user messages that got no reply, so a chat's cancelled turns come before the new one).
 * "[pieces]": 20 pieces 200 ms apart, each " p<index>@<ms since 1970>;". "[endless]": a piece every 150 ms until the
 * core leaves. "[for 45]": a piece every 250 ms for 45 seconds, as "[pieces]" has them, then "the end of 45 s". "[late]": a
 * piece, and 150 ms later "the last piece" alone. "[long]": 2,048 pieces of 2 KiB as fast as the core takes them, whose
 * SHA-256 the call keeps. "[use <tool>]": a call of that tool, and "ok" once its result has come. Anything else: "ok".
 */
export async function startProvider() {
  /** @typedef {{ prompt: string, startedAt: number, sent: number[], closedAt: number | null, finished: boolean, sha256?: string }} Call */
  /** @type {Call[]} */
  const calls = [];
  const server = createServer(async (request, response) => {
    const path = new URL(request.url ?? "/", "http://provider").pathname;
    let raw = "";
    for await (const part of request) raw += part;
    /** @type {Call} */
    const call = { prompt: "", startedAt: Date.now(), sent: [], closedAt: null, finished: false };
    response.on("close", () => {
      call.closedAt = Date.now();
      call.finished = response.writableFinished;
    });
    if (path.endsWith("/models")) {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(JSON.stringify({ data: [{ id: "qc-model", context_length: 32_768 }] }));
    }
    if (!path.endsWith("/chat/completions")) return response.writeHead(404).end();
    const body = raw ? JSON.parse(raw) : {};
    const last = [...(body.messages ?? [])]
      .reverse()
      .find((/** @type {{ role?: string }} */ message) => message.role === "user");
    call.prompt = JSON.stringify(last?.content ?? "");
    calls.push(call);
    if (!body.stream) {
      response.writeHead(200, { "content-type": "application/json" });
      return response.end(
        JSON.stringify({
          choices: [{ index: 0, message: { role: "assistant", content: "ok" }, finish_reason: "stop" }],
        }),
      );
    }
    const event = (/** @type {string} */ content, finish = false) =>
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: finish ? {} : { content }, finish_reason: finish ? "stop" : null }] })}\n\n`;
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    response.flushHeaders();
    const tool = toolToCall(body);
    if (tool) return response.end([...toolCallEvents(tool), "data: [DONE]\n\n"].join(""));
    const seconds = Number(/.*\[for (\d+)\]/su.exec(call.prompt)?.[1]);
    const tag = ["[endless]", "[pieces]", "[late]", "[long]", `[for ${seconds}]`]
      .map((one) => ({ one, at: call.prompt.lastIndexOf(one) }))
      .reduce((last, next) => (next.at > last.at ? next : last), { one: "", at: -1 }).one;
    if (tag === "[endless]") {
      for (let index = 0; !response.destroyed; index += 1) {
        const at = Date.now();
        call.sent.push(at);
        response.write(event(` e${index}@${at};`));
        await sleep(150);
      }
      return;
    }
    if (tag === "[pieces]") {
      for (let index = 0; index < 20 && !response.destroyed; index += 1) {
        await sleep(200);
        const at = Date.now();
        call.sent.push(at);
        response.write(event(` p${index}@${at};`));
      }
    } else if (tag === `[for ${seconds}]`) {
      const started = Date.now();
      for (let index = 0; index < seconds * 4 && !response.destroyed; index += 1) {
        await sleep(started + 250 * index - Date.now());
        const at = Date.now();
        call.sent.push(at);
        response.write(event(` p${index}@${at};`));
      }
      response.write(event(` the end of ${seconds} s`));
    } else if (tag === "[late]") {
      response.write(event("a piece, then "));
      await sleep(150);
      response.write(event("the last piece"));
    } else if (tag === "[long]") {
      const sum = createHash("sha256");
      for (let index = 0; index < 2048 && !response.destroyed; index += 1) {
        const piece = `${index}|`.padEnd(2047, "0123456789abcdefghijklmnopqrstuvwxyz") + " ";
        sum.update(piece);
        response.write(event(piece));
        while (response.writableNeedDrain && !response.destroyed) await sleep(1);
      }
      call.sha256 = sum.digest("hex");
    } else {
      response.write(event("ok"));
    }
    response.write(event("", true));
    response.end("data: [DONE]\n\n");
  });
  server.listen(0, "0.0.0.0");
  await once(server, "listening");
  const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
  return { port, calls, close: () => (server.closeAllConnections(), server.close()) };
}

// The interface's page

/** A 10 ms timer on a page that keeps its longest pause since the last reset. */
export const TICKER = `window.qcTicker = (() => {
  let last = performance.now(), worst = 0, count = 0;
  setInterval(() => {
    const now = performance.now();
    worst = Math.max(worst, now - last);
    last = now;
    count += 1;
  }, 10);
  return {
    reset() { worst = 0; count = 0; last = performance.now(); return true; },
    read() { return { worst: Math.round(worst), count }; },
  };
})(), true`;

/** In an Engine's page, asked again until Home is there: a new install's language screen goes on in English. */
export const PASS_LANGUAGE_SCREEN = `{
  const screen = document.querySelector('[data-component="FirstStartLanguage"]');
  const english = screen?.querySelector('input[value="en"]');
  (english?.checked ? screen.querySelector("button") : english)?.click();
}`;

/**
 * In an Engine's page from its start: keeps every request's timing, and in `window.qcHome` when the client's Home was
 * drawn (its Home button and text are there, and two frames have gone by). A new install's language screen comes before.
 * @param {string} origin
 */
export const homeWatch = (origin) => `(() => {
  if (window !== top || location.origin !== ${JSON.stringify(origin)} || "qcHome" in window) return;
  performance.setResourceTimingBufferSize(5000);
  window.qcHome = null;
  const look = () => {
    ${PASS_LANGUAGE_SCREEN}
    const home = document.querySelector('[aria-label="Home"]');
    if (!home || (document.getElementById("root")?.innerText.trim().length ?? 0) <= 20) return setTimeout(look, 50);
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => { window.qcHome = Date.now(); })));
  };
  look();
})()`;

/** In the interface's page: a reply asked for as the client asks, with when each of its pieces reached the page. */
export const STREAM = `window.qcStream = async (chatId, userMessage) => {
  const started = Date.now();
  const answer = await fetch("/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify({ chatId, userMessage }),
  });
  const reader = answer.body.getReader();
  const decoder = new TextDecoder();
  let left = "", text = "", interrupted = false;
  const pieces = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const at = Date.now();
    left += decoder.decode(value, { stream: true });
    for (let end; (end = left.indexOf("\\n\\n")) >= 0; left = left.slice(end + 2)) {
      const data = /^data: (.*)$/m.exec(left.slice(0, end))?.[1];
      try {
        const event = JSON.parse(data);
        if (event.type === "token") text += event.data;
        if (event.type === "reply_interrupted") interrupted = true;
      } catch {}
    }
    for (const [, index, sent] of text.matchAll(/p(\\d+)@(\\d+);/g)) pieces[index] ??= { sent: Number(sent), at };
  }
  return { status: answer.status, started, ended: Date.now(), pieces, interrupted, last: text.slice(-40) };
}, true`;

/** A request of the page's own to the Engine, as JSON. @param {Page} page @param {string} method @param {string} path @param {unknown} [body] */
export const api = (page, method, path, body) =>
  page.run(`fetch(${js(path)}, {
    method: ${js(method)},
    headers: { "x-marinara-csrf": "1"${body === undefined ? "" : ', "content-type": "application/json"'} },
    body: ${body === undefined ? "undefined" : js(js(body))},
  }).then(async (answer) => {
    const text = await answer.text();
    try { return { status: answer.status, json: JSON.parse(text) }; } catch { return { status: answer.status, json: text }; }
  })`);

/** Clicks the first control in sight whose name begins with `name`. @param {Page} page @param {string} name */
export const click = (page, name) =>
  page.run(`(() => {
    const controls = [...document.querySelectorAll("button, [role=button], [role=menuitem], [role=tab], a")];
    const found = controls.find((control) => control.offsetParent &&
      (control.getAttribute("aria-label") || control.innerText).trim().startsWith(${js(name)}));
    found?.click();
    return Boolean(found);
  })()`);
/** Answers No to the question that a new install gets after the tutorial, once it is there. @param {Page} page */
export const answerNo = (page) =>
  page.run(`(() => {
    const buttons = [...document.querySelectorAll('[data-component="AiIntroduction.Question"] button')];
    const no = buttons.find((one) => one.innerText.trim() === "No");
    no?.click();
    return Boolean(no);
  })()`);
/**
 * Clicks one control after another. On the way to the menu it closes a panel that is open, which the client opens again
 * after a reload: the panel's own button in the menu would only close it.
 * @param {Page} page @param {string[]} names
 */
export async function clickThrough(page, ...names) {
  if (names[0] === "More") await click(page, "Close panel");
  for (const name of names) await waitFor(`the button ${name}`, () => click(page, name), 30_000);
}

/**
 * How long each piece took from the provider to the page. `offset` is the device's wall clock minus this machine's.
 * @param {{ pieces: Array<{ sent: number, at: number }> }} stream
 */
export const delays = (stream, offset = 0) => stream.pieces.map(({ sent, at }) => at - (sent + offset));
/** A piece that never came leaves a hole in the list. */
export const arrived = (/** @type {{ pieces: unknown[] }} */ stream) => stream.pieces.filter(Boolean).length;
export const gaps = (/** @type {{ pieces: Array<{ at: number }> }} */ stream) =>
  stream.pieces.slice(1).map(({ at }, index) => at - (stream.pieces[index]?.at ?? NaN));

// The cases

/**
 * Two replies at once, and other requests between until both have ended.
 * @param {Page} page with STREAM run in it @param {string} a a chat's id @param {string} b another's
 */
export async function twoStreams(page, a, b) {
  const both = await page.run(`(async () => {
    let open = true;
    const streams = Promise.all([qcStream(${js(a)}, "[pieces] A"), qcStream(${js(b)}, "[pieces] B")]).finally(() => (open = false));
    const times = [], refused = [];
    while (open) {
      for (const path of ["/api/health", "/api/chats?limit=20"]) {
        const started = performance.now();
        const answer = await fetch(path);
        await answer.arrayBuffer();
        if (answer.ok) times.push(performance.now() - started);
        else refused.push(answer.status + " " + path);
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return { streams: await streams, times, refused };
  })()`);
  const found = {
    gapMs: both.streams.map((/** @type {any} */ stream) => spread(gaps(stream))),
    pieces: both.streams.map(arrived),
    otherRequests: { count: both.times.length, ...spread(both.times) },
  };
  assert.deepEqual(both.refused, []);
  return found;
}

/** 20 MiB up and down as a chat's message, compared by SHA-256. @param {Page} page @param {string} chat a chat's id */
export async function twentyMiB(page, chat) {
  await page.run(TICKER);
  const moved = await page.run(`(async () => {
    const digest = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].join();
    const line = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
    const content = Array.from({ length: ${20 * MIB} / 64 }, (_, index) => (index.toString(36) + "|" + line).slice(0, 64)).join("");
    const body = JSON.stringify({ role: "user", content });
    qcTicker.reset();
    let started = performance.now();
    const posted = await fetch(${js(`/api/chats/${chat}/messages`)}, {
      method: "POST", headers: { "content-type": "application/json", "x-marinara-csrf": "1" }, body });
    await posted.arrayBuffer();
    const upMs = performance.now() - started;
    const upPause = qcTicker.read().worst;
    started = performance.now();
    const answer = await fetch(${js(`/api/chats/${chat}/messages`)});
    const bytes = await answer.arrayBuffer();
    const downMs = performance.now() - started;
    const back = JSON.parse(new TextDecoder().decode(bytes)).find((row) => row.content.length === content.length)?.content ?? "";
    return { posted: posted.status, got: answer.status, upMs, downMs, upPause, bytes: bytes.byteLength, same: (await digest(back)) === (await digest(content)) };
  })()`);
  assert.deepEqual([moved.posted, moved.got, moved.same], [200, 200, true], js(moved));
  return { upMs: Math.round(moved.upMs), downMs: Math.round(moved.downMs), interfacePausedMs: moved.upPause };
}

/** A small picture of the client's own, to upload. */
const PICTURE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../packages/client/public/favicon.png"));

/**
 * Clicks a control of the client that opens the file picker, and gives its input the picture in the picker's place.
 * @param {Page} page @param {RegExp} label of the button @param {string} name of the file
 */
const pick = (page, label, name) =>
  waitFor(`the button ${label} and its file picker`, () =>
    page.run(`(async () => {
    const button = [...document.querySelectorAll("button")].find((one) => one.offsetParent &&
      ${label}.test(one.getAttribute("aria-label") ?? one.innerText));
    if (!button) return false;
    const open = HTMLInputElement.prototype.click;
    let input;
    HTMLInputElement.prototype.click = function () { if (this.type === "file") input = this; else open.call(this); };
    button.click();
    for (let tries = 0; !input && tries < 50; tries += 1) await new Promise((resolve) => setTimeout(resolve, 100));
    HTMLInputElement.prototype.click = open;
    if (!input) return false;
    const files = new DataTransfer();
    files.items.add(new File([Uint8Array.from(atob(${js(PICTURE.toString("base64"))}), (one) => one.charCodeAt(0))], ${js(name)}, { type: "image/png" }));
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`),
  );
/** Checks that an address of the Engine's answers with the picture, byte for byte. @param {Page} page @param {string} address */
async function pictureAt(page, address) {
  const [code, bytes] = await page.run(
    `fetch(${js(address)}).then(async (answer) => [answer.status, btoa(String.fromCharCode(...new Uint8Array(await answer.arrayBuffer())))])`,
  );
  assert.equal(code, 200);
  assert.ok(Buffer.from(bytes, "base64").equals(PICTURE), "the picture comes back as it went up");
  return PICTURE.length;
}

/**
 * In the client: a picture goes up as a character's avatar, in JSON, and comes back as it was. Answers its size in bytes.
 * @param {Page} page @param {string} character the id of the character named Ada
 */
export async function avatar(page, character) {
  await clickThrough(page, "More", "Characters");
  await waitFor("Ada in the list", () =>
    page.run(`(() => {
      const card = [...document.querySelectorAll('[data-drag-kind="character"]')].find((one) => one.textContent.includes("Ada"));
      card?.click();
      return Boolean(card);
    })()`),
  );
  await pick(page, /Upload avatar/u, "ada.png");
  const back = await waitFor("the avatar's address", async () => {
    const { json } = await api(page, "GET", `/api/characters/${character}`);
    return /\/api\/avatars\/file\/[^"?]+/.exec(js(json))?.[0];
  });
  return pictureAt(page, back);
}

/** In the client: a picture goes up as a background, as a multipart form, and comes back as it was. @param {Page} page */
export async function background(page) {
  await clickThrough(page, "More", "Settings", "Appearance", "Backgrounds", "Choose from library");
  await pick(page, /^Import Backgrounds/u, "qc-form.png");
  const back = await waitFor("the background in the library", async () => {
    const { json } = await api(page, "GET", "/api/backgrounds");
    return json.find((/** @type {{ url: string }} */ one) => one.url.includes("qc-form"))?.url;
  });
  return pictureAt(page, back);
}

/** The client's texts for the app's own notifications (packages/client/src/components/panels/settings). */
export const NOTIFICATION_TEXTS = (() => {
  const texts = JSON.parse(
    readFileSync(new URL("../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  );
  /** @param {string} key @returns {string} */
  const text = (key) => {
    assert.ok(texts[key], `the client's catalog has ${key}`);
    return texts[key];
  };
  return {
    on: text("settings.notifications.thisApp.generationEnabled"),
    blocked: text("settings.notifications.thisApp.blocked"),
  };
})();
/** The app's own switch for the replies a person asked for. */
const REPLY_SWITCH = `document.querySelector("#settings-control-mobile-generation-notifications [role=switch]")`;
/**
 * Opens the client's settings at that switch. A page that has just loaded may open them again by itself, and their button
 * in the menu then closes them.
 * @param {Page} page
 */
export async function openReplySwitch(page) {
  const panel = `document.querySelector("[data-component=RightPanel][aria-label=Settings]")`;
  await waitFor("the client's settings", async () => {
    if (await page.run(`Boolean(${panel}?.checkVisibility())`)) return true;
    await click(page, "More");
    await sleep(500);
    await click(page, "Settings");
    await sleep(1_000);
    return page.run(`Boolean(${panel}?.checkVisibility())`);
  });
  await clickThrough(page, "General");
  await waitFor("the switch for finished replies", () =>
    page.run(`(() => {
      if (${REPLY_SWITCH}?.checkVisibility()) return ${REPLY_SWITCH}.scrollIntoView({ block: "center" }), true;
      document.querySelector("#settings-topic-notifications")?.click();
      return false;
    })()`),
  );
}
/** What that switch and the app say, and the client's notice. @param {Page} page */
export const replySwitch = (page) =>
  page.run(`({
    on: ${REPLY_SWITCH}.getAttribute("aria-checked") === "true",
    permission: MarinaraAndroid.getNotificationPermission(),
    notices: [...document.querySelectorAll("[data-sonner-toast]")].map((one) => one.innerText),
  })`);
/** @param {Page} page */
export const tapReplySwitch = (page) => page.run(`${REPLY_SWITCH}.click(), true`);

/** The client's message box. */
export const MESSAGE_BOX = "document.querySelector('textarea.mari-chat-input-textarea')";

/** Sends what is in the client's message box, and watches the provider's 20 pieces grow on screen. @param {Page} page */
export async function replyOnScreen(page) {
  await page.run(`(() => {
    window.qcReply = [];
    setInterval(() => {
      const text = [...document.querySelectorAll(".mari-message-content")].map((one) => one.textContent).join("|");
      if (qcReply.at(-1)?.text !== text) qcReply.push({ text, at: Date.now() });
    }, 30);
    return true;
  })()`);
  await clickThrough(page, "Send");
  await waitFor("the whole reply", () => page.run(`/p19@\\d+;/.test(window.qcReply.at(-1)?.text ?? "")`), 60_000);
  const seen = await page.run("qcReply");
  const grew = seen.filter((/** @type {{ text: string }} */ one) => /p\d/.test(one.text));
  return { statesOnScreen: grew.length, overMs: grew.at(-1).at - grew[0].at };
}
