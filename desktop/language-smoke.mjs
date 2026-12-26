// @ts-check
// The language of the app's own text (language.mjs, README "Language"): node language-smoke.mjs <executable> on a
// packaged app, or without one on the checkout's build (pnpm build first). It starts the app with test packs in its data
// folder, chooses a language in the page's own Settings, and reads what the app would show: the labels of each tray
// menu it builds, its message boxes and its progress window. A stub, loaded before the app's first line as in
// takeover-smoke.mjs, records them and keeps every window hidden. The cases, each reported on its own:
// - no choice yet, or English on the first start's language screen: English;
// - Polish chosen in Settings: the tray menu and the restart question are in Polish without a restart, with the texts
//   the pack lacks in English and the buttons in their places;
// - a page of another origin in the window, which says it is in German: not followed;
// - a pack with harmful texts (markup, a missing folder, a button named like one of the system's, two buttons with the
//   same name): each unfit text shows in English, and the buttons do what they did;
// - a move of the data folder in a right-to-left language, on a packaged app: a refused folder is named, the move runs
//   to its end under texts that hold markup and the word of its Cancel, and the progress window shows them as text;
// - the next start speaks the language from its first menu on, and says in it that the data folder is gone;
// - packs that cannot be used, a start with one of them, and a pack from before the app had texts of its own: English;
// - on a packaged app, a first-run copy that is refused stays refused when the pack's words for it are "done".
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { freePort, launchApp, NO_UPDATES, ownFolders, quitApp } from "./smoke-app.mjs";

const desktop = import.meta.dirname;
const packaged = process.argv[2] ? resolve(process.argv[2]) : null;
/** @type {string} Outside Electron, the electron package exports the path of its binary. */
const executable = packaged ?? createRequire(import.meta.url)("electron");
/** @type {Record<string, string>} */
const english = JSON.parse(readFileSync(join(desktop, "../packages/client/src/localization/locales/en.json"), "utf8"));

const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-language-smoke-")));
const profile = join(scratch, "profile");
const dataDir = join(packaged ? profile : scratch, "data");
const packs = join(dataDir, "ui-packs");
const envFile = join(dataDir, ".env");
const settingsFile = join(profile, "desktop-settings.json");
const origin = `http://127.0.0.1:${await freePort()}`;
mkdirSync(packs, { recursive: true });
writeFileSync(envFile, `PORT=${new URL(origin).port}\n`);

const {
  PORT: _port,
  DATA_DIR: _dataDir,
  MARINARA_ENV_FILE: _envFile,
  FILE_STORAGE_DIR: _storageDir,
  MARINARA_FILE_STORAGE_DIR: _storageDirAlias,
  ...inherited
} = process.env;
const own = ownFolders(scratch);
const env = {
  ...inherited,
  ...own.env,
  ...(packaged ? {} : { DATA_DIR: dataDir, MARINARA_ENV_FILE: envFile }),
  HOST: "127.0.0.1",
  AUTO_CREATE_DEFAULT_CONNECTION: "false",
  MARINARA_NOTICES_ENABLED: "false",
  UPDATES_APPLY_DISABLED: "true",
  CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI: "false",
  ...NO_UPDATES,
};

