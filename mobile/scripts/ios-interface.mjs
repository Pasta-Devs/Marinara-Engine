// @ts-check
// The Engine's own interface on the core in the iPhone app (#11270): the real client, relay and core. No npm
// dependencies.
//
//   node mobile/scripts/ios-interface.mjs --device <a booted simulator> --app <debug App.app> [--out <dir>]
//   node mobile/scripts/ios-interface.mjs --mac [--out <dir>]
//
// The first form is the Mobile App workflow's, on a simulator; it deletes the app at the end. The second needs only the
// Command Line Tools and what `pnpm --dir mobile build:ios` wrote: the same scheme handler, relay and pages in a Mac
// window (ios/App/EngineCore/Mac/main.swift). What needs the app itself (the background, the
// microphone, the status bar, other sites, a picture of the screen) runs on the simulator alone.
//
// It opens the interface through the app's test driver (InterfaceDriver.swift) and drives the client in it; a stand-in
// provider on this machine answers the core's model calls (interface-cases.mjs, shared with Android's check).
// mobile/README.md, "Testing the interface on the iPhone", describes the checks. The start by the connect screen's
// button comes last; ThisPhoneTests.swift checks the choice itself.
//
// The numbers come from a simulator, or a Mac: they compare runs with each other, not an iPhone's speed. It prints a line
// a check and writes ios-interface.json, the app's log and screenshots to --out.
import assert from "node:assert/strict";
import { createDecipheriv, createHash, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import {
  answerNo,
  api,
  arrived,
  avatar,
  background,
  click,
  clickThrough,
  delays,
  gaps,
  homeWatch,
  js,
  MESSAGE_BOX,
  PASS_LANGUAGE_SCREEN,
  replyOnScreen,
  round,
  sleep,
  spread,
  startProvider,
  STREAM,
  twentyMiB,
  twoStreams,
  waitFor,
} from "./interface-cases.mjs";
import { footprint, openCoreApp, sh, stopPagesLikeAPhone } from "./ios-core-app.mjs";
import { runScriptCases, scriptsOn, turnScriptsOn } from "./script-cases.mjs";

const ORIGIN = "marinara-ui://app";
const BUNDLE = "net.marinaraengine.app";
const MIB = 1 << 20;

const { values } = parseArgs({
  options: {
    device: { type: "string" },
    app: { type: "string" },
    mac: { type: "boolean", default: false },
    out: { type: "string" },
  },
});
const { device } = values;
if (!values.mac && !(device && values.app)) {
  throw new Error("Usage: ios-interface.mjs --device <udid> --app <App.app>, or --mac");
}
const out = values.out ?? join(tmpdir(), "ios-interface");
mkdirSync(out, { recursive: true });

const say = (/** @type {string} */ text) => console.log(`[ios-interface] ${text}`);
const note = (/** @type {string} */ text) => console.log(`[ios-interface]   ${text}`);
/** @type {Record<string, any>} */
const report = { started: new Date().toISOString(), on: device ? "a simulator" : "a Mac" };
/** @type {string[]} */
const failures = [];
/** For what does not stop a part. @param {boolean} ok @param {string} what */
const soft = (ok, what) => {
  if (ok) return;
  failures.push(what);
  note(`FAILED: ${what}`);
};

/** iOS ended the app off the screen on a machine that left it no processor time, which says nothing about the app. */
class NoTime extends Error {}

const launchedAt = Date.now();
const app = await openCoreApp({
  device,
  app: values.app,
  env: { MARINARA_APP: fileURLToPath(new URL("../ios/App/App/", import.meta.url)) },
});
const { driver } = app;
if (values.app) {
  const [whole, core, files] = await Promise.all(
    ["", "core", "interface"].map(async (part) =>
      Number((await sh("du", ["-sk", join(String(values.app), part)])).split("\t")[0]),
    ),
  );
  report.appMB = { app: round(whole / 1000), core: round(core / 1000), interface: round(files / 1000) };
  note(`the app's size in MB: ${js(report.appMB)}`);
}
const save = async () => {
  writeFileSync(join(out, "ios-interface.json"), `${JSON.stringify({ ...report, failures }, null, 2)}\n`);
  writeFileSync(join(out, "ios-interface-log.txt"), `${(await app.log()).join("\n")}\n`);
};
/** @param {string} name */
const screenshot = async (name) => {
  if (device) await sh("xcrun", ["simctl", "io", device, "screenshot", join(out, `ios-interface-${name}.png`)]);
};

/** The interface's page, through the app's driver. */
const page = {
  /** @param {string} expression @returns {Promise<any>} */
  async run(expression) {
    const { value } = await driver("/interface/js", {
      script: `return JSON.stringify((await (${expression})) ?? null)`,
    });
    return JSON.parse(value);
  },
};
/** @typedef {{ request: string, own: boolean, waitedMs: number, headedMs: number }} Asked */
/** The core's requests since the interface was opened, or since a part emptied this. @type {Asked[]} */
const asked = [];
const state = async () => {
  const now = await driver("/interface/state");
  asked.push(...now.requests);
  return now;
};
/** The app's log lines that hold a text. @param {string} text */
const linesWith = async (text) => (await app.lines()).filter((line) => line.includes(text));
/** How many they are. @param {string} text */
const logged = async (text) => (await linesWith(text)).length;

/** Waits for the connect screen, as a person would: with no saved address its field takes the keyboard. */
const connectScreen = async () => {
  if (!device) return;
  await waitFor(
    "the connect screen",
    async () =>
      (await driver("/js", { target: "connect", script: "return Boolean(document.documentElement.dataset.view)" }))
        .value,
    180_000,
  );
};
const restart = async () => {
  await app.restart();
  await connectScreen();
};

/** Opens the interface on the core, new, and waits for its Home. @param {object} [check] see InterfaceDriver.swift */
async function open(check = {}) {
  const before = await driver("/interface/state").catch(() => null);
  const [starts, unsaved] = [await logged(STARTS), await logged(LAST_SAVE)];
  const openedAt = Date.now();
  asked.length = 0;
  await driver("/interface/open", { script: homeWatch(ORIGIN), ...check });
  const drawn = await homeDrawn();
  // The core before this one writes its last changes before this one starts.
  if (before?.state === "ready") {
    await waitFor("the core to start", async () => (await logged(STARTS)) > starts);
    const last = await linesWith(LAST_SAVE);
    soft(last.length === unsaved, `the core before this one wrote its last changes: ${last.slice(unsaved).join("; ")}`);
  }
  return { openedAt, drawn };
}
const STARTS = "The Engine on this phone starts";
const LAST_SAVE = "The core's last save:";
const homeDrawn = () =>
  waitFor("the interface's Home", () => page.run("window.qcHome"), device ? 180_000 : 30_000, 100);

/** How long the client's first 16 API requests waited for the core and then for their answer. */
async function startRequests() {
  await waitFor("the client's first 16 API answers", async () => (await state()) && asked.length >= 16);
  const first = asked.slice(0, 16);
  return {
    first16WaitedForTheCoreMs: spread(first.map((one) => one.waitedMs)),
    first16AnsweredAfterMs: spread(first.map((one) => one.headedMs)),
  };
}

/**
 * Closes what the client shows a person once, the tutorial, the question after it and then a note about the version or
 * the season, and what it opened again: a panel and the list of chats cover the whole page on a phone.
 */
async function closeWelcomes() {
  for (let tries = 0; tries < 3; tries += 1) {
    await click(page, "Skip Tutorial");
    await answerNo(page);
    await click(page, "Got it");
    await sleep(700);
  }
  await page.run(
    `document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }))`,
  );
  for (const name of ["Close panel", "Close chats"]) await click(page, name);
}

/** One part of the check. A part that fails lets the others run, and the run fails at its end. @param {string} name @param {string} title @param {() => Promise<unknown>} run */
async function part(name, title, run) {
  say(title);
  try {
    await run();
  } catch (error) {
    if (error instanceof NoTime) {
      note(`not shown: ${error.message}`);
      await restart().then(reopen, fail);
      return save();
    }
    failures.push(`${name}: ${error instanceof Error ? error.message : error}`);
    note(`FAILED: ${error instanceof Error ? error.stack : error}`);
    try {
      await screenshot(`failed-${name.replaceAll(" ", "-")}`);
      note(`the app's log ends: ${js((await app.lines()).slice(-25))}`);
      note(js({ ...(await state()), requests: undefined }));
      const controls = await page.run(`[...document.querySelectorAll("button, [role=tab], [role=dialog]")]
        .filter((one) => one.offsetParent).map((one) => (one.getAttribute("aria-label") || one.innerText).trim().slice(0, 40))`);
      note(`in sight: ${js(controls.filter(Boolean).slice(0, 80))}`);
    } catch (after) {
      note(`${after}`);
    }
    // The next part starts from an interface that works, or the run ends here.
    await reopen();
  }
  await save();
}
async function reopen() {
  try {
    await open();
    await page.run(STREAM);
  } catch (error) {
    await fail(error);
  }
}
/** @param {unknown} [error] @returns {Promise<never>} */
async function fail(error) {
  if (error) failures.push(String(error));
  await save();
  console.error(`::error::${failures.length} checks failed: ${failures.join("; ")}`);
  process.exit(1);
}

// The servers the check brings

const provider = await startProvider();
/** Another site, with a page to put in a frame. */
const site = createServer((request, response) => {
  const { pathname, search } = new URL(request.url ?? "/", "http://site");
  if (pathname === "/frame") response.setHeader("content-type", "text/html").end(framePage(search.slice(1)));
  else response.end("outside");
});
await new Promise((resolve) => site.listen(0, "127.0.0.1", () => resolve(undefined)));
const SITE = `http://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (site.address()).port}`;

// The key to the saved API keys

/** Where an app before this one kept it. */
const keyFile = join(app.data, "data/.encryption-key");
const oldKey = randomBytes(32).toString("hex");
/** Empties the keychain: the simulator's, or on a Mac the file that stands in for it (Mac/main.swift). */
const emptyKeychain = async () => {
  if (device) await sh("xcrun", ["simctl", "keychain", device, "reset"]);
  else rmSync(`${app.data}-keychain`, { force: true });
};
/** The Connection as the client's list has it. @returns {Promise<any>} */
const listed = async () => {
  const { accountId } = (await api(page, "GET", `/api/connections/${connectionId}`)).json;
  return (await api(page, "GET", "/api/connection-accounts")).json.find(
    (/** @type {any} */ one) => one.id === accountId,
  );
};

// The run

await part("first start", "the first start, on files with nothing but the key of an app before this one", async () => {
  await connectScreen();
  await emptyKeychain();
  mkdirSync(dirname(keyFile), { recursive: true });
  writeFileSync(keyFile, oldKey);
  const { openedAt, drawn } = await open();
  const ready = await waitFor("the core to be ready", async () => {
    const now = await state();
    return now.state === "ready" && now;
  });
  report.firstStart = {
    openToHomeMs: drawn - openedAt,
    launchToHomeMs: drawn - launchedAt,
    openToCoreReadyMs: Math.round(ready.readyAt - openedAt),
    pageToHomeMs: Math.round(drawn - (await page.run("performance.timeOrigin"))),
  };
  assert.equal(new URL(ready.address).origin === "null" || ready.address.startsWith(ORIGIN), true, ready.address);
  assert.deepEqual(await page.run("[location.origin, isSecureContext, document.cookie]"), [ORIGIN, true, ""]);
  await screenshot("1-home-first-start");
  note(js(report.firstStart));
});

let connectionId = "";
let adaId = "";
let chatId = "";
/** @param {string} name @returns {Promise<string>} */
async function makeChat(name) {
  const chat = await api(page, "POST", "/api/chats", { name, mode: "roleplay", characterIds: [adaId], connectionId });
  assert.equal(chat.status, 200, js(chat.json));
  return chat.json.id;
}
/** The Connection's API key as the core saved it. @returns {string} */
const savedKey = () => {
  const tables = join(app.data, "data/storage/tables");
  const files = readdirSync(tables, { recursive: true }).map(String);
  const saved = files
    .filter((file) => /connection/u.test(file) && file.endsWith(".json"))
    .map((file) => /"apiKeyEncrypted":\s*"([0-9a-f:]+)"/u.exec(readFileSync(join(tables, file), "utf8"))?.[1]);
  return saved.find(Boolean) ?? "";
};
/** Node's own reading of what CryptoKit wrote, as an Engine elsewhere writes and reads it. @param {string} key @param {string} saved */
const openWith = (key, saved) => {
  const [nonce, text, tag] = saved.split(":").map((part) => Buffer.from(part, "hex"));
  assert.ok(nonce && text && tag, `an encrypted key: ${saved}`);
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), nonce).setAuthTag(tag);
  return Buffer.concat([decipher.update(text), decipher.final()]).toString();
};
await part("data", "a connection to the stand-in provider, a character and a chat", async () => {
  const connection = await api(page, "POST", "/api/connections", {
    name: "QC provider",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${provider.port}/v1`,
    apiKey: "qc-not-a-key",
    model: "qc-model",
  });
  assert.equal(connection.status, 200, js(connection.json));
  const character = await api(page, "POST", "/api/characters", { data: { name: "Ada" } });
  assert.equal(character.status, 200, js(character.json));
  connectionId = connection.json.id;
  assert.equal(openWith(oldKey, savedKey()), "qc-not-a-key", "encrypted with the key that the files came with");
  assert.ok(existsSync(keyFile), "its file stays until a later start finds the key in the keychain");
  adaId = character.json.id;
  chatId = await makeChat("QC chat");
  await page.run("localStorage.removeItem('marinara-active-chat-id'), true");
  assert.equal((await api(page, "POST", "/api/access/admin-secret")).status, 200);
  assert.deepEqual((await api(page, "GET", "/api/access/admin-browser")).json, { saved: true }, "the cookie came back");
  assert.equal(await page.run("document.cookie"), "", "no script reads it");
  await closeWelcomes();
  await page.run(`(localStorage.setItem("qc-kept", "yes"), true)`);
  // WebKit writes a page's storage to disk a moment after the page did.
  await sleep(3_000);
});

await part("cold start", "a cold start with data: the app anew", async () => {
  const started = Date.now();
  await restart();
  const { openedAt, drawn } = await open();
  const requests = await startRequests();
  const now = await state();
  report.coldStart = {
    openToHomeMs: drawn - openedAt,
    launchToHomeMs: drawn - started,
    openToCoreReadyMs: Math.round(now.readyAt - openedAt),
    pageToHomeMs: Math.round(drawn - (await page.run("performance.timeOrigin"))),
    ownFiles: now.filesAsked,
    ...requests,
  };
  await screenshot("2-home-cold-start");
  note(js(report.coldStart));
  assert.ok(!existsSync(keyFile), "the key is in the keychain, so its file went");
  const { state: works, apiKeyLast4 } = await listed();
  assert.deepEqual([works, apiKeyLast4], ["ok", "-key"], "it opens the saved API key");
  assert.equal(await page.run(`localStorage.getItem("qc-kept")`), "yes", "the client's settings outlived the app");
  assert.deepEqual((await api(page, "GET", "/api/access/admin-browser")).json, { saved: true }, "so did the cookie");
  assert.equal((await api(page, "DELETE", "/api/access/admin-secret")).status, 204);
  assert.deepEqual((await api(page, "GET", "/api/access/admin-browser")).json, { saved: false }, "a cookie taken back");
});

await part("warm start", "a warm start: the interface loads again, the core runs", async () => {
  const files = (await state()).filesAsked;
  asked.length = 0;
  const started = Date.now();
  await page.run("(setTimeout(() => location.reload()), true)");
  const drawn = await waitFor(
    "Home again",
    async () => {
      const [origin, home] = await page.run("[performance.timeOrigin, window.qcHome]");
      return origin > started && home;
    },
    180_000,
    100,
  );
  report.warmStart = {
    pageToHomeMs: Math.round(drawn - (await page.run("performance.timeOrigin"))),
    ...(await startRequests()),
    ownFiles: (await state()).filesAsked - files,
  };
  note(js(report.warmStart));
});

await part("avatar", "in the client: a picture goes up as Ada's avatar, and comes back", async () => {
  const bytes = await avatar(page, adaId);
  await sleep(1_500);
  await screenshot("4-avatar");
  note(`${bytes} bytes up and back`);
});
await part(
  "form",
  "in the client: a picture goes up as a background, as a multipart form, and comes back",
  async () => {
    const bytes = await background(page);
    await sleep(1_500);
    await screenshot("5-background");
    note(`${bytes} bytes up and back`);
    // The library, the settings and the background itself: the parts below start from the plain interface.
    await reopen();
  },
);

await part("chat", "in the client: a chat whose reply streams in from the provider", async () => {
  await page.run(
    `localStorage.setItem("marinara-active-chat-id", ${js(chatId)}), setTimeout(() => location.reload()), true`,
  );
  await waitFor("the chat's message box", () => page.run(`Boolean(${MESSAGE_BOX}?.offsetParent)`));
  await closeWelcomes();
  await page.run(`(${MESSAGE_BOX}.focus(), document.execCommand("insertText", false, "Hi Ada [pieces]"))`);
  report.clientReply = await replyOnScreen(page);
  // The note about a chat's look comes when the reply has.
  await closeWelcomes();
  await screenshot("3-chat-reply");
  note(`the reply grew on screen in ${report.clientReply.statesOnScreen} steps over ${report.clientReply.overMs} ms`);
  soft(
    report.clientReply.statesOnScreen >= 15 && report.clientReply.overMs >= 3_000,
    "the reply streamed in on screen",
  );
});

await part("streams", "a reply's pieces as they reach the page: 20, sent 200 ms apart", async () => {
  await page.run(STREAM);
  const stream = await page.run(`qcStream(${js(await makeChat("QC stream"))}, "[pieces]")`);
  assert.equal(arrived(stream), 20, js(stream));
  report.stream = {
    firstPieceAfterSendingItMs: round(delays(stream)[0] ?? NaN),
    delayMs: spread(delays(stream)),
    gapMs: spread(gaps(stream)),
    askedToFirstPieceMs: stream.pieces[0].at - stream.started,
  };
  note(js(report.stream));
});

await part("two streams", "two replies at once, and other requests between", async () => {
  report.twoStreams = await twoStreams(page, await makeChat("QC stream A"), await makeChat("QC stream B"));
  note(js(report.twoStreams));
  assert.deepEqual(report.twoStreams.pieces, [20, 20]);
  soft(report.twoStreams.otherRequests.count >= 20, "other requests were answered while two replies streamed");
});

/** @type {import("./script-cases.mjs").Api} */
const ask = (method, path, json) => api(page, method, path, json);
await part("scripts", "custom tools that run a script: off at first, then one for each way a script ends", async () => {
  await turnScriptsOn(ask);
  report.scripts = await runScriptCases({
    api: ask,
    // Read in the page and asked for, so that other requests go through the test driver meanwhile.
    generate: async (body) => {
      await page.run(`(window.qcReply = null, void fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
        body: ${js(js(body))},
      }).then((answer) => answer.text()).then((text) => (window.qcReply = text)), true)`);
      return waitFor("the reply after a script", () => page.run("window.qcReply"), 120_000, 50);
    },
    connectionId,
    characterId: adaId,
    note,
  });
});

await part("at once", "100 requests at once, three times", async () => {
  const times = await page.run(`(async () => {
    const times = [];
    for (let round = 0; round < 3; round += 1) {
      await Promise.all(Array.from({ length: 100 }, async () => {
        const started = performance.now();
        const answer = await fetch("/api/health");
        if ((await answer.json()).status !== "ok") throw new Error("health " + answer.status);
        times.push(performance.now() - started);
      }));
    }
    return times;
  })()`);
  assert.equal(times.length, 300);
  report.atOnce = spread(times);
  note(js(report.atOnce));
});

await part("20 MiB", "20 MiB up and down, and what is held of it", async () => {
  const big = await makeChat("Twenty MiB");
  await driver("/interface/stats");
  report.twentyMiB = await twentyMiB(page, big);
  report.twentyMiB.held = await driver("/interface/stats");
  note(js(report.twentyMiB));
  // Two pieces of a body wait at once at most, one in each half, and 1 MiB of an answer.
  soft(report.twentyMiB.held.relayPeakHeldBytes <= 3 * MIB, "the relay held about 1 MiB at most");
  report.slowRead = await page.run(`(async () => {
    const whole = new Uint8Array(await (await fetch(${js(`/api/chats/${big}/messages`)})).arrayBuffer());
    const digest = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].join();
    const started = performance.now();
    const reader = (await fetch(${js(`/api/chats/${big}/messages`)})).body.getReader();
    const parts = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const slow = new Uint8Array(await new Blob(parts).arrayBuffer());
    return { bytes: slow.length, reads: parts.length, overMs: Math.round(performance.now() - started), same: (await digest(slow)) === (await digest(whole)) };
  })()`);
  note(`read slowly: ${js(report.slowRead)}`);
  assert.ok(report.slowRead.same && report.slowRead.bytes > 20 * MIB, "a long answer read slowly is whole");
  assert.equal((await api(page, "DELETE", `/api/chats/${big}?force=true`)).status, 204);
});

await part("a long reply", "a reply of 4 MiB in 2,048 pieces, read slowly", async () => {
  const chat = await makeChat("QC long reply");
  report.longReply = await page.run(`(async () => {
    const started = performance.now();
    const answer = await fetch("/api/generate", {
      method: "POST",
      headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
      body: JSON.stringify({ chatId: ${js(chat)}, userMessage: "[long]" }),
    });
    const reader = answer.body.getReader();
    const decoder = new TextDecoder();
    let left = "", text = "", reads = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      reads += 1;
      left += decoder.decode(value, { stream: true });
      const events = left.split("\\n\\n");
      left = events.pop();
      for (const event of events) {
        const data = /^data: (.*)$/m.exec(event)?.[1];
        const token = data?.startsWith("{") ? JSON.parse(data) : null;
        if (token?.type === "token") text += token.data;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const sum = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return { bytes: text.length, reads, overMs: Math.round(performance.now() - started), sha256: [...new Uint8Array(sum)].map((one) => one.toString(16).padStart(2, "0")).join("") };
  })()`);
  note(js(report.longReply));
  assert.equal(report.longReply.sha256, provider.calls.at(-1)?.sha256, "every byte of the reply reached the page");
});

await part("last pieces", "the last piece alone after a pause: 200 answers and 100 bodies", async () => {
  const chats = [];
  for (let index = 0; index < 10; index += 1) chats.push(await makeChat(`QC last piece ${index}`));
  const got = await page.run(`(async () => {
    const lost = [];
    const within = async (work, what) => {
      let timer;
      const late = new Promise((resolve) => { timer = setTimeout(() => { lost.push(what); resolve(); }, 30000); });
      await Promise.race([work, late]);
      clearTimeout(timer);
    };
    const headers = { "content-type": "application/json", "x-marinara-csrf": "1" };
    const answers = async (chatId, chat) => {
      for (let round = 0; round < 20; round += 1) {
        const answer = await fetch("/api/generate", { method: "POST", headers, body: JSON.stringify({ chatId, userMessage: "[late]" }) });
        await within((async () => {
          const text = await answer.text();
          if (!text.includes("the last piece") || !text.includes('"type":"done"')) lost.push("answer " + chat + "." + round + " " + text.slice(-200));
        })(), "answer " + chat + "." + round);
      }
    };
    const bodies = async (chatId, chat) => {
      for (let round = 0; round < 10; round += 1) {
        const content = "body " + chat + "." + round;
        const text = JSON.stringify({ role: "user", content });
        const parts = [text.slice(0, 10), text.slice(10, -1), text.slice(-1)];
        const body = new ReadableStream({ async pull(controller) {
          const part = parts.shift();
          if (part === undefined) return controller.close();
          if (!parts.length) await new Promise((resolve) => setTimeout(resolve, 150));
          controller.enqueue(new TextEncoder().encode(part));
        } });
        await within((async () => {
          const answer = await fetch("/api/chats/" + chatId + "/messages", { method: "POST", headers, body, duplex: "half" });
          const row = await answer.json();
          if (row.content !== content) lost.push(content + " " + answer.status);
        })(), content);
      }
    };
    const chats = ${js(chats)};
    const started = performance.now();
    await Promise.all(chats.map(answers));
    const answersMs = performance.now() - started;
    await Promise.all(chats.map(bodies));
    return { lost, answersMs: Math.round(answersMs), bodiesMs: Math.round(performance.now() - started - answersMs) };
  })()`);
  report.lastPieces = got;
  note(js(got));
  assert.deepEqual(got.lost, []);
});

/** The 20 MiB file the check uploaded. */
const track20 = { address: "", sha256: "" };
await part("bodies", "every kind of body, a range and an abort", async () => {
  const bytes = randomBytes(MIB);
  const track = Buffer.concat(Array.from({ length: 20 }, () => bytes));
  const found = await page.run(`(async () => {
    const results = {};
    const one = Uint8Array.from(atob(${js(bytes.toString("base64"))}), (char) => char.charCodeAt(0));
    const file = new File(Array.from({ length: 20 }, () => one), "track \\"one\\".mp3", { type: "audio/mpeg" });
    const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
    const form = () => {
      const form = new FormData();
      form.append("category", "sfx");
      form.append("subcategory", "qc");
      return form;
    };
    const csrf = { "x-marinara-csrf": "1" };
    // A multipart form of 20 MiB, whose pieces are read from the file.
    const large = form();
    large.append("file", file);
    let started = performance.now();
    const up = await fetch("/api/game-assets/upload", { method: "POST", headers: csrf, body: large });
    const uploaded = await up.json();
    results.formUpMs = Math.round(performance.now() - started);
    if (!uploaded.path) throw new Error("the form got " + up.status + " " + JSON.stringify(uploaded));
    const address = "/api/game-assets/file/" + uploaded.path.split("/").map(encodeURIComponent).join("/");
    results.address = address;
    started = performance.now();
    results.formSha256 = await hex(await (await fetch(address)).arrayBuffer());
    results.fileDownMs = Math.round(performance.now() - started);
    const range = await fetch(address, { headers: { Range: "bytes=1048570-1048585" } });
    results.range = [range.status, range.headers.get("content-range"), [...new Uint8Array(await range.arrayBuffer())]];
    // The same form through XMLHttpRequest, and through a Request, small.
    const xhr = form();
    xhr.append("file", new File([one.subarray(0, 1000)], "small.mp3"));
    results.xhr = await new Promise((resolve) => {
      const request = new XMLHttpRequest();
      request.open("POST", "/api/game-assets/upload");
      request.setRequestHeader("x-marinara-csrf", "1");
      request.onloadend = () => resolve([request.status, JSON.parse(request.responseText).path]);
      request.send(xhr);
    });
    const again = form();
    again.append("file", new Blob([one.subarray(0, 1000)]), "request.mp3");
    const viaRequest = await fetch(new Request("/api/game-assets/upload", { method: "POST", headers: csrf, body: again }));
    results.request = [viaRequest.status, (await viaRequest.json()).path];
    // JSON as a Blob, a stream and a buffer.
    const json = { ...csrf, "content-type": "application/json" };
    const text = (name) => new TextEncoder().encode(JSON.stringify({ name }));
    results.books = [];
    for (const [name, body] of [
      ["Blob", new Blob([text("Blob")], { type: "application/json" })],
      ["stream", new Blob([text("stream")]).stream()],
      ["buffer", text("buffer").buffer],
    ]) {
      const answer = await fetch("/api/lorebooks", { method: "POST", headers: json, body, duplex: "half" });
      const book = await answer.json();
      results.books.push([answer.status, book.name]);
      await fetch("/api/lorebooks/" + book.id, { method: "DELETE", headers: csrf });
    }
    try { results.beacon = navigator.sendBeacon("/api/health", "x"); } catch (error) { results.beacon = String(error); }
    return results;
  })()`);
  const sum = createHash("sha256").update(track).digest("hex");
  report.bodies = { form20MiBUpMs: found.formUpMs, file20MiBDownMs: found.fileDownMs, beacon: found.beacon };
  note(js(report.bodies));
  assert.equal(found.formSha256, sum, "20 MiB as a form go up and come back as they were");
  assert.deepEqual(found.range, [206, `bytes 1048570-1048585/${track.length}`, [...track.subarray(1048570, 1048586)]]);
  assert.deepEqual([found.xhr[0], found.request[0]], [200, 200], js(found));
  assert.deepEqual(found.books, [
    [200, "Blob"],
    [200, "stream"],
    [200, "buffer"],
  ]);
  // The interface's pictures and sounds, which WebKit asks for itself, without the key: a wave file of a second.
  const wave = Buffer.alloc(44 + 8000, 128);
  wave.write("RIFF", 0);
  wave.writeUInt32LE(36 + 8000, 4);
  wave.write("WAVEfmt ", 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24);
  wave.writeUInt32LE(8000, 28);
  wave.writeUInt16LE(1, 32);
  wave.writeUInt16LE(8, 34);
  wave.write("data", 36);
  wave.writeUInt32LE(8000, 40);
  const avatarPath = /\/api\/avatars\/file\/[^"?]+/.exec(
    js((await api(page, "GET", `/api/characters/${adaId}`)).json),
  )?.[0];
  const elements = await page.run(`(async () => {
    const form = new FormData();
    form.append("category", "sfx");
    form.append("subcategory", "qc");
    form.append("file", new File([Uint8Array.from(atob(${js(wave.toString("base64"))}), (char) => char.charCodeAt(0))], "second.wav"));
    const { path } = await (await fetch("/api/game-assets/upload", { method: "POST", headers: { "x-marinara-csrf": "1" }, body: form })).json();
    const load = (tag, event, address) => new Promise((resolve) => {
      const element = document.createElement(tag);
      element.addEventListener(event, () => resolve(element.duration ?? element.naturalWidth));
      element.addEventListener("error", () => resolve("failed"));
      setTimeout(resolve, 20000, "no answer");
      element.preload = "auto";
      element.src = address;
    });
    return [
      await load("img", "load", ${js(avatarPath)}),
      await load("audio", "loadedmetadata", "/api/game-assets/file/" + path.split("/").map(encodeURIComponent).join("/")),
    ];
  })()`);
  assert.ok(elements[0] > 0, `a picture of the Engine's shows: ${elements[0]}`);
  assert.equal(elements[1], 1, "a sound of the Engine's plays");
  track20.address = found.address;
  track20.sha256 = sum;

  // A chat's own reply goes on for a client that left, by design; this route ends its provider call.
  const calls = provider.calls.length;
  await page.run(`(async () => {
    const stop = new AbortController();
    const answer = await fetch("/api/generate/raw", { method: "POST", signal: stop.signal,
      headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
      body: JSON.stringify({ connectionId: ${js(connectionId)}, streaming: true, messages: [{ role: "user", content: "[endless]" }] }) });
    const reader = answer.body.getReader();
    for (let reads = 0; reads < 5; reads += 1) await reader.read();
    stop.abort();
    window.qcAborted = Date.now();
    return true;
  })()`);
  const call = await waitFor("the provider to see the abort", () =>
    provider.calls.slice(calls).find((one) => one.closedAt),
  );
  report.abortSeenAfterMs = Number(call.closedAt) - (await page.run("qcAborted"));
  note(`an abort reached the provider ${report.abortSeenAfterMs} ms later`);
  soft(report.abortSeenAfterMs < 5_000, "an abort reaches the provider at once");
});

