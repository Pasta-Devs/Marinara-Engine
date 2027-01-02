// @ts-check
// The spelling dictionaries that the installed app carries on Windows and Linux (README, "Spelling"). package.mjs picks
// them for the Engine's languages, and main.mjs puts the computer's language into the profile. Chromium looks there
// first, and asks a server only for a dictionary that is missing. Also what the window's right-click menu holds.
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { t } from "./language.mjs";

/** What a dictionary file is for: "pl-PL" for pl-PL-3-0.bdic. The numbers are its version. @param {string} name */
export const dictionaryRegion = (name) => name.replace(/-\d+-\d+\.bdic$/u, "");

/**
 * The address of the carried dictionaries' source, as spelling-licenses/README.txt names it for a version of Electron.
 * Null when it names none for that version, which must not go out with another version's dictionaries.
 * @param {string} notice The file's text.
 * @param {string} electronVersion
 */
export function dictionarySource(notice, electronVersion) {
  const start = `Electron ${electronVersion}: `;
  const line = notice.split(/\r?\n/u).find((text) => text.startsWith(start));
  return line?.slice(start.length) ?? null;
}

/**
 * The dictionary files for a language: the one for exactly this code, or every regional variant of its language. "en-GB"
 * has a file of its own, "en" takes the American one and the others, and "de-AT" takes the German one.
 * @param {string} language
 * @param {string[]} names File names. Those that are no dictionary are left out.
 */
export function dictionariesFor(language, names) {
  const wanted = language.toLowerCase();
  const base = (/** @type {string} */ code) => code.split("-")[0];
  const dictionaries = names
    .filter((name) => name.endsWith(".bdic"))
    .map((name) => ({ name, region: dictionaryRegion(name).toLowerCase() }));
  const exact = dictionaries.filter(({ region }) => region === wanted);
  const found = exact.length > 0 ? exact : dictionaries.filter(({ region }) => base(region) === base(wanted));
  return found.map(({ name }) => name);
}

/**
 * Copies the carried dictionaries for some languages into the profile's folder, each once. A file of another size is one
 * whose copy was cut short.
 * @param {string[]} languages
 * @param {string} carried The app's folder with the dictionaries. A checkout has none, and neither has the macOS app.
 * @param {string} profileFolder
 */
export function placeDictionaries(languages, carried, profileFolder) {
  if (!existsSync(carried)) return;
  const names = readdirSync(carried);
  for (const name of new Set(languages.flatMap((language) => dictionariesFor(language, names)))) {
    const from = join(carried, name);
    const to = join(profileFolder, name);
    if (statSync(to, { throwIfNoEntry: false })?.size === statSync(from).size) continue;
    mkdirSync(profileFolder, { recursive: true });
    copyFileSync(from, to);
  }
}

/** The form controls that hold text. Chromium does not call a read-only one editable. */
const TEXT_FIELD = /^(?:text-area|input-(?:email|number|password|search|telephone|text|url))$/u;

/**
 * What the menu holds for a right-click in the window's page, as Electron reports the click: Cut, Copy and Paste in a
 * text field, after the spell-checker's suggestions when the click is on a misspelled word, and Copy on selected text
 * elsewhere. Nothing for any other click.
 *
 * Cut, Copy and Paste are Electron's roles. Each acts on the field that has the focus and names its shortcut, and on
 * macOS it is the system's own command, so the system knows that a person chose Paste.
 * @param {Pick<Electron.ContextMenuParams, "dictionarySuggestions" | "editFlags" | "formControlType" | "isEditable" | "misspelledWord" | "selectionText">} click
 * @param {Pick<Electron.WebContents, "replaceMisspelling" | "session">} contents
 * @returns {Electron.MenuItemConstructorOptions[]}
 */
export function rightClickMenu(click, contents) {
  const { dictionarySuggestions, editFlags, misspelledWord } = click;
  /** @type {Electron.MenuItemConstructorOptions} */
  const copy = { id: "copy", role: "copy", label: t("desktop.textMenu.copy"), enabled: editFlags.canCopy };
  if (!click.isEditable && !TEXT_FIELD.test(click.formControlType)) {
    return editFlags.canCopy && click.selectionText.trim() ? [copy] : [];
  }
  /** @type {Electron.MenuItemConstructorOptions[]} */
  const edit = [
    { id: "cut", role: "cut", label: t("desktop.textMenu.cut"), enabled: editFlags.canCut },
    copy,
    { id: "paste", role: "paste", label: t("desktop.textMenu.paste"), enabled: editFlags.canPaste },
  ];
  if (!misspelledWord) return edit;
  const suggestions = dictionarySuggestions.map((word) => ({
    // A menu takes a single & for the mark of a letter to press.
    label: word.replaceAll("&", "&&"),
    click: () => contents.replaceMisspelling(word),
  }));
  return [
    ...(suggestions.length > 0
      ? suggestions
      : [{ id: "no-suggestions", label: t("desktop.textMenu.noSuggestions"), enabled: false }]),
    {
      id: "add-to-dictionary",
      label: t("desktop.textMenu.addToDictionary"),
      click: () => void contents.session.addWordToSpellCheckerDictionary(misspelledWord),
    },
    { type: "separator" },
    ...edit,
  ];
}