const POLISH = {
  "desktop.tray.open": "Otwórz Marinara Engine",
  "desktop.tray.openInBrowser": "Otwórz w przeglądarce",
  "desktop.tray.hardwareAcceleration": "Akceleracja sprzętowa",
  "desktop.tray.moveData": "Przenieś folder danych…",
  "desktop.tray.quit": "Zakończ Marinara Engine",
  "desktop.restart.questionOff": "Uruchomić Marinara Engine ponownie, aby wyłączyć akcelerację sprzętową?",
  "desktop.restart.detail": "Zmiana zadziała przy następnym uruchomieniu Marinara Engine.",
  "desktop.restart.reducedEffects": "Ograniczenie ruchu i efektów zostanie włączone.",
  "desktop.button.later": "Później",
};
/** What a pack from the network could hold. The texts that do not fit their place must show in English. */
const HARMFUL = {
  "desktop.tray.open": "Marinara Engine öffnen",
  "desktop.tray.openInBrowser": '<img src="x" onerror="document.title=1">',
  "desktop.restart.questionOff": "Neu starten? {{folder}}",
  // The two buttons read the same: only their place tells them apart.
  "desktop.restart.now": "Später",
  "desktop.button.later": "Später",
  "desktop.tray.quit": "Retry",
};
const ARABIC = {
  "desktop.tray.open": "فتح Marinara Engine",
  "desktop.move.cannotMove": "لا يستطيع Marinara Engine نقل بياناته إلى هناك",
  "desktop.move.samePlace":
    "المجلد {{folder}} والمجلد الذي يحوي البيانات الآن، {{current}}، هما المجلد نفسه، أو أحدهما داخل الآخر. اختر مجلدًا آخر.",
  "desktop.move.question": "هل تريد نقل مجلد البيانات؟",
  "desktop.move.move": "نقل",
  "desktop.button.cancel": "إلغاء",
  // The word that means Cancel to some systems, then marks that a page or a script would read as its own.
  "desktop.move.moving": "cancel",
  "desktop.move.movingNote": "لا يتغير المجلد القديم. &lt;img src=x&gt; ${1} & \" '",
  "desktop.copy.progress": 'تم نسخ {{copied}} من {{size}} ({{files}} من {{allFiles}} ملف) "); window.hacked = 1; ("',
  "desktop.dataFolder.gone": "لا يستطيع Marinara Engine العثور على مجلد بياناته",
  "desktop.dataFolder.goneDetail":
    "يحفظ التطبيق بياناته في {{folder}}. {{problem}} إذا كان المجلد على قرص غير متصل، فوصّله ثم اختر «إعادة المحاولة».",
  "desktop.dataFolder.missing": "المجلد غير موجود.",
  "desktop.button.quit": "إنهاء",
};
/** @param {string} locale @param {Record<string, string>} messages */
const pack = (locale, messages) => ({
  _meta: { locale, direction: locale === "ar" ? "rtl" : "ltr" },
  "common.loading": "…",
  ...messages,
});
const packFile = (/** @type {string} */ locale) => join(packs, `${locale}.json`);
writeFileSync(packFile("pl"), JSON.stringify(pack("pl", POLISH)));
writeFileSync(packFile("de"), JSON.stringify(pack("de", HARMFUL)));
writeFileSync(packFile("ar"), JSON.stringify(pack("ar", ARABIC)));
writeFileSync(packFile("fr"), JSON.stringify(pack("fr", {})));

/**
 * Records, one JSON line each, the labels of every tray menu the app builds, every message box and what a progress
 * window shows. The boxes are answered from globalThis.answers: a button's place, or a folder for the folder dialog.
 */
const stub = join(scratch, "language-stub.cjs");
const recordFile = join(scratch, "shown.jsonl");
writeFileSync(
  stub,
  `const { app, BrowserWindow, dialog, Menu } = require("electron");
const { appendFileSync, mkdirSync, writeFileSync } = require("node:fs");
const record = (entry) => appendFileSync(${JSON.stringify(recordFile)}, JSON.stringify(entry) + "\\n");
globalThis.answers = JSON.parse(process.env.SMOKE_ANSWERS || "[]");
// The old install's server "starts" once the app has looked at the install and says what it found, before it copies.
const lease = process.env.SMOKE_LEASE;
const write = process.stdout.write.bind(process.stdout);
if (lease)
  process.stdout.write = (chunk, ...rest) => {
    if (String(chunk).includes("[first run]")) {
      mkdirSync(lease, { recursive: true });
      writeFileSync(lease + "/owner.json", JSON.stringify({ pid: process.pid }));
    }
    return write(chunk, ...rest);
  };
BrowserWindow.prototype.show = function () {};
app.focus = () => {};
app.dock?.hide();
const build = Menu.buildFromTemplate.bind(Menu);
Menu.buildFromTemplate = (template) => {
  if (template.some(({ id }) => id === "keep-running"))
    record({ menu: Object.fromEntries(template.filter(({ id }) => id).map(({ id, label }) => [id, label])) });
  return build(template);
};
dialog.showMessageBox = async (...args) => {
  const { type, message, detail, buttons, defaultId, cancelId } = args.at(-1);
  record({ type, message, detail, buttons, defaultId, cancelId });
  return { response: globalThis.answers.shift() ?? cancelId ?? 0, checkboxChecked: false };
};
dialog.showOpenDialog = async (...args) => {
  const { title, buttonLabel } = args.at(-1);
  const folder = globalThis.answers.shift();
  record({ picker: title, buttonLabel, folder });
  return { canceled: !folder, filePaths: folder ? [folder] : [] };
};
app.on("browser-window-created", (_event, window) => {
  window.webContents.on("did-finish-load", async () => {
    if (!window.webContents.getURL().startsWith("data:")) return;
    record({
      progress: await window.webContents.executeJavaScript(\`({
        lang: document.documentElement.lang,
        dir: document.documentElement.dir,
        title: document.title,
        texts: [...document.querySelectorAll("p,button")].map((element) => element.textContent),
        images: document.images.length,
        hacked: typeof window.hacked,
      })\`),
    });
  });
});
`,
);
/** @returns {any[]} Everything shown since the last forget(). */
const shown = () =>
  existsSync(recordFile)
    ? readFileSync(recordFile, "utf8")
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];
const forget = () => rmSync(recordFile, { force: true });
const settings = () => JSON.parse(readFileSync(settingsFile, "utf8"));