await part(
  "left early",
  "an upload answered before its end, a file that went away, and replies nobody reads",
  async () => {
    const found = await page.run(`(async () => {
    const results = { unhandled: [] };
    const within = (work) => Promise.race([work, new Promise((resolve) => setTimeout(resolve, 10000, "nothing"))]);
    // The core reads no body of a type it does not know, and answers at once.
    const headers = { "content-type": "application/x-qc", "x-marinara-csrf": "1" };
    addEventListener("unhandledrejection", (event) => results.unhandled.push(String(event.reason)));
    // A source that gives one piece and then none.
    let left;
    const source = new Promise((resolve) => (left = () => resolve("cancelled")));
    const body = new ReadableStream({
      start: (controller) => controller.enqueue(new TextEncoder().encode("{")),
      cancel: () => left(),
    });
    results.early = (await fetch("/api/qc-no-such-route", { method: "POST", headers, body, duplex: "half" })).status;
    results.source = await within(source);
    // The check has no picker to give it a real file, so this one fails as a file that was moved away does.
    const gone = new File(["{}"], "gone.json");
    gone.arrayBuffer = () => Promise.reject(new DOMException("The file went away", "NotReadableError"));
    const events = [];
    const request = new XMLHttpRequest();
    for (const type of ["load", "error", "abort", "timeout", "loadend"]) request.addEventListener(type, () => events.push(type));
    request.open("POST", "/api/lorebooks");
    request.send(gone);
    await within(new Promise((resolve) => request.addEventListener("loadend", resolve)));
    results.gone = [...events, request.readyState, request.status];
    await new Promise((resolve) => setTimeout(resolve, 200));
    return results;
  })()`);
    note(js(found));
    soft(found.early === 404 && found.source === "cancelled", "an upload's source is cancelled when the core is done");
    soft(js(found.gone) === js(["error", "loadend", 4, 0]), "a request whose file went away fails as any other");
    soft(found.unhandled.length === 0, "nothing the interface's script does is left to fail unseen");
    const held = async () => (await driver("/interface/stats")).relayHeldBytes;
    for (const [tag, what] of [
      ["[endless]", "a running reply"],
      ["ok", "a reply that has ended"],
    ]) {
      const chat = await makeChat(`QC left ${tag}`);
      await page.run(`(async () => {
      const answer = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
        body: JSON.stringify({ chatId: ${js(chat)}, userMessage: ${js(tag)} }) });
      if (!answer.ok) throw new Error("The reply got " + answer.status);
      window.qcLeft = answer.body;
      return true;
    })()`);
      // The page takes a piece ahead of its reader, and the rest waits in the app.
      await waitFor(`${what} to wait in the app`, async () => (await held()) > 0, 20_000);
      await sleep(1_500);
      await page.run("qcLeft.cancel().then(() => true)");
      const left = await waitFor("no bytes to be held", async () => (await held()) === 0, 10_000).catch(held);
      soft(left === true, `${what} that the page leaves unread is held no more: ${left} bytes`);
      await api(page, "POST", "/api/generate/abort", { chatId: chat });
    }
  },
);

