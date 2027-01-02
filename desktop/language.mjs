// @ts-check
// The language of the shell's own text: its tray menu, notices, dialogs and progress windows. The English text is in the
// client's catalog (packages/client/src/localization/locales/en.json) under "desktop.", where translators find it with
// the page's text. A translation comes from the community pack that is installed in the data folder. main.mjs says
// which language and where its pack is; nothing here asks the network for one.
import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

/** @typedef {Extract<keyof typeof import("../packages/client/src/localization/locales/en.json"), `desktop.${string}`>} Key */
/** @typedef {{ locale: string, direction: "ltr" | "rtl", text: Record<string, string> }} Words */

/** The size a pack may have, as for the server that installs it (packages/server/src/services/docs/ui-pack.service.ts). */
const PACK_LIMIT_BYTES = 5 * 1024 * 1024;

/** The shell's own keys of a catalog. @param {Record<string, string>} messages */
const ownKeys = (messages) =>
  Object.fromEntries(Object.entries(messages).filter(([key]) => key.startsWith("desktop.")));

/** A packaged app has its keys in text.json, which package.mjs writes. A checkout takes them from the catalog. */
function readEnglish() {
  const read = (/** @type {string} */ file) => JSON.parse(readFileSync(join(import.meta.dirname, file), "utf8"));
  try {
    return read("text.json");
  } catch {
    return ownKeys(read("../packages/client/src/localization/locales/en.json"));
  }
}

/** @type {Words} */
export const ENGLISH = { locale: "en", direction: "ltr", text: readEnglish() };

/** The language the shell speaks now. */
export let spoken = ENGLISH;
export const speak = (/** @type {Words} */ words) => void (spoken = words);

/**
 * A sentence's placeholders, the mark that could begin a tag where a text is read as markup, and the characters that
 * change the order in which the text after them is shown.
 */
const marks = (/** @type {string} */ text) =>
  (text.match(/\{\{\w+\}\}|[<\u202a-\u202e\u2066-\u2069]/gu) ?? []).sort().join();

/** Button words that Windows, macOS or GTK give a place, a key or a text of their own (Electron's message boxes). */
const SYSTEM_BUTTON = /^(?:ok|yes|no|cancel|retry|close|don't save)$/iu;

/**
 * Whether a translation can stand for the English text: it has the same placeholders, so no folder is left unnamed, no
 * more marks, and is no word that the system would treat as another button.
 * @param {string} english
 * @param {string} translated
 */
const fits = (english, translated) =>
  marks(translated) === marks(english) && (translated === english || !SYSTEM_BUTTON.test(translated.trim()));

/**
 * The shell's words in a language, from its pack. Throws when the file is not a pack of that language. The rest of the
 * pack, some two megabytes, is let go.
 * @param {string} file
 * @param {string} language
 * @returns {Words}
 */
export function readPack(file, language) {
  if (statSync(file).size > PACK_LIMIT_BYTES) throw new Error("the file is too large");
  // The check the server and the page give a pack. Loaded here, so an English start does not.
  const shared = "../packages/server/node_modules/@marinara-engine/shared/dist/utils/ui-locales.js";
  /** @type {typeof import("../packages/shared/src/utils/ui-locales.js")} */
  const { normalizeLocaleResource } = createRequire(import.meta.url)(shared);
  const { metadata, messages } = normalizeLocaleResource(language, JSON.parse(readFileSync(file, "utf8")));
  const text = Object.fromEntries(
    Object.entries(ownKeys(messages)).filter(([key, words]) => key in ENGLISH.text && fits(ENGLISH.text[key], words)),
  );
  // A pack from before the shell had keys: English through and through, its numbers and sizes too.
  return Object.keys(text).length > 0 ? { ...metadata, text } : ENGLISH;
}

/**
 * The text of a key in the language spoken now, or in English when the pack lacks it, with its values put in. A value is
 * put in as it is, whatever it holds. In a right-to-left language each value is set apart, so a path or a version keeps
 * its own order, and the whole is marked as right-to-left, because a system's dialog goes by the system's direction.
 * @param {Key} key
 * @param {Record<string, string | number>} [values]
 */
export function t(key, values = {}) {
  const translated = spoken.text[key];
  const rtl = translated !== undefined && spoken.direction === "rtl";
  const text = (translated ?? ENGLISH.text[key]).replace(/\{\{(\w+)\}\}/gu, (_, name) =>
    rtl ? `\u2068${values[name]}\u2069` : String(values[name]),
  );
  return rtl ? `\u202b\u200f${text}\u202c` : text;
}