/** @typedef {Awaited<ReturnType<typeof launchApp>>} Run */
let running = /** @type {Run | null} */ (null);
const app = () => running ?? assert.fail("the app is running");

/** Starts the app, with the answers to what it asks first. @param {(string | number)[]} [answers] */
async function launch(answers = []) {
  forget();
  running = await launchApp(executable, [...(packaged ? [] : [desktop]), `--user-data-dir=${profile}`], {
    ...{ stub, cwd: scratch },
    env: { ...env, SMOKE_ANSWERS: JSON.stringify(answers) },
  });
  return running;
}

/**
 * Waits for something to be so and returns it.
 * @template T
 * @param {() => T | Promise<T>} look
 * @param {string} what
 * @returns {Promise<NonNullable<T>>}
 */
async function until(look, what, timeout = 60_000) {
  for (const end = Date.now() + timeout; Date.now() < end; await sleep(100)) {
    const found = await look();
    if (found) return found;
  }
  return assert.fail(`${what}. The app showed:\n${JSON.stringify(shown().slice(-6), null, 1)}`);
}

/** Runs a function in the window's page. @param {(...args: any[]) => unknown} code @param {unknown[]} args */
const inPage = (code, ...args) =>
  app().evaluate(
    `require("electron").BrowserWindow.getAllWindows()[0]?.webContents.executeJavaScript(${JSON.stringify(
      `(${code})(${args.map((arg) => JSON.stringify(arg)).join()})`,
    )})`,
    true,
  );
const pageRendered = () =>
  until(
    () => inPage(() => document.querySelector('main[data-component="CenterContent"]') !== null).catch(() => false),
    "the window renders the Engine's page",
  );

/** A new install asks for its language before anything else, and goes on in English here. */
const passLanguageScreen = () =>
  until(
    () =>
      inPage(() => {
        const screen = document.querySelector('[data-component="FirstStartLanguage"]');
        const english = /** @type {HTMLInputElement | null | undefined} */ (screen?.querySelector('input[value="en"]'));
        const goOn = /** @type {HTMLElement | null | undefined} */ (
          english?.checked && screen?.querySelector("button")
        );
        (goOn || english)?.click();
        return Boolean(goOn);
      }).catch(() => false),
    "the window shows a new install's language screen",
  );

/**
 * Chooses a language where a person does: Settings, App Behavior. Its pack is installed, so nothing is downloaded.
 * Waits until the server has the choice too, which the next start's page takes from it.
 * @param {string} code
 * @param {string} name the language's own name, as the list shows it
 */
async function chooseLanguage(code, name) {
  await inPage(async (/** @type {string} */ row) => {
    /** @param {string} selector @returns {Promise<HTMLElement>} */
    const there = async (selector, timeout = 30_000) => {
      for (let waited = 0; waited < timeout; waited += 50) {
        const found = /** @type {HTMLElement | null} */ (document.querySelector(selector));
        if (found && !(/** @type {HTMLButtonElement} */ (found).disabled)) return found;
        await new Promise((done) => setTimeout(done, 50));
      }
      throw new Error(`${selector} is not there`);
    };
    const select = "#settings-control-language-select";
    const topic = "#settings-topic-application";
    if (!document.querySelector(select)) {
      // A page that opened with Settings open shows it a moment later.
      const open = await there(topic, 3_000).catch(async () => (await there('[data-tour="panel-settings"]')).click());
      (open ?? (await there(topic))).click();
    }
    (await there(select)).click();
    (await there(`[data-pick-row][title="${row}"]`)).click();
  }, name);
  await until(async () => {
    const { value } = /** @type {any} */ (await (await fetch(`${origin}/api/app-settings/ui`)).json());
    return value && JSON.parse(value).language === code;
  }, `the server keeps the choice of ${name}`);
}