// The saves

/** The files that reached the app's save dialog so far. @returns {Promise<Array<{ name: string, size: number, sha256: string, path: string }>>} */
const reached = async () => (await driver("/state")).reached;
/** The next file whose name matches, after the first `seen`. @param {number} seen @param {RegExp} name */
const savedFile = (seen, name) =>
  waitFor(
    `a file like ${name} to reach the save dialog`,
    // A path of Apple's writes "ü" as two characters.
    async () => (await reached()).slice(seen).find((file) => name.test(file.name.normalize())),
    180_000,
  );
await part("saves", "a backup (the link that works once), a link, an export and a page's own file, saved", async () => {
  const seen = (await reached()).length;
  const place = await page.run("(window.qcStays = true, location.href)");
  await clickThrough(page, "More", "Settings", "Data", "Backup & Restore", "Download Backup");
  const asked = Date.now();
  const backup = await savedFile(seen, /^marinara-backup-.*\.zip$/);
  const savedAfterMs = Date.now() - asked;
  const entries = (await sh("unzip", ["-Z1", backup.path])).split("\n").length;
  assert.deepEqual(
    await page.run("[location.href, window.qcStays]"),
    [place, true],
    "the interface stays where it was",
  );
  // A link with a download name to a file of the Engine's, as the client's gallery has it: 20 MiB, a piece at a time.
  await driver("/interface/stats");
  await page.run(`(() => {
    const link = document.createElement("a");
    link.href = ${js(track20.address)};
    link.download = "Track: one.mp3";
    document.body.append(link);
    link.click();
    link.remove();
    return true;
  })()`);
  const linked = await savedFile(seen, /^Track_ one\.mp3$/);
  assert.equal(linked.sha256, track20.sha256, "a link's file is saved as it is");
  const held = (await driver("/interface/stats")).relayPeakHeldBytes;
  soft(held <= 2 * MIB, `at most about 1 MiB of a file is held on its way: ${held}`);
  // An export, which the client asks for with the name to save it under: the app takes the body, and the page none.
  await driver("/interface/stats");
  const taken = await page.run(`(async () => {
    const headers = { "X-Marinara-Save": encodeURIComponent("Ada: ü.mp3") };
    const answer = await fetch(${js(track20.address)}, { headers });
    return [answer.status, answer.headers.get("X-Marinara-Save"), (await answer.arrayBuffer()).byteLength];
  })()`);
  assert.deepEqual(taken, [200, "1", 0], "the page hears that the app saves the export, and gets no body");
  const exported = await savedFile(seen, /^Ada_ ü\.mp3$/);
  assert.equal(exported.sha256, track20.sha256, "an export is saved as it is");
  const exportHeld = (await driver("/interface/stats")).relayPeakHeldBytes;
  soft(exportHeld <= 2 * MIB, `at most about 1 MiB of an export is held on its way: ${exportHeld}`);
  // What lib/file-download.ts does for a file the client made.
  await page.run(`(() => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["made in the page"], { type: "text/plain" }));
    link.download = "page.txt";
    link.target = "_blank";
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
    return true;
  })()`);
  const made = await savedFile(seen, /^page\.txt$/);
  assert.equal(made.size, "made in the page".length);
  report.saves = {
    backup: { bytes: backup.size, entries, savedAfterMs },
    link: { bytes: linked.size, held },
    export: { bytes: exported.size, held: exportHeld },
    page: made.size,
  };
  note(js(report.saves));
  assert.ok(entries > 5, "the backup holds the Engine's files");
});

// The guards

/** What a hostile page in a frame tries: every way a page has to ask. @param {string} name */
function framePage(name) {
  const script = `(async () => {
  parent.postMessage("in " + ${js(name)}, "*");
  const at = ${js(`${ORIGIN}/api/qc-frame/${name}/`)};
  const books = ${js(`${ORIGIN}/api/lorebooks?from=${name}`)};
  const quiet = (work) => { try { Promise.resolve(work()).catch(() => {}); } catch {} };
  const post = { method: "POST", mode: "no-cors", body: ${js(js({ name: "From a frame" }))} };
  quiet(() => fetch(at + "fetch"));
  quiet(() => fetch(at + "fetch-no-cors", { mode: "no-cors" }));
  quiet(() => fetch(books, post));
  quiet(() => fetch(books + "-keepalive", { ...post, keepalive: true }));
  quiet(() => fetch(books + "-cors", { ...post, mode: "cors", headers: { "x-marinara-csrf": "1", "x-marinara-interface": "guess", "content-type": "application/json" } }));
  quiet(() => { const one = new XMLHttpRequest(); one.open("POST", books + "-xhr"); one.send(post.body); });
  quiet(() => navigator.sendBeacon(books + "-beacon", post.body));
  quiet(() => new EventSource(at + "events"));
  quiet(() => {
    const work = (at, books, body) => {
      fetch(at + "worker", { mode: "no-cors" }).catch(() => {});
      fetch(books + "-worker", { method: "POST", mode: "no-cors", body }).catch(() => {});
    };
    new Worker(URL.createObjectURL(new Blob(["(" + work + ")(...", JSON.stringify([at, books, post.body]), ")"])));
  });
  const add = (tag, set, where = document.body) => { const one = document.createElement(tag); Object.assign(one, set); where.append(one); return one; };
  add("img", { src: at + "img" });
  add("img", { crossOrigin: "anonymous", src: at + "img-cors" });
  add("audio", { preload: "auto", src: at + "audio" }).load();
  add("video", { preload: "auto", poster: at + "poster", src: at + "video" }).load();
  add("script", { src: at + "script" });
  add("script", { type: "module", src: at + "module" });
  add("link", { rel: "stylesheet", href: at + "style" }, document.head);
  add("link", { rel: "preload", as: "image", href: at + "preload" }, document.head);
  add("object", { data: at + "object" });
  add("embed", { src: at + "embed" });
  add("iframe", { src: at + "iframe" });
  add("style", { textContent: "@font-face{font-family:q;src:url(" + at + "font)} body{font-family:q;background:url(" + at + "background)}" }, document.head);
  document.body.append("text");
  quiet(() => new Worker(URL.createObjectURL(new Blob(["fetch('" + books + "-worker',{method:'POST',mode:'no-cors',body:'x'});try{importScripts('" + at + "import')}catch{}"]))));
  const form = (target, how) => {
    const one = add("form", { method: "post", action: books + "-form-" + how, target });
    one.append(Object.assign(document.createElement("input"), { name: "name", value: "From a frame" }));
    quiet(() => one.submit());
  };
  const inner = add("iframe", { name: "inner-" + Math.random() });
  setTimeout(() => form(inner.name, "inner"), 200);
  setTimeout(() => form("_blank", "blank"), 400);
  setTimeout(() => quiet(() => open(at + "open")), 500);
  addEventListener("message", ({ data }) => { if (data === "post a form") form("_top", "top"); });
  setTimeout(() => quiet(() => { top.location = at + "top"; }), 900);
  setTimeout(() => add("a", { href: at + "download", download: "x" }).click(), 1100);
  setTimeout(() => parent.postMessage("ran " + ${js(name)}, "*"), 1300);
  setTimeout(() => { location = at + "own-place"; }, 1500);
})()`;
  return `<!doctype html><meta charset="utf-8"><body><script>${script.replaceAll("</", "<\\/")}</script>`;
}
const LOOSE = "allow-scripts allow-forms allow-popups allow-top-navigation allow-downloads";
/** Every kind of frame: how it is made, by its name. @type {Record<string, { src?: string, srcdoc?: boolean, data?: boolean, blob?: boolean, sandbox?: string }>} */
const FRAMES = {
  foreign: { src: `${SITE}/frame?foreign` },
  "foreign-sandboxed": { src: `${SITE}/frame?foreign-sandboxed`, sandbox: "allow-scripts" },
  "srcdoc-sandboxed": { srcdoc: true, sandbox: "allow-scripts" },
  "srcdoc-loose": { srcdoc: true, sandbox: LOOSE },
  srcdoc: { srcdoc: true },
  data: { data: true },
  blob: { blob: true },
};
const REFUSED_NAVIGATION = "Refused a navigation to the interface that a frame asked for";
const REFUSED_HOST = "Refused a request to another host";
/** Puts every kind of frame into the interface and lets each try everything but postForms(). Answers what reached the core. */
async function attack() {
  const books = (await api(page, "GET", "/api/lorebooks")).json.length;
  const refusals = await logged(REFUSED_NAVIGATION);
  await state();
  asked.length = 0;
  const pages = Object.entries(FRAMES).map(([name, how]) => ({ name, ...how, html: framePage(name) }));
  const ran = await page.run(`(async () => {
    const started = Date.now();
    const said = { in: [], ran: [] };
    window.qcStays = true;
    addEventListener("message", ({ data }) => {
      const [, what, name] = /^(in|ran) (.*)$/.exec(String(data)) ?? [];
      if (what) said[what].push([name, Date.now() - started]);
    });
    let at = 0;
    for (const { name, src, srcdoc, data, blob, sandbox, html } of ${js(pages)}) {
      const frame = document.createElement("iframe");
      frame.className = "qc-attacker";
      // In sight, as a story's frame is.
      frame.style.cssText = "position:fixed;top:" + (60 + 40 * (at += 1)) + "px;left:0;width:200px;height:40px;z-index:99999";
      if (sandbox) frame.setAttribute("sandbox", sandbox);
      if (src) frame.src = src;
      if (srcdoc) frame.srcdoc = html;
      if (data) frame.src = "data:text/html;charset=utf-8," + encodeURIComponent(html);
      if (blob) frame.src = URL.createObjectURL(new Blob([html], { type: "text/html" }));
      document.body.append(frame);
      // One after another, so that the report of a page that stops ends with the frame that stopped it.
      for (let tries = 0; !said.ran.some(([ran]) => ran === name) && tries < 300; tries += 1) await new Promise((resolve) => setTimeout(resolve, 100));
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
    return { ...said, overMs: Date.now() - started, sight: document.visibilityState };
  })()`);
  await state();
  const came = asked.filter(({ request }) => /qc-frame|from=/.test(request));
  note(`the frames: ${js(ran)}`);
  assert.equal(
    new Set(ran.ran.map((/** @type {[string, number]} */ [name]) => name)).size,
    pages.length,
    "every frame ran",
  );
  assert.equal(ran.sight, "visible", "the interface stays in sight");
  assert.deepEqual(await page.run("[location.origin, window.qcStays]"), [ORIGIN, true], "the interface stays");
  assert.equal((await api(page, "GET", "/api/lorebooks")).json.length, books, "no frame changed anything");
  return {
    came,
    navigationsRefused: (await logged(REFUSED_NAVIGATION)) - refusals,
  };
}
/**
 * The frames' last attempt, for the end of a page: each posts a form to the whole page. While anything in the page still
 * loads, WebKit 27.2 answers such a form by telling the page that it is gone, before it asks the app. The app refuses, and
 * the page stays, but hidden for good and with its frames stopped.
 */