/** The labels of the tray menu the app built last. @returns {Record<string, string>} */
const tray = () => shown().findLast((entry) => entry.menu)?.menu ?? {};
const trayOpens = (/** @type {string} */ label) =>
  until(() => tray().open === label, `the tray menu's first item reads "${label}"`, 20_000);

/** Clicks an item of the tray's menu, which main.mjs exports. @param {string} id */
const clickTray = (id) =>
  app().evaluate(`(() => {
    const { app } = require("electron");
    const main = require("node:path").join(app.getAppPath(), "main.mjs");
    require("node:module").createRequire(main)(main).trayMenu.getMenuItemById(${JSON.stringify(id)}).click();
  })()`);
const answer = (/** @type {(string | number)[]} */ ...answers) =>
  app().evaluate(`void globalThis.answers.push(...${JSON.stringify(answers)})`);
/** The next message box after an action. @param {() => Promise<unknown>} action @param {number} [skip] */
async function box(action, skip = 0) {
  forget();
  await action();
  return until(() => shown().filter((entry) => entry.message)[skip], "the app shows a message box", 30_000);
}

/** The English tray menu. @param {Record<string, string>} menu */
function inEnglish(menu) {
  for (const [id, key] of Object.entries({
    open: "open",
    "open-in-browser": "openInBrowser",
    "keep-running": "keepRunning",
    "hardware-acceleration": "hardwareAcceleration",
    quit: "quit",
    ...(packaged
      ? { "move-data-folder": "moveData", "check-now": "checkNow", "check-for-updates": "checkForUpdates" }
      : {}),
  })) {
    assert.equal(menu[id], english[`desktop.tray.${key}`] ?? menu[id]);
  }
  assert.equal(menu.open, "Open Marinara Engine");
  assert.equal(menu.quit, "Quit Marinara Engine");
}