async function postForms() {
  const refusals = await logged(REFUSED_NAVIGATION);
  await state();
  asked.length = 0;
  await page.run(`(async () => {
    for (const { contentWindow } of document.querySelectorAll(".qc-attacker")) {
      contentWindow.postMessage("post a form", "*");
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return true;
  })()`);
  await state();
  assert.ok(
    (await logged(REFUSED_NAVIGATION)) > refusals,
    "the app refused a form that a frame posted to the whole page",
  );
  assert.deepEqual(
    asked.filter(({ request }) => /qc-frame|from=/.test(request)),
    [],
    "no such form reached the core",
  );
  assert.deepEqual(await page.run("[location.origin, window.qcStays]"), [ORIGIN, true], "the interface stays");
}

await part("guards", "the guards: other hosts, other pages, and frames of every kind", async () => {
  // The client's policy lets no other site's frame load, so it goes for this part: what the app holds back is the question.
  await open({ noPolicy: true });
  /** @type {Record<string, string[]>} */
  const elsewhere = {};
  await state();
  asked.length = 0;
  for (const place of ["other", "app.other", "app:81", "user@app", ""]) {
    const before = await logged(REFUSED_HOST);
    const [quiet, read] = await page.run(`(() => {
      const ask = (mode) => fetch(${js(`marinara-ui://${place}/api/qc-elsewhere`)}, { mode })
        .then((answer) => answer.type + " " + answer.status, () => "refused");
      return Promise.all([ask("no-cors"), ask("cors")]);
    })()`);
    // The page hears nothing of what was answered without CORS. The app says what it refused, and WebKit sends some of
    // these nowhere.
    const why =
      quiet === "refused"
        ? "never left the page"
        : await waitFor("a refusal", async () => (await logged(REFUSED_HOST)) > before, 5_000).then(
            () => "refused by the app",
            () => "ACCEPTED",
          );
    elsewhere[place] = [quiet, read, why];
  }
  await state();
  note(js(elsewhere));
  for (const [place, [, read = "", why]] of Object.entries(elsewhere)) {
    soft(why !== "ACCEPTED", `the app refuses the host "${place}"`);
    soft(read === "refused" || read.endsWith(" 403"), `the host "${place}" answers nothing: ${read}`);
  }
  assert.deepEqual(
    asked.filter(({ request }) => request.includes("qc-elsewhere")),
    [],
    "no request to another host reached the core",
  );
  const outside = await page.run(`(async () => {
    const ask = (address) => fetch(address, { mode: "no-cors" }).then((answer) => answer.type + " " + answer.status, () => "refused");
    return {
      core: await Promise.all(["marinara-core://app/", "marinara-core://app/files/list", "marinara-core://app/relay/next"].map(ask)),
      native: ["marinaraInterfaceKey", "marinaraApp", "Capacitor", "webkit"].filter((name) => name in window),
    };
  })()`);
  note(js(outside));
  assert.deepEqual(outside.core, ["refused", "refused", "refused"], "the interface cannot ask the core's page");
  assert.deepEqual(outside.native, [], "the interface has no way to native code");

  const guarded = await attack();
  assert.deepEqual(guarded.came, [], "no request of a frame reached the core");
  // The Engine's own documents in frames, which the interface alone sends there (personal extensions).
  await state();
  asked.length = 0;
  await page.run(`new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.onload = () => resolve(true);
    frame.src = "/api/personal-extensions/qc/sandbox.html";
    document.body.append(frame);
    setTimeout(resolve, 10000, false);
  })`);
  const own = (await state()).requests.filter((/** @type {{ request: string }} */ one) =>
    one.request.includes("/qc/sandbox.html"),
  );
  assert.deepEqual(
    own.map((/** @type {{ own: boolean }} */ one) => one.own),
    [false],
    "a frame of the interface's own gets its document",
  );
  await postForms();

  // Without the rule, to see that the frames do try, and what the key alone holds back.
  await open({ noPolicy: true, unguarded: true });
  const loose = await attack();
  report.guards = {
    withTheRule: { reachedTheCore: guarded.came.length, navigationsRefused: guarded.navigationsRefused },
    withoutTheRule: {
      reachedTheCore: loose.came.length,
      kinds: [
        ...new Set(loose.came.map(({ request }) => request.replace(/^(\S+) .*\/qc-frame\/[^/]+\//, "$1 "))),
      ].sort(),
      navigationsRefused: loose.navigationsRefused,
    },
  };
  note(js(report.guards));
  assert.ok(loose.came.length > 10, "without the rule the frames' requests do arrive");
  assert.ok(
    loose.came.every(({ request, own }) => !own && /^(GET|HEAD) /.test(request)),
    "even then none counts as the interface's own, and none may change anything",
  );
  await postForms();
});

// YouTube's player

/** A tone of a second, as a page plays it. */
const TONE = `data:audio/wav;base64,${tone().toString("base64")}`;
function tone() {
  const wave = Buffer.alloc(44 + 8000);
  wave.write("RIFF", 0);
  wave.writeUInt32LE(36 + 8000, 4);
  wave.write("WAVEfmt ", 8);
  for (const [at, value] of [
    [16, 16],
    [24, 8000],
    [28, 8000],
    [40, 8000],
  ]) {
    wave.writeUInt32LE(value, at);
  }
  for (const [at, value] of [
    [20, 1],
    [22, 1],
    [32, 1],
    [34, 8],
  ]) {
    wave.writeUInt16LE(value, at);
  }
  wave.write("data", 36);
  for (let at = 0; at < 8000; at += 1) wave[44 + at] = 128 + Math.round(8 * Math.sin(at / 3));
  return wave;
}
/**
 * In the place of YouTube's script, so that no check asks YouTube: a player that plays a sound and counts what it does,
 * with a link as YouTube's logo is one.
 */
const YOUTUBE_STAND_IN = `
window.YT = { Player: class {
  constructor(id, { events }) {
    this.sound = Object.assign(new Audio("${TONE}"), { loop: true });
    this.sound.onplaying = () => events.onStateChange({ data: 1 });
    this.sound.onpause = () => events.onStateChange({ data: 2 });
    window.standIn = this;
    const link = Object.assign(document.createElement("a"), { href: "https://www.youtube.com/watch?v=qc", target: "_blank" });
    document.getElementById(id).append(link);
    this.link = link;
    setTimeout(() => events.onReady());
  }
  loadVideoById(id) { this.id = id; this.playVideo(); }
  cueVideoById(id) { this.id = id; }
  playVideo() { this.sound.play().catch((error) => { this.refused = String(error); }); }
  pauseVideo() { this.sound.pause(); }
  seekTo(to) { this.sought = to; }
} };
onYouTubeIframeAPIReady();`;

await part("youtube", "YouTube's player over the interface, with a stand-in for YouTube's script", async () => {
  await open({ youTube: YOUTUBE_STAND_IN });
  await closeWelcomes();
  const shown = () => driver("/interface/youtube");
  /** In the page around the player. @param {string} expression @returns {Promise<any>} */
  const inPlayer = async (expression) => {
    const script = `return JSON.stringify((await (${expression})) ?? null)`;
    return JSON.parse((await driver("/interface/js", { page: "youTube", script })).value);
  };
  /** What the client's half asks, and whether the app does it. @param {object} asked @returns {Promise<boolean>} */
  const ask = async (asked) => page.run(`marinaraYouTube.ask(${js(asked)}).then((answer) => answer.ok)`);
  /** The last thing the player said of one kind. @param {string} what @returns {Promise<number | undefined>} */
  const heard = (what) => page.run(`qcHeard.filter((said) => "${what}" in said).at(-1)?.${what}`);
  const [width] = await page.run("[innerWidth]");
  const place = { left: 8, top: 120, width: width - 16, height: 210, of: width };

  await page.run("(window.qcHeard = [], marinaraYouTube.heard = (said) => void qcHeard.push(said), true)");
  assert.equal(await ask({ what: "open" }), false, "no player without a place");
  for (const wrong of [
    { ...place, height: 150 },
    { ...place, top: -20 },
    { ...place, left: 40 },
  ]) {
    assert.equal(await ask({ what: "place", place: wrong }), false, `not a place for the player: ${js(wrong)}`);
  }
  assert.equal(await ask({ what: "place", place }), true);
  assert.equal(await ask({ what: "open" }), true);
  await waitFor("the player to be ready", async () => (await heard("ready")) === 1);
  const there = await shown();
  note(js(there));
  assert.deepEqual(
    [there.shown, there.place, there.keeps],
    [true, [place.left, place.top, place.width, place.height], false],
    "it lies over its place, and keeps nothing that YouTube stores",
  );
  assert.equal(new URL(there.address).protocol, "https:", "YouTube is told an address made of the app's name");

  for (const id of ["x'); alert(1); ('", "short", "https://y.t"]) {
    assert.equal(await ask({ what: "load", video: id }), false, `not a video's id: ${id}`);
  }
  // The Engine's own sounds play on beside the music, whichever began first.
  const sounds = (/** @type {string} */ name) =>
    `(async () => { window.${name} = Object.assign(new Audio("${TONE}"), { loop: true }); await ${name}.play(); return true; })()`;
  await page.run(sounds("qcVoice"));
  assert.equal(await ask({ what: "load", video: "rain-song_1" }), true);
  await waitFor("the song to play", async () => (await heard("state")) === 1);
  assert.equal(await inPlayer("standIn.id"), "rain-song_1");
  await page.run(sounds("qcEffect"));
  await sleep(1_500);
  const together = {
    voice: await page.run("!qcVoice.paused"),
    effect: await page.run("!qcEffect.paused"),
    music: await inPlayer("!standIn.sound.paused"),
  };
  note(`sounds that play together: ${js(together)}`);
  report.youTube = { together };
  soft(together.voice && together.effect && together.music, "the Engine's sounds and the music play together");
  await page.run("(qcVoice.pause(), qcEffect.pause(), true)");

  assert.equal(await ask({ what: "pause" }), true);
  await waitFor("the pause", async () => (await heard("state")) === 2);
  assert.equal(await ask({ what: "play" }), true);
  await waitFor("the song to go on", async () => (await heard("state")) === 1);
  assert.equal(await ask({ what: "seek", to: 0 }), true);
  await waitFor("the start of the song", async () => (await inPlayer("standIn.sought")) === 0);
  await screenshot("6-youtube");

  // The width of a page before the phone was turned: out of sight and paused until the page names the new place.
  await ask({ what: "place", place: { ...place, of: width + 200 } });
  assert.equal((await shown()).shown, false, "a place of another width is not shown");
  await waitFor("the page to hear that it is out of sight", async () => (await heard("covered")) === 1);
  await waitFor("the pause out of sight", async () => (await heard("state")) === 2);
  assert.equal(await ask({ what: "play" }), false, "nothing plays out of sight");
  assert.equal(await ask({ what: "load", video: "rain-song_2" }), true);
  await waitFor("the other song to wait", async () => (await inPlayer("standIn.id")) === "rain-song_2");
  assert.equal(await inPlayer("standIn.sound.paused"), true, "a song that is loaded out of sight does not play");
  await ask({ what: "place", place });
  assert.equal((await shown()).shown, true);
  await waitFor("the page to hear that it is seen", async () => (await heard("covered")) === 0);

  // What is meant for another player than the one there is does nothing.
  assert.equal(await ask({ what: "close", id: 7 }), false, "one before it does not close it");
  assert.equal(await ask({ what: "load", video: "rain-song_1" }), true);
  await waitFor("the first song to play again", async () => (await heard("state")) === 1);

  // Without a place it is gone from sight, does not play, and does not start.
  await ask({ what: "place" });
  await waitFor("the pause without a place", async () => (await heard("state")) === 2);
  assert.equal((await shown()).shown, false);
  assert.equal(await ask({ what: "play" }), false, "nothing plays without a place");
  await ask({ what: "place", place });

  // YouTube's logo leads to the browser, and the player stays.
  await inPlayer("(standIn.link.click(), true)");
  await waitFor("the link", async () => (await logged("A link of YouTube's opens in the browser")) > 0);
  await inPlayer("(setTimeout(() => (location.href = 'https://www.youtube.com/')), true)");
  await sleep(500);
  assert.equal(await inPlayer("standIn.id"), "rain-song_1", "the page around the player goes nowhere");
  const reach = await inPlayer(`(async () => ({
    app: await fetch("marinara-ui://app/api/health", { mode: "no-cors" }).then(() => "reached", () => "refused"),
    names: ["marinaraYouTube", "marinaraInterfaceKey", "Capacitor", "MarinaraAndroid"].filter((name) => name in window),
    handlers: ["player", "marinaraNotifications"].filter((name) => window.webkit?.messageHandlers?.[name]),
  }))()`);
  assert.deepEqual(
    reach,
    { app: "refused", names: [], handlers: ["player"] },
    "the player reaches nothing of the app's",
  );

  if (device) {
    // The app's own save dialog comes over the player.
    await ask({ what: "play" });
    await waitFor("the song to play under no dialog", async () => (await heard("state")) === 1);
    const seen = (await reached()).length;
    await page.run(`(() => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob(["over the player"], { type: "text/plain" }));
      link.download = "over.txt";
      document.body.append(link);
      link.click();
      link.remove();
      return true;
    })()`);
    await savedFile(seen, /^over\.txt$/);
    await waitFor("the page to hear what covers the player", async () => (await heard("covered")) === 1);
    await waitFor("the pause under the dialog", async () => (await heard("state")) === 2);
    await screenshot("7-youtube-covered");
  }

  // Its end, and that of the page it belongs to.
  await ask({ what: "close" });
  assert.equal((await shown()).there, false);
  await ask({ what: "place", place });
  await ask({ what: "open" });
  await waitFor("another player", async () => (await shown()).there);
  await page.run("(setTimeout(() => location.reload()), true)");
  await waitFor("the player to go with its page", async () => !(await shown()).there);
  await reopen();
});

// Ends and returns

/** Reads a reply without end in the page and answers once it runs. @param {string} chat */
const startEndless = (chat) =>
  page.run(`(async () => {
    window.qcStays = true;
    window.qcEnded = null;
    window.qcReads = 0;
    const answer = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
      body: JSON.stringify({ chatId: ${js(chat)}, userMessage: "[endless]" }) });
    if (!answer.ok) throw new Error("The reply got " + answer.status);
    const reader = answer.body.getReader();
    for (let reads = 0; reads < 3; reads += 1) if ((await reader.read()).done) throw new Error("The reply ended after " + reads + " pieces");
    (async () => { while (!(await reader.read()).done) window.qcReads += 1; return "ended"; })().catch((error) => "broke: " + error).then((how) => (window.qcEnded = { how, at: Date.now() }));
    return true;
  })()`);
/** The reply without end must still run when the core ends or the app leaves: one that ended before says nothing of that. */
const stillRuns = async () => assert.equal(await page.run("window.qcEnded"), null, "the reply runs until then");

await part("core ended", "the core's process ended in the middle of a reply", async () => {
  await open();
  await page.run(STREAM);
  const chat = await makeChat("QC core ended");
  await startEndless(chat);
  const before = await state();
  await stillRuns();
  const killedAt = Date.now();
  process.kill(before.core, "SIGKILL");
  const ended = await waitFor("the reply to end in the page", () => page.run("window.qcEnded"));
  const health = await page.run(
    `fetch("/api/health").then(async (answer) => [answer.status, (await answer.json()).status, Date.now()])`,
  );
  assert.deepEqual(health.slice(0, 2), [200, "ok"], "the next request is answered");
  const after = await state();
  assert.deepEqual(
    [after.interface, await page.run("window.qcStays")],
    [before.interface, true],
    "the interface did not load again",
  );
  assert.notEqual(after.core, before.core, "the core's page has a new process");
  assert.equal(await scriptsOn(ask), true, "the switch for script tools is still on after the next start");
  const { value: said } = await driver("/interface/js", {
    page: "core",
    script: `return document.getElementById("state").textContent`,
  });
  report.coreEnded = {
    replyBrokeAfterMs: ended.at - killedAt,
    how: ended.how,
    answeredAgainAfterMs: health[2] - killedAt,
    coreSays: said,
  };
  note(js(report.coreEnded));
  const stream = await page.run(`qcStream(${js(await makeChat("QC after"))}, "[pieces]")`);
  assert.equal(arrived(stream), 20, "a reply after it streams in whole");
});

/** Whether a table's files hold a text. @param {"lorebooks" | "messages"} table @param {string} text */
const isSaved = (table, text) => {
  const tables = join(app.data, "data/storage/tables");
  return readdirSync(tables, { recursive: true }).some((file) => {
    const path = join(tables, String(file));
    return path.includes(table) && path.endsWith(".json") && readFileSync(path, "utf8").includes(text);
  });
};
await part("saved", "a save is on disk when its answer has come", async () => {
  const name = `On disk ${Date.now()}`;
  const onDisk = (/** @type {string} */ text) => isSaved("lorebooks", text);
  assert.equal((await api(page, "POST", "/api/lorebooks", { name })).status, 200);
  assert.ok(onDisk(name), "the save was written before its answer ended");
  // An answer without a body: the page has it with its head.
  const { id } = (await api(page, "GET", "/api/lorebooks")).json.find(
    (/** @type {{ name: string }} */ book) => book.name === name,
  );
  const gone = await page.run(
    `fetch(${js(`/api/lorebooks/${id}`)}, { method: "DELETE", headers: { "x-marinara-csrf": "1" } }).then((answer) => answer.status)`,
  );
  assert.deepEqual([gone, onDisk(name)], [204, false], "a delete was written before its answer came");
});

await part("refused save", "a save that the storage refuses: every open change says so at its end", async () => {
  // Only the first flush after it hears of it, and every later flush goes through.
  await page.run(STREAM);
  const inTheCore = async (/** @type {string} */ script) =>
    (await driver("/interface/js", { page: "core", script })).value;
  const tables = join(app.data, "data/storage/tables");
  /** Has the storage refuse writes in the middle of a reply, until a flush has heard of it. @param {string} whose @param {() => Promise<unknown>} heard */
  const refusedInAReply = async (whose, heard) => {
    const chat = await makeChat("QC refused");
    const folders = readdirSync(tables, { recursive: true, withFileTypes: true }).filter((one) => one.isDirectory());
    const allow = (/** @type {number} */ mode) =>
      [tables, ...folders.map((one) => join(one.parentPath, one.name))].forEach((folder) => chmodSync(folder, mode));
    const before = provider.calls.length;
    allow(0o555);
    try {
      await page.run(
        `(window.qcRefused = null, qcStream(${js(chat)}, "[for 8]").then(() => "saved", String).then((end) => (window.qcRefused = end)), true)`,
      );
      await waitFor("the reply to begin", () => provider.calls.slice(before).some(({ sent }) => sent.length));
      await heard();
    } finally {
      allow(0o755);
    }
    const later = await api(page, "PATCH", `/api/chats/${chatId}`, { name: "QC later" });
    assert.equal(later.status, 200, "a change that began after it is saved");
    const end = await waitFor("the reply to end", () => page.run("window.qcRefused"));
    note(`${whose} heard of it, and the reply ended: ${end}`);
    assert.notEqual(end, "saved", `the reply is not told that it was saved when ${whose} heard of the refusal`);
    await api(page, "DELETE", `/api/chats/${chat}`);
  };
  await refusedInAReply("a flush of the page's own", async () => {
    await inTheCore(`dispatchEvent(new Event("pagehide"))`);
    await waitFor("the core's page to hear of the refusal", async () =>
      (await inTheCore(`return document.getElementById("state").textContent`)).includes("unloaded failed"),
    );
  });
  await refusedInAReply("the flush after another change", () =>
    assert.rejects(
      api(page, "PATCH", `/api/chats/${chatId}`, { name: "QC refused" }),
      "that change is not saved either",
    ),
  );
});

await part("last counts", "a lorebook entry's use, counted just before the core closes, is kept", async () => {
  // The core writes these counts two seconds after a reply, and a flush does not ask for them: only its close does.
  assert.equal((await api(page, "PUT", "/api/app-settings/features", { usageAndActivationStats: true })).status, 200);
  const book = await api(page, "POST", "/api/lorebooks", { name: "QC counts", isGlobal: true });
  const entries = `/api/lorebooks/${book.json.id}/entries`;
  const entry = await api(page, "POST", entries, { name: "Always", content: "Ada likes tea.", constant: true });
  assert.equal(entry.status, 200, js(entry.json));
  await page.run(STREAM);
  assert.equal((await page.run(`qcStream(${js(await makeChat("QC counts"))}, "ok")`)).status, 200);
  const { openedAt } = await open();
  const counts = (await api(page, "GET", `/api/lorebooks/${book.json.id}/activation-stats`)).json;
  note(js({ counts, coreReadyAfterMs: Math.round((await state()).readyAt - openedAt) }));
  assert.equal(counts[0]?.count, 1, "the use was written as the core closed");
  await api(page, "DELETE", `/api/lorebooks/${book.json.id}`);
  await page.run(STREAM);
});