let failed = 0;
/** One case. A failure is reported, and the next case still runs. @param {string} name @param {() => Promise<void>} run */
async function check(name, run) {
  try {
    await run();
    console.log(`[language] ok: ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`[language] FAILED: ${name}\n    ${String(error).replaceAll("\n", "\n    ").slice(0, 1200)}`);
  }
}

try {
  await launch();
  await passLanguageScreen();
  await pageRendered();
  await check("with no language chosen the tray menu is in English, and the settings name none", async () => {
    inEnglish(tray());
    await sleep(500);
    assert.equal(existsSync(settingsFile) ? settings().language : undefined, undefined);
  });

  await check("Polish chosen in Settings: the tray menu is in Polish without a restart", async () => {
    await chooseLanguage("pl", "Polski");
    await trayOpens(POLISH["desktop.tray.open"]);
    const menu = tray();
    assert.equal(menu["open-in-browser"], POLISH["desktop.tray.openInBrowser"]);
    assert.equal(menu["hardware-acceleration"], POLISH["desktop.tray.hardwareAcceleration"]);
    assert.equal(menu.quit, POLISH["desktop.tray.quit"]);
    if (packaged) assert.equal(menu["move-data-folder"], POLISH["desktop.tray.moveData"]);
    assert.equal(menu["keep-running"], "Keep running when the window is closed", "the pack lacks it: English");
    assert.equal(settings().language, "pl", "the choice is remembered");
  });

  await check("the restart question is in Polish, with its buttons in their places", async () => {
    const question = await box(() => clickTray("hardware-acceleration"));
    // Back on: what this run started with, so nothing is asked.
    await clickTray("hardware-acceleration");
    assert.equal(question.message, POLISH["desktop.restart.questionOff"]);
    assert.equal(question.detail, `${POLISH["desktop.restart.detail"]} ${POLISH["desktop.restart.reducedEffects"]}`);
    assert.deepEqual(question.buttons, ["Restart now", "Później"], "the pack lacks the first button: English");
    assert.deepEqual([question.defaultId, question.cancelId], [0, 1]);
  });

  await check("a page of another origin does not set the language", async () => {
    const other = createServer((_request, response) => {
      response.setHeader("content-type", "text/html");
      response.end('<!doctype html><html lang="de" dir="ltr"><title>Another page</title></html>');
    }).listen(0, "127.0.0.1");
    await once(other, "listening");
    const address = other.address();
    const url = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}/`;
    const load = (/** @type {string} */ to) =>
      app().evaluate(`require("electron").BrowserWindow.getAllWindows()[0].loadURL(${JSON.stringify(to)})`, true);
    await load(url);
    const lang = await inPage(() => document.documentElement.lang);
    await sleep(1_000);
    const [{ open }, { language }] = [tray(), settings()];
    await load(origin);
    other.close();
    await pageRendered();
    assert.equal(lang, "de");
    assert.equal(open ?? POLISH["desktop.tray.open"], POLISH["desktop.tray.open"]);
    assert.equal(language, "pl");
  });

  await check("texts of a pack that do not fit their place show in English, and buttons keep their work", async () => {
    await chooseLanguage("de", "Deutsch");
    await trayOpens(HARMFUL["desktop.tray.open"]);
    assert.equal(tray()["open-in-browser"], "Open in browser", "markup is refused");
    assert.equal(tray().quit, "Quit Marinara Engine", "a button word of the system is refused");
    await answer(1);
    const question = await box(() => clickTray("hardware-acceleration"));
    await sleep(1_000);
    assert.equal(running?.child.exitCode, null, "the second button is still Later: the app did not restart");
    await clickTray("hardware-acceleration");
    assert.equal(question.message, "Restart Marinara Engine to turn hardware acceleration off?");
    assert.deepEqual(question.buttons, ["Später", "Später"]);
  });

  await check("a right-to-left language: the tray menu is in Arabic", async () => {
    await chooseLanguage("ar", "العربية");
    await until(() => tray().open?.includes(ARABIC["desktop.tray.open"]), "the tray menu is in Arabic", 20_000);
  });

  const moved = join(scratch, "بيانات moved data");
  /** A value as a right-to-left sentence holds it: set apart, and unchanged. @param {string} value */
  const apart = (value) => `\u2068${value}\u2069`;
  if (packaged) {
    await check("a refused data folder is named in Arabic, and stays refused", async () => {
      await answer(dataDir);
      const refusal = await box(() => clickTray("move-data-folder"));
      assert.equal(refusal.type, "warning");
      assert.ok(refusal.message.includes(ARABIC["desktop.move.cannotMove"]), refusal.message);
      assert.equal(refusal.detail.split(apart(dataDir)).length, 3, `it names both folders: ${refusal.detail}`);
      assert.equal(refusal.buttons.length, 2);
      assert.ok(refusal.buttons[1].includes(ARABIC["desktop.button.cancel"]));
      assert.deepEqual([refusal.defaultId, refusal.cancelId], [0, 1]);
      assert.equal(settings().dataDir, undefined, "nothing moved");
    });

    await check("a move runs to its end, and its window shows a pack's marks as text", async () => {
      mkdirSync(moved);
      await answer(moved, 0);
      const question = await box(() => clickTray("move-data-folder"));
      const { progress } = await until(() => shown().find((entry) => entry.progress), "the progress window opens");
      await until(() => settings().dataDir === moved, "the data folder is the new one", 90_000);
      await pageRendered();
      assert.ok(question.message.includes(ARABIC["desktop.move.question"]), question.message);
      assert.ok(question.detail.includes(moved), question.detail);
      assert.deepEqual([progress.lang, progress.dir], ["ar", "rtl"]);
      assert.equal(progress.title, english["desktop.move.moving"], "a button word of the system is refused");
      assert.ok(progress.texts[1].includes("&lt;img src=x&gt;"), `shown as it is: ${progress.texts[1]}`);
      assert.deepEqual([progress.images, progress.hacked], [0, "undefined"]);
    });
  }

  await quitApp(app());
  running = null;

  const packsNow = packaged ? join(moved, "ui-packs") : packs;
  await check("the next start speaks the language from its first tray menu on", async () => {
    await launch();
    const { menu } = await until(() => shown().find((entry) => entry.menu), "the app has a tray menu");
    assert.ok(menu.open.includes(ARABIC["desktop.tray.open"]), menu.open);
    await pageRendered();
  });
  if (running) await quitApp(app());
  running = null;

  if (packaged) {
    await check(
      "a data folder that is gone is named in the last language, though the pack is gone with it",
      async () => {
        const away = `${moved} away`;
        renameSync(moved, away);
        const run = await launch([3]);
        const question = await until(() => shown().find((entry) => entry.message), "the app says that it is gone");
        // An app with an inspector session waits for it to close before it exits.
        run.socket.close();
        assert.equal(await Promise.race([run.closed, sleep(30_000, "still running")]), 0, "the fourth button quits");
        running = null;
        renameSync(away, moved);
        assert.ok(question.message.includes(ARABIC["desktop.dataFolder.gone"]), question.message);
        assert.ok(question.detail.includes(apart(moved)), question.detail);
        assert.ok(question.detail.includes(ARABIC["desktop.dataFolder.missing"]), question.detail);
        assert.equal(question.buttons[0], "Try again", "the pack lacks it: English");
        assert.ok(question.buttons[3].includes(ARABIC["desktop.button.quit"]));
        assert.deepEqual([question.defaultId, question.cancelId], [0, 3]);
      },
    );
  }

  await check("a broken pack: the app starts in English and says why in its log", async () => {
    writeFileSync(join(packsNow, "ar.json"), '{ "_meta": { "locale": "ar", "direction": "rtl" }, "desktop.');
    const run = await launch();
    const { menu } = await until(() => shown().find((entry) => entry.menu), "the app has a tray menu");
    inEnglish(menu);
    const log = packaged ? readFileSync(join(moved, "logs", "server.log"), "utf8") : run.output();
    assert.match(log, /Could not read the app's own text from .*ar\.json/u);
    await pageRendered();
    const question = await box(() => clickTray("hardware-acceleration"));
    assert.equal(question.message, "Restart Marinara Engine to turn hardware acceleration off?");
    await clickTray("hardware-acceleration");
  });

  await check("a pack that cannot be used, or that has none of the app's texts, means English", async () => {
    const { ENGLISH, readPack } = await import("./language.mjs");
    const file = join(scratch, "pack.json");
    const refused = (/** @type {string} */ what, /** @type {string | Buffer} */ content) => {
      writeFileSync(file, content);
      assert.throws(() => readPack(file, "pl"), Error, what);
    };
    refused("not JSON", "no");
    refused("a list", "[]");
    refused("no text", "null");
    refused("another language", JSON.stringify(pack("de", POLISH)));
    refused("a value that is not text", JSON.stringify(pack("pl", /** @type {any} */ ({ "desktop.tray.open": {} }))));
    refused("too large", JSON.stringify(pack("pl", { ...POLISH, "a.b": "x".repeat(5 * 1024 * 1024) })));
    writeFileSync(file, JSON.stringify(pack("pl", { "app.name": "x" })));
    assert.equal(readPack(file, "pl"), ENGLISH);
    writeFileSync(file, JSON.stringify(pack("pl", { ...POLISH, "desktop.nothing": "x" })));
    assert.deepEqual(readPack(file, "pl").text, POLISH, "only the app's own keys are kept");
  });

  await quitApp(app());
  running = null;

  if (packaged) {
    await check('a refused copy stays refused when the pack\'s words for it are "done"', async () => {
      const [other, old] = [join(scratch, "other profile"), join(scratch, "old data")];
      const { storageFormat } = JSON.parse(readFileSync(join(desktop, "../storage-format.json"), "utf8"));
      mkdirSync(join(old, "storage"), { recursive: true });
      writeFileSync(join(old, "storage", "manifest.json"), JSON.stringify({ version: storageFormat }));
      writeFileSync(join(old, ".env"), `PORT=${await freePort()}\n`);
      mkdirSync(other);
      writeFileSync(join(other, "desktop-settings.json"), JSON.stringify({ language: "de" }));
      const done = pack("de", { "desktop.firstRun.startedDuringCopy": "done" });
      writeFileSync(join(other, "desktop-language.json"), JSON.stringify(done));
      const args = ["--hidden", `--take-over-from=${old}`, `--user-data-dir=${other}`];
      running = await launchApp(packaged, args, {
        ...{ stub, cwd: scratch },
        env: { ...env, SMOKE_LEASE: join(old, "storage", ".writer-lease") },
      });
      // An app with an inspector session waits for it to close before it exits.
      running.socket.close();
      const code = await Promise.race([running.closed, sleep(30_000, "still running")]);
      assert.equal(code, 1, `the app says why and quits:\n${running.output()}`);
      assert.match(running.output(), /The copy did not finish\. done Your old install was not changed/u);
      assert.equal(existsSync(join(other, "data", "storage")), false, "nothing was copied");
      running = null;
    });
    await check("the app kept to the run's own folder for downloads", async () => own.used());
  }
} catch (error) {
  failed += 1;
  console.log(running?.output() ?? "");
  console.error(error);
} finally {
  running?.child.kill("SIGKILL");
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
if (failed > 0) {
  console.log(`[language] ${failed} failed.`);
  process.exit(1);
}
console.log("[language] Language smoke passed.");