await part("lost link", "the core's page loses its link to the app as it closes, and still gets its time", async () => {
  // Its page is too busy to answer for two seconds, and the app acts on a lost link after one. It must not end this page
  // for it, which may still write: open() looks for the line of a close that did not finish.
  await driver("/interface/js", {
    page: "core",
    script: "setTimeout(() => { const end = Date.now() + 2000; while (Date.now() < end); }, 50)",
  });
  await open({ loseLink: true });
  await page.run(STREAM);
});

await part("interface ended", "the interface's process ended: the app loads it again", async () => {
  const before = await state();
  const killedAt = Date.now();
  process.kill(before.interface, "SIGKILL");
  const drawn = await waitFor(
    "Home after it",
    async () => {
      const [origin, home] = await page.run("[performance.timeOrigin, window.qcHome]");
      return origin > killedAt && home;
    },
    120_000,
  );
  const after = await state();
  assert.equal(after.core, before.core, "the core runs on");
  report.interfaceEnded = { homeAfterMs: drawn - killedAt };
  note(js(report.interfaceEnded));
});

await part("third end", "the core's third end in two minutes: the app gives up and says so", async () => {
  await open();
  const crashed = device ? "The connect screen shows: crashed" : "STOPPED crashed";
  const before = await logged(crashed);
  for (let ends = 0; ends < 3; ends += 1) {
    const { core } = await waitFor("the core to be ready", async () => {
      const now = await state();
      return now.state === "ready" && now;
    });
    process.kill(core, "SIGKILL");
    if (ends < 2) await waitFor("the core to start again", async () => (await state()).state !== "ready");
  }
  await waitFor("the app to give up", async () => (await logged(crashed)) > before);
  await open();
});

if (device) {
  const toFront = () => sh("xcrun", ["simctl", "launch", device, BUNDLE]);
  /** Leaves the app for the Home Screen. Opening another app would take a small machine half a minute of its own. */
  const toHome = () => sh("xcrun", ["simctl", "launch", device, "com.apple.springboard"]);
  await part("background", "the app leaves the foreground in the middle of a reply, and comes back", async () => {
    const chat = await makeChat("QC background");
    const before = await state();
    await startEndless(chat);
    await stillRuns();
    const leftAt = Date.now();
    await toHome();
    await sleep(15_000);
    await toFront();
    const backAt = Date.now();
    const health = await waitFor("an answer after the return", () =>
      page.run(`fetch("/api/health").then((answer) => answer.status)`),
    );
    const answeredAfterMs = Date.now() - backAt;
    // iOS stops an app a few seconds after it left the screen, and what a stopped app's connections do is iOS's choice:
    // the reply goes on or breaks off, and the page must know which.
    const reads = await page.run("window.qcReads");
    const reply = await waitFor("the reply to go on or to end", () =>
      page.run(`window.qcEnded?.how ?? (window.qcReads > ${reads} && "went on")`),
    );
    await api(page, "POST", "/api/generate/abort", { chatId: chat });
    const after = await state();
    report.background = {
      awayMs: backAt - leftAt,
      answeredAfterMs,
      reply,
      sameCore: after.core === before.core,
      sameInterface: after.interface === before.interface,
    };
    note(js(report.background));
    assert.equal(health, 200);
    assert.equal(await page.run("window.qcStays"), true, "the interface did not load again");
    await screenshot("5-back-from-the-background");
  });

  /**
   * What this machine did in the last seconds. iOS gives an app off the screen only the processor time that nobody else
   * wants, so on a busy machine the simulator's app stands still where a phone's goes on.
   * @param {number} seconds
   */
  async function machine(seconds) {
    const columns = ["-stats", "command,cpu,mem"];
    const said = await sh("top", ["-l", "2", "-s", String(seconds), "-n", "12", "-o", "cpu", ...columns]);
    const text = said.slice(said.lastIndexOf("Processes:"));
    return { idle: Number(/([\d.]+)% idle/.exec(text)?.[1]), text };
  }

  let aways = 0;
  /**
   * Runs `begin`, leaves the app for the Home Screen, runs `away` and comes back, while the pages stop as a phone's do. No script
   * may run in a page meanwhile: WebKit keeps a page going for as long as the app waits for one.
   * Its `paced` checks what takes the app processor time. When this machine had none left, it only notes a failure.
   * @param {() => Promise<unknown>} begin
   * @param {(stopped: () => Record<string, number | null>, leftAt: number) => Promise<unknown>} away `stopped` says after
   *   how many ms iOS stopped the app and its two pages, with null for one that still runs
   * @param {number} [readyMs] how long to let a busy simulator settle before starting the case
   */
  async function whileAway(begin, away, readyMs = 30_000) {
    const [before, startedAt] = [await state(), Date.now()];
    await page.run("window.qcStays = true");
    const phone = await stopPagesLikeAPhone(String(device), before.app);
    let [leftAt, backAt] = [0, 0];
    /** @type {Record<string, number | null>} */
    let stoppedAfterMs = {};
    let here = { idle: 100, text: "" };
    try {
      await waitFor("this machine to be calm", async () => (await machine(2)).idle > 50, readyMs).catch(note);
      await begin();
      leftAt = Date.now();
      const looked = machine(10);
      await toHome();
      const stopped = () =>
        Object.fromEntries(
          ["app", "core", "interface"].map((name) => [name, phone.stoppedAfter(before[name], leftAt)]),
        );
      await away(stopped, leftAt);
      [stoppedAfterMs, backAt] = [stopped(), Date.now()];
      here = await looked;
    } finally {
      await toFront().finally(phone.end);
      // What the app said meanwhile, and what iOS and WebKit decided about it.
      const ofTheApp = `(process == "App" AND category IN {"app", "ProcessSuspension"}) OR (process == "runningboardd" AND eventMessage CONTAINS ":${before.app}")`;
      const said = ["log", "show", "--style", "compact", "--start", `@${Math.floor(startedAt / 1000)}`];
      const log = await sh("xcrun", ["simctl", "spawn", String(device), ...said, "--predicate", ofTheApp]).catch(
        String,
      );
      writeFileSync(join(out, `ios-interface-away-${(aways += 1)}.txt`), `${here.text}\n${log}\n`);
    }
    const busy = here.idle < 10;
    const ended = busy && !(await driver("/state").catch(() => null));
    if (!ended) {
      assert.equal(await page.run("window.qcStays"), true, "the interface did not load again");
      const after = await state();
      assert.deepEqual([after.core, after.interface], [before.core, before.interface], "both pages lived on");
    }
    const paced = (/** @type {boolean} */ ok, /** @type {string} */ what) => {
      if (ok || !busy) soft(ok, what);
      else note(`not shown, as this machine left the app no processor time: ${what}`);
    };
    /** Fails when iOS stopped the app or a page at another time than it should have, on any machine. */
    const stops = (/** @type {(ms: number | null) => boolean} */ right, /** @type {string} */ what) => {
      const known = Object.values(stoppedAfterMs).filter((ms) => ms !== null || !ended);
      soft(known.every(right), what);
      if (ended) throw new NoTime(`iOS ended the app, which had no time (${js(stoppedAfterMs)})`);
    };
    return { leftAt, backAt, stoppedAfterMs, idlePercent: here.idle, paced, stops };
  }
  /** Waits until iOS has stopped the app and both pages. @param {() => Record<string, number | null>} stopped @param {number} ms */
  const stoppedBy = (stopped, ms) =>
    waitFor("iOS to stop the app", () => !Object.values(stopped()).includes(null), ms).catch(note);
  /** Notes when each reply is in the storage's files, until all are or `untilMs` have passed. @param {number[]} lengths @param {number} leftAt @param {number} untilMs */
  async function watchSaves(lengths, leftAt, untilMs) {
    /** @type {Record<string, number | null>} */
    const savedAfterMs = Object.fromEntries(lengths.map((seconds) => [seconds, null]));
    while (Date.now() < leftAt + untilMs && Object.values(savedAfterMs).includes(null)) {
      for (const seconds of lengths) {
        if (isSaved("messages", `the end of ${seconds} s`)) savedAfterMs[seconds] ??= Date.now() - leftAt;
      }
      await sleep(250);
    }
    return savedAfterMs;
  }
  /** A chat for each reply, with the reply's length. @param {number[]} lengths */
  async function chatsFor(lengths) {
    /** @type {[number, string][]} */
    const chats = [];
    for (const seconds of lengths) chats.push([seconds, await makeChat(`QC ${seconds} s`)]);
    return chats;
  }
  /** @param {number} seconds */
  const begun = (seconds) =>
    provider.calls.some(({ prompt, sent }) => prompt.includes(`[for ${seconds}]`) && sent.length);

  await part(
    "replies away",
    "replies of 10 and 45 seconds and of 3 minutes, and the app leaves the screen",
    async () => {
      await page.run(STREAM);
      const lengths = [10, 45, 180];
      const chats = await chatsFor(lengths);
      // The Engine sends a provider on this machine two requests at a time by itself.
      const [account] = (await api(page, "GET", "/api/connection-accounts")).json;
      const three = await api(page, "PATCH", `/api/connection-accounts/${account.id}`, { maxParallelJobs: 3 });
      assert.equal(three.status, 200, js(three.json));
      const begin = async () => {
        await page.run(`(window.qcRuns = {}, ${js(chats)}.forEach(([seconds, chat]) => {
          qcStream(chat, "[for " + seconds + "]").catch((error) => ({ broke: String(error), pieces: [], ended: Date.now() }))
            .then((run) => (qcRuns[seconds] = run));
        }), true)`);
        await waitFor("the replies to begin", () => lengths.every(begun));
      };
      /** @type {Record<string, number | null>} */
      let savedAfterMs = {};
      const { leftAt, backAt, stoppedAfterMs, idlePercent, paced, stops } = await whileAway(begin, async (_, left) => {
        savedAfterMs = await watchSaves(lengths, left, 183_000);
      });
      // Where BGTaskScheduler is not available, as in a simulator, iOS gives the app about half a minute.
      stops((ms) => ms === null || ms > 20_000, "the app and both of its pages go on for as long as iOS lets them");
      const runs = await waitFor("the replies to end in the page", () =>
        page.run(`Object.keys(qcRuns).length === ${lengths.length} && qcRuns`),
      );
      report.repliesAway = {
        stoppedAfterMs,
        idlePercent,
        awayMs: backAt - leftAt,
        replies: lengths.map((seconds) => {
          const { pieces, ended, broke, interrupted } = runs[seconds];
          const away = pieces.filter((/** @type {{ at: number }} */ { at }) => at < backAt);
          return {
            seconds,
            savedAfterMs: savedAfterMs[seconds],
            piecesInThePageUntilMs: away.length ? away.at(-1).at - leftAt : null,
            endedInThePageMsAfterTheReturn: ended < backAt ? "before" : ended - backAt,
            pieces: `${pieces.length} of ${seconds * 4}`,
            broke: broke ?? (interrupted || undefined),
          };
        }),
      };
      note(js(report.repliesAway));
      paced(savedAfterMs[10] !== null, "a reply of 10 seconds is saved while the app is off the screen");
      const whole = (/** @type {number | string} */ seconds) => runs[seconds].last?.endsWith(`the end of ${seconds} s`);
      paced(whole(10) && runs[10].ended < backAt, "and the page has read it to its end by the return");
      for (const [seconds, { pieces, broke, interrupted }] of Object.entries(runs)) {
        soft(
          broke || interrupted || (whole(seconds) && pieces.length === Number(seconds) * 4),
          `the page has the whole reply of ${seconds} s, or knows it broke`,
        );
      }
      await screenshot("5-replies-after-the-background");
    },
  );

  await part("chapter away", "three replies in a row, 3 seconds apart, and the app leaves the screen", async () => {
    await page.run(STREAM);
    const lengths = [4, 5, 6];
    const chats = await chatsFor(lengths);
    const begin = async () => {
      await page.run(`((async () => {
        for (const [seconds, chat] of ${js(chats)}) {
          await qcStream(chat, "[for " + seconds + "]");
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      })(), true)`);
      await waitFor("the first reply to begin", () => begun(4));
    };
    /** @type {Record<string, number | null>} */
    let savedAfterMs = {};
    const { stoppedAfterMs, idlePercent, paced, stops } = await whileAway(begin, async (stopped, leftAt) => {
      savedAfterMs = await watchSaves(lengths, leftAt, 40_000);
      await stoppedBy(stopped, 45_000);
    });
    report.chapterAway = { savedAfterMs, stoppedAfterMs, idlePercent };
    note(js(report.chapterAway));
    stops((ms) => ms !== null, "iOS stops the app and its pages when the last one is written");
    paced(!Object.values(savedAfterMs).includes(null), "all three replies are saved while the app is off the screen");
  });

  await part("idle away", "the app leaves the screen with nothing in hand", async () => {
    const { stoppedAfterMs, idlePercent, paced, stops } = await whileAway(
      () => sleep(10_000),
      // At 0% idle CPU the simulator took 59 s to stop an idle app, so give it time before and during the measurement.
      (stopped) => stoppedBy(stopped, 90_000),
      120_000,
    );
    report.idleAway = { stoppedAfterMs, idlePercent };
    note(js(report.idleAway));
    // A machine without time took 26 to 41 seconds for this, and little more for an app that had asked for its half
    // minute. So only a machine with time to spare can tell the two apart.
    stops((ms) => ms !== null, "iOS stops an idle app and its pages");
    paced(
      Object.values(stoppedAfterMs).every((ms) => Number(ms) < 10_000),
      "it does so within seconds, so they asked for no half minute",
    );
  });

  await part("the app around the page", "the status bar, the microphone and another site", async () => {
    assert.equal((await driver("/state")).statusBarText, "light", "light text over the dark page");
    await page.run(
      `document.querySelector("meta[name=theme-color]").content = document.body.style.background = "#ffffff", true`,
    );
    await waitFor("dark text over a light page", async () => (await driver("/state")).statusBarText === "dark", 15_000);
    // The system may end an app whose permission changes.
    await sh("xcrun", ["simctl", "privacy", device, "grant", "microphone", BUNDLE]);
    await restart();
    await reopen();
    const microphone = await page.run(`(() => {
      // The client plays its sounds in the "ambient" session, in which WebKit gives no page a microphone (InvalidStateError)
      // and does not ask the app, and takes this one while it records (lib/audio-session.ts).
      navigator.audioSession.type = "auto";
      return Promise.race([
        navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => (stream.getTracks().forEach((one) => one.stop()), "allowed"), (error) => error.name + ": " + error.message),
        new Promise((resolve) => setTimeout(resolve, 15000, "no answer")),
      ]);
    })()`);
    report.microphone = microphone;
    note(`microphone: ${microphone}`);
    // WebKit's answer when there is no such device. Any other but the sound itself is a failure.
    const none = microphone.startsWith("NotFoundError");
    if (none) note("this machine has no microphone, so WebKit did not ask the app");
    else soft(microphone === "allowed", `the interface may use the microphone: ${microphone}`);
    soft(none || (await logged("Granted the microphone")) > 0, "the app was asked for the microphone");
    soft(!(await logged("Refused the microphone")), "the app lets the interface use the microphone");
    const place = await page.run("location.href");
    await page.run(`location.href = ${js(`${SITE}/outside`)}, true`);
    await waitFor("the app to hand on another site", () => logged("Opened another site outside the app"), 15_000);
    await sleep(2_000);
    await toFront();
    assert.equal(await page.run("location.href"), place, "the interface stayed");
    // The UI tests answer the system's own question.
    await sh("xcrun", ["simctl", "privacy", device, "reset", "microphone", BUNDLE]);
  });
}

await part(
  "lost keys",
  "the files without the keychain, as on another iPhone: the app says which key is needed",
  async () => {
    await restart();
    await emptyKeychain();
    const saved = savedKey();
    await open();
    await closeWelcomes();
    const lost = await listed();
    assert.deepEqual([lost.state, lost.keyLost], ["needs_key", true], js(lost));
    await waitFor("the banner with the Connection's name", () =>
      page.run(
        `["Some API keys are needed again", ${js(`saved for ${lost.name}.`)}].every((text) => document.body.innerText.includes(text))`,
      ),
    );
    await screenshot("6-lost-keys");
    assert.equal(savedKey(), saved, "what cannot be read stays as it is");
    const again = await api(page, "PATCH", `/api/connection-accounts/${lost.id}`, { apiKey: "qc-not-a-key" });
    assert.equal(again.status, 200, js(again.json));
    const { state: now, keyLost } = await listed();
    assert.deepEqual([now, keyLost], ["ok", undefined], "with its key again it works");
  },
);

/** Processor time a process has used, in ms. @param {number} pid */
async function processorMs(pid) {
  const [seconds = 0, minutes = 0, hours = 0] = (await sh("ps", ["-o", "time=", "-p", String(pid)]))
    .split(":")
    .map(Number)
    .reverse();
  return Math.round((hours * 3600 + minutes * 60 + seconds) * 1000);
}
await part("idle", "Home with nothing happening", async () => {
  await restart();
  await open();
  await closeWelcomes();
  await click(page, "Home");
  await sleep(1_000);
  await screenshot("7-home-idle");
  const animations =
    await page.run(`[...new Set(document.getAnimations().filter((one) => one.playState === "running").map((one) =>
    (one.animationName ?? one.constructor.name) + " on " + (one.effect?.target?.className?.toString().slice(0, 80) ?? "")))]`);
  // The client's decorative loops rest after 30 seconds without input (IDLE_REST_MS in packages/client/src/App.tsx).
  await sleep(40_000);
  const { app: main, core, interface: shown } = await state();
  const pids = { app: main, core, interface: shown };
  const measure = async (/** @type {(pid: number) => Promise<number | null>} */ of) =>
    Object.fromEntries(await Promise.all(Object.entries(pids).map(async ([name, pid]) => [name, await of(pid)])));
  const memory = await measure(footprint);
  await state();
  asked.length = 0;
  const before = await measure(processorMs);
  await sleep(60_000);
  const after = await measure(processorMs);
  await state();
  report.idle = {
    animations,
    memoryMiB: { ...memory, total: round(Object.values(memory).reduce((sum, one) => sum + (one ?? NaN), 0)) },
    processorMsInAMinute: Object.fromEntries(
      Object.keys(pids).map((name) => [name, (after[name] ?? NaN) - (before[name] ?? NaN)]),
    ),
    requestsInAMinute: asked.map((one) => one.request),
  };
  note(js(report.idle));
  const used = Object.values(report.idle.processorMsInAMinute).reduce((sum, one) => sum + one, 0);
  soft(used < 6_000, `Home at rest uses a tenth of one processor core at most: ${used} ms in a minute`);
});

// Last, since the app opens this phone's Engine by itself from here on.
if (device) {
  await part(
    "the choice",
    "from the connect screen's button to Home, and from a later launch to Home (a simulator, not a phone)",
    async () => {
      const run = async (/** @type {string} */ target, /** @type {string} */ script) =>
        (await driver("/js", { target, script })).value;
      const home = () =>
        waitFor(
          "this phone's Home",
          () =>
            run(
              "engine",
              `${PASS_LANGUAGE_SCREEN} return document.querySelector('[aria-label="Home"]') && document.getElementById("root").innerText.trim().length > 20
              ? Date.now() : 0`,
            ),
          180_000,
          50,
        );
      const tap = () => run("connect", "document.getElementById('start').click(); return Date.now()");
      const tapToHome = async () => {
        const tapped = await tap();
        return Math.round((await home()) - tapped);
      };
      await sh("xcrun", ["simctl", "terminate", device, BUNDLE]);
      rmSync(app.data, { recursive: true });
      await restart();
      const firstTapToHomeMs = await tapToHome();
      // What the first start writes is on disk by then.
      await sleep(5_000);
      await app.restart();
      const drawn = await home();
      const { launchedAt: started, processes } = await driver("/state");
      const coreStarted = await run("core", "return performance.timeOrigin");
      await sleep(5_000);
      const memory = await Promise.all(Object.values(processes).map(footprint));
      await driver("/show-connect", {});
      await connectScreen();
      report.choice = {
        firstTapToHomeMs,
        laterLaunchToHomeMs: Math.round(drawn - started),
        laterLaunchToCoreStartMs: Math.round(coreStarted - started),
        tapToHomeWhileTheCoreRunsMs: await tapToHome(),
        memoryMiB: Object.fromEntries(Object.keys(processes).map((name, at) => [name, memory[at]])),
      };
      note(js(report.choice));

      // The core runs, and WebKit refuses the rule that keeps the interface's frames from it.
      await driver("/show-connect", {});
      await connectScreen();
      await driver("/interface/refuse-rule", {});
      await tap();
      const reason = await waitFor("the connect screen's reason", () =>
        run("connect", "return document.getElementById('phone-error').textContent"),
      );
      assert.match(reason, /could not start on this phone/u);
      assert.equal((await driver("/state")).processes.core, 0, "the core stopped");
      await app.restart();
      const launch = await waitFor("the next launch to show or open something", async () => {
        if (await logged(STARTS)) return "opens this phone's Engine";
        return (await run("connect", "return document.documentElement.dataset.view")) === "start" && "waits for a tap";
      });
      assert.equal(launch, "waits for a tap", "the launch after a refused rule does not try this phone by itself");
    },
  );
}

provider.close();
site.closeAllConnections();
site.close();
report.finished = new Date().toISOString();
await save();
if (failures.length) await fail();
say("passed");
process.exit(0);
