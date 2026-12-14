// Routes: In-app documentation (serves docs/*.md)
import type { FastifyInstance } from "fastify";
import {
  DEFAULT_DOCS_LANGUAGE,
  DOCS_LANGUAGE_LABELS,
  DOCS_LANGUAGE_SETTINGS_KEY,
  normalizeDocsLanguage,
} from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import { existsSync } from "node:fs";
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getMonorepoRoot } from "../config/runtime-config.js";
import { assertInsideDir, resolveInside } from "../utils/security.js";
import { isExcludedDevelopmentDoc, USER_DEVELOPMENT_DOCS } from "../services/professor-mari/documentation-tools.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import {
  DocsPackBusyError,
  checkDocsPackConsistency,
  docsPackRoot,
  getActiveDocsPackInstall,
  installDocsPack,
  isDocsPackInstalled,
  listInstalledDocsPacks,
  readInstalledDocsPackManifest,
  reconcileActiveDocsPackOnBoot,
  removeOtherDocsPacks,
  sweepStaleDocsPackDirs,
  verifyDocsPackHashes,
  withDocsPackMutationLock,
  type DocsPackInstallProgress,
} from "../services/docs/docs-pack.service.js";
import { notFound } from "../utils/not-found.js";

const DOCS_DIR = resolve(getMonorepoRoot(), "docs");

/**
 * Historical name of the in-repo translation root. Downloaded packs now live
 * under DATA_DIR/doc-packs/<code>; this stays excluded from the English walk so
 * a stray docs/i18n folder from an old checkout can never leak into the index.
 */
const I18N_DIRNAME = "i18n";

/** Internal artifact folders (plus the translation root) excluded from the English doc walk */
const EXCLUDED_DIRS = new Set(["evidence", "pr-evidence", "screenshots", "examples", I18N_DIRNAME]);

/** Max markdown file size served: 5 MB (real docs are well under 100 KB) */
const MAX_DOC_BYTES = 5 * 1024 * 1024;

/** Root-level docs pinned to the top of the index, in this order */
const PINNED_DOCS = ["FAQ.md", "INSTALLATION.md", "UPGRADING.md", "CONFIGURATION.md", "TROUBLESHOOTING.md"];

/**
 * Category folders in browse order: new-user flow first (getting started,
 * install, connect a provider, then the three chat modes side by side),
 * reference material later, developer docs last. Folders missing from this
 * list sort alphabetically after the listed ones, so a new category still
 * shows up without a code change.
 */
const DIR_ORDER = [
  "home",
  "installation",
  "connections",
  "conversation",
  "roleplay",
  "game",
  "characters",
  "chats",
  "lorebooks",
  "agents",
  "media",
  "prompts",
  "appearance",
  "settings",
  "configuration",
  "data",
  "extending",
  "integrations",
  "development",
];

/**
 * Reading order inside each category folder: overview and getting-started
 * guides first, then task guides, then reference. Files missing from a list
 * sort alphabetically after the listed ones.
 */
const DOC_ORDER: Record<string, string[]> = {
  home: [
    "welcome.md",
    "ai-basics.md",
    "tutorial.md",
    "tabs-and-drafts.md",
    "shortcuts-and-gestures.md",
    "professor-mari.md",
    "achievements.md",
  ],
  installation: ["windows.md", "macos-linux.md", "containers.md", "android-termux.md", "ios-pwa.md"],
  connections: [
    "connecting-to-a-provider.md",
    "providers-reference.md",
    "subscription-clis.md",
    "local-self-hosted.md",
    "local-model.md",
    "decision-models.md",
    "organizing-connections.md",
  ],
  conversation: [
    "getting-started.md",
    "profiles.md",
    "schedules.md",
    "calls.md",
    "selfies.md",
    "emoji-stickers-gifs.md",
    "table-games.md",
  ],
  roleplay: [
    "getting-started.md",
    "backgrounds.md",
    "hud-and-trackers.md",
    "rulesets.md",
    "combat-encounters.md",
    "narrative-director.md",
    "scenes.md",
  ],
  game: [
    "getting-started.md",
    "rulesets.md",
    "mrpg-classes.md",
    "combat.md",
    "fighting-on-a-ruleset.md",
    "party-and-npcs.md",
    "sessions-and-saves.md",
    "map-time-weather.md",
    "dice-and-skill-checks.md",
    "hud-widgets.md",
    "game-assets.md",
    "storyboard.md",
    "ltx-2-3-storyboards.md",
  ],
  characters: [
    "creating-and-editing-characters.md",
    "interactive-onboarding.md",
    "personas.md",
    "choosing-your-persona.md",
    "sprites.md",
    "galleries.md",
    "library-organization.md",
    "colors-and-stats.md",
    "import-export.md",
    "bot-browser.md",
  ],
  chats: [
    "managing-chats.md",
    "sending-and-streaming.md",
    "messages.md",
    "branches.md",
    "guided-and-impersonate.md",
    "peek-prompt.md",
    "chat-settings.md",
    "chat-gallery.md",
    "settings-profiles.md",
    "slash-commands.md",
    "group-chats.md",
    "connected-chats.md",
    "export-import.md",
  ],
  lorebooks: [
    "overview.md",
    "entries.md",
    "token-budgets.md",
    "semantic-search.md",
    "linking-to-characters.md",
    "import-export.md",
  ],
  agents: [
    "agents-overview.md",
    "built-in-agents.md",
    "custom-agents.md",
    "knowledge-sources.md",
    "memory.md",
    "approvals-and-agent-suite.md",
    "noodle.md",
    "noodle-settings.md",
    "avatars.md",
    "hierarchical-maps.md",
  ],
  media: [
    "image-providers.md",
    "comfyui.md",
    "style-profiles.md",
    "illustrator-agent.md",
    "scene-backgrounds.md",
    "scene-video.md",
    "animated-expressions.md",
    "tts-setup.md",
    "music.md",
  ],
  prompts: [
    "presets.md",
    "preset-variables.md",
    "macros.md",
    "conditional-prompts.md",
    "generation-parameters.md",
    "prompt-overrides.md",
    "prompt-viewer.md",
  ],
  appearance: [
    "appearance-settings.md",
    "custom-css-themes.md",
    "fonts.md",
    "chat-backgrounds.md",
    "theme-author-guide.md",
    "theme-weather.md",
    "card-css-theming.md",
  ],
  data: [
    "coming-from-sillytavern.md",
    "coming-from-character-ai.md",
    "importing-from-sillytavern.md",
    "backup-and-restore.md",
    "where-data-is-stored.md",
    "clearing-data.md",
  ],
  extending: [
    "personal-extensions.md",
    "writing-personal-extensions.md",
    "regex-scripts.md",
    "custom-tools.md",
    "writing-rulesets.md",
    "ruleset-checks.md",
    "ruleset-sheets.md",
    "ruleset-catalogs.md",
    "ruleset-mechanics.md",
    "ruleset-character-builder.md",
    "ruleset-items.md",
    "ruleset-combat.md",
    "ruleset-layers-and-translations.md",
    "writing-creature-packs.md",
  ],
  integrations: ["home-assistant.md", "discord-mirror.md", "message-translation.md", "haptic-feedback.md"],
  development: USER_DEVELOPMENT_DOCS,
};

interface DocSummary {
  /** Path relative to the docs folder, forward slashes (e.g. "installation/windows.md") */
  path: string;
  /** First `# ` heading in the file, or the filename when no heading exists */
  title: string;
  /** Subfolder relative to docs ("" for root-level guides) */
  dir: string;
  /** File modification time (ISO). Reflects install/update time on fresh clones. */
  updatedAt: string;
  /** Language actually served for this doc ("en" when a translation is missing) */
  language: string;
}

interface DocSearchSnippet {
  line: number;
  text: string;
}

interface DocSearchResult extends DocSummary {
  matches: number;
  snippets: DocSearchSnippet[];
  /** A heading (## …) that holds the query as one phrase, or every word of it. */
  heading?: "phrase" | "words" | null;
  /** Lines of text that hold the query as one phrase (a query of two words or more). */
  phraseLines?: number;
}

/**
 * Ranked like Ctrl+K: the query in the title (as a phrase best), then in a heading, then as a phrase in the text.
 * A title with only some of the words counts less. The raw hit count counts less the more there are, so a long
 * page that repeats one word doesn't beat the guide about the query (V-45: "api key" found Lorebook Entries for
 * its "keys").
 */
export function rankDocSearchResults(results: DocSearchResult[], needles: string[]): DocSearchResult[] {
  const titleWords = (doc: DocSearchResult) =>
    needles.filter((needle) => doc.title.toLowerCase().includes(needle)).length;
  // AU-18 / NB-14: guides written for developers, contributors, ruleset and theme authors only mention everyday
  // words in passing, so they go below the user guides unless their own title is what was searched.
  const demoted = (doc: DocSearchResult) => (isAuthorDoc(doc.path) && titleWords(doc) === 0 ? 1 : 0);
  const keepFiller = needles.every((needle) => SEARCH_STOP_WORDS.has(needle));
  const tier = (doc: DocSearchResult) => {
    const titleScore =
      titleWords(doc) === needles.length
        ? 400 + (needles.length > 1 && holdsPhrase(doc.title, needles, keepFiller) ? 600 : 0)
        : 0;
    return titleScore + (doc.heading === "phrase" ? 300 : doc.heading === "words" ? 150 : 0);
  };
  const withinTier = (doc: DocSearchResult) => {
    const inTitle = titleWords(doc);
    const partialTitle = inTitle < needles.length ? inTitle * 100 : 0;
    return partialTitle + 40 * Math.log2(1 + (doc.phraseLines ?? 0)) + 15 * Math.log2(1 + doc.matches);
  };
  const scores = new Map(results.map((doc) => [doc, [tier(doc), withinTier(doc)] as const]));
  return results.sort((a, b) => {
    const [tierA, withinA] = scores.get(a)!;
    const [tierB, withinB] = scores.get(b)!;
    return demoted(a) - demoted(b) || tierB - tierA || withinB - withinA || a.path.localeCompare(b.path);
  });
}

/** Words a question is made of ("how do I…"), left out so a search counts the words that carry its meaning. */
const SEARCH_STOP_WORDS = new Set(
  (
    "a an the is are am was were be been being do does did can could should would will shall may might how what " +
    "where which when who whom whose why to for of in on at by with about into from up down and or but if as so " +
    "than that this these those i you we they he she it my your our their me us"
  ).split(" "),
);

/** The query's words, without the question's filler; the words as typed when nothing else is left. */
export function docSearchNeedles(query: string): string[] {
  // Sentence punctuation comes off the ends of words only: "v2.5.3" and "config.json" stay whole.
  const words = query
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/^[?!.,;:]+|[?!.,;:]+$/g, ""))
    .filter((word) => word.length > 0);
  // A query of punctuation alone is searched as typed.
  if (!words.length) return query.trim() ? [query.trim().toLowerCase()] : [];
  const content = words.filter((word) => !SEARCH_STOP_WORDS.has(word));
  return content.length ? content : words;
}

/** Folders for people who build on Marinara: listed in the docs for them, never in a user's search. */
const DEVELOPER_ONLY_DOC_DIRS = ["development/", "contrib/", "evidence/", "pr-evidence/"];
export function isDeveloperOnlyDoc(path: string): boolean {
  const lower = path.toLowerCase();
  return DEVELOPER_ONLY_DOC_DIRS.some((dir) => lower.startsWith(dir));
}

/** A line's words without Markdown emphasis, code and link marks, for phrase checks only (never shown). */
export function phraseText(line: string): string {
  let text = line.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  // Tags come off until none is left, so a tag split by another ("<scr<b>ipt>") leaves no fragment, then any stray
  // < or > goes too.
  for (let previous = ""; previous !== text;) {
    previous = text;
    text = text.replace(/<[^<>]*>/g, "");
  }
  return text
    .replace(/[<>]/g, "")
    .replace(/\*\*|`/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/** Marks a phrase check takes off the ends of words, the text's and the query's alike. */
const PHRASE_WORD_ENDS = /^[?!.,;:()"'*_]+|[?!.,;:()"'*_]+$/g;

/**
 * A text's words as the query's are read: marks and sentence punctuation off, and the question's filler left out unless
 * the query is filler alone. So "Connecting to an AI Provider" holds "connecting ai provider". Padded with spaces, so a
 * phrase matches whole words only ("log out" is not in "login").
 */
function phraseWords(text: string, keepFiller: boolean): string {
  const words = phraseText(text)
    .split(" ")
    .map((word) => word.replace(PHRASE_WORD_ENDS, ""))
    .filter((word) => word.length > 0 && (keepFiller || !SEARCH_STOP_WORDS.has(word)));
  return ` ${words.join(" ")} `;
}

/**
 * The query's phrase read the same way as the text: "call foo()" is "call foo", "user _id" is "user id". Empty when a
 * word is only marks ("foo ()", "* *"): the words left would no longer be the query's phrase.
 */
function queryPhrase(needles: string[], keepFiller: boolean): string {
  const words = needles.map((needle) => needle.replace(PHRASE_WORD_ENDS, ""));
  if (words.some((word) => !word)) return "";
  return phraseWords(words.join(" "), keepFiller);
}

export function holdsPhrase(text: string, needles: string[], keepFiller: boolean): boolean {
  const phrase = queryPhrase(needles, keepFiller);
  return phrase.trim() !== "" && phraseWords(text, keepFiller).includes(phrase);
}

/** Where the query's phrase starts in a line, so its snippet shows the phrase; else where its first word is. */
export function docPhraseStart(line: string, needles: string[], keepFiller: boolean): number {
  const lower = line.toLowerCase();
  const first = needles[0] ?? "";
  const phrase = queryPhrase(needles, keepFiller);
  for (let at = lower.indexOf(first); first && phrase.trim() && at >= 0; at = lower.indexOf(first, at + 1)) {
    // Only a whole word starts the phrase: "log" inside "catalog" does not.
    if (at > 0 && /[\p{L}\p{N}_]/u.test(lower[at - 1]!)) continue;
    if (phraseWords(line.slice(at), keepFiller).startsWith(phrase)) return at;
  }
  return Math.max(0, lower.indexOf(first));
}

/** Folders and guides written for people who build on Marinara rather than use it. */
const AUTHOR_DOC_DIRS = ["development/", "contrib/", "evidence/", "pr-evidence/"];
const AUTHOR_DOC_FILES = new Set([
  "appearance/theme-author-guide.md",
  "appearance/card-css-theming.md",
  "extending/writing-personal-extensions.md",
  "extending/writing-creature-packs.md",
  "extending/writing-rulesets.md",
]);
export function isAuthorDoc(path: string): boolean {
  const lower = path.toLowerCase();
  return (
    AUTHOR_DOC_DIRS.some((dir) => lower.startsWith(dir)) ||
    AUTHOR_DOC_FILES.has(lower) ||
    lower.startsWith("extending/ruleset-")
  );
}

/**
 * A Markdown line as it reads: link targets, images, HTML tags and emphasis marks dropped, so a search snippet
 * never shows `](../guide.md)` or `<kbd>` (NB-14).
 */
export function plainDocLine(line: string): string {
  // Code reads exactly as written: `BASIC_AUTH_USER` keeps its underscores (V-45). The spans are set aside while
  // the rest loses its marks, then put back without their backticks.
  const code: string[] = [];
  const marked = line.replace(/`+([^`]+)`+/g, (_match, text: string) => `\u0000${code.push(text) - 1}\u0000`);
  return plainProse(marked).replace(/\u0000(\d+)\u0000/g, (_match, i: string) => code[Number(i)] ?? "");
}

function plainProse(line: string): string {
  return line
    .replace(/<kbd>([^<]*)<\/kbd>/gi, "$1")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/^\s*(?:#{1,6}|[-*+]|\d+\.|>)\s+/, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/(^|[\s(])[*_](?=\S)([^*_]*?\S)[*_](?=[\s).,;:!?]|$)/g, "$1$2")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .replace(/\s*\|\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Max snippet lines returned per document */
const MAX_SNIPPETS_PER_DOC = 3;

/**
 * Trim a matched line to a readable snippet. The sidebar only shows the first
 * ~40 characters, so window the slice to keep the matched term near the start.
 */
function toSnippet(line: string, matchIndex: number): string {
  const leading = line.length - line.trimStart().length;
  const trimmed = line.trim();
  const index = Math.max(0, matchIndex - leading);
  const start = index <= 30 ? 0 : index - 30;
  const slice = trimmed.slice(start, start + 160);
  return `${start > 0 ? "…" : ""}${slice}${start + 160 < trimmed.length ? "…" : ""}`;
}

function isSafeSegment(value: string): boolean {
  return (
    value.length > 0 &&
    value !== "." &&
    value !== ".." &&
    !value.includes("/") &&
    !value.includes("\\") &&
    !value.includes("\0")
  );
}

/**
 * Realpath-level containment. The root must be the one that produced the
 * candidate: docs/ for English files, the language's pack folder for overlays —
 * a pack lives under DATA_DIR, entirely outside docs/.
 */
async function assertRealPathInside(rootDir: string, candidatePath: string): Promise<string> {
  const [root, candidate] = await Promise.all([realpath(rootDir), realpath(candidatePath)]);
  return assertInsideDir(root, candidate);
}

async function extractTitle(filePath: string, fallback: string): Promise<string> {
  try {
    const head = (await readFile(filePath, "utf8")).slice(0, 4096);
    return head.match(/^#\s+(.+?)\s*$/m)?.[1] ?? fallback;
  } catch {
    return fallback;
  }
}

async function collectDocs(dir: string, relativeDir: string): Promise<DocSummary[]> {
  const docs: DocSummary[] = [];
  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (relativeDir === "" && EXCLUDED_DIRS.has(entry.name)) continue;
      const childRelative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
      docs.push(...(await collectDocs(join(dir, entry.name), childRelative)));
      continue;
    }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".md")) continue;
    if (isExcludedDevelopmentDoc(relativeDir, entry.name)) continue;
    const relativePath = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
    const filePath = join(dir, entry.name);
    try {
      docs.push({
        path: relativePath,
        title: await extractTitle(filePath, entry.name.replace(/\.md$/i, "")),
        dir: relativeDir,
        updatedAt: (await stat(filePath)).mtime.toISOString(),
        language: DEFAULT_DOCS_LANGUAGE,
      });
    } catch {
      // File vanished between readdir and stat; skip it rather than failing the whole index.
    }
  }

  return docs;
}

/** Position of `value` in `list`; unlisted values sort after every listed one. */
function rankIn(list: string[] | undefined, value: string): number {
  const index = list ? list.indexOf(value) : -1;
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

// Getting started ("home") first, then the root-level FAQ / install / server guides (pinned ones ahead of the
// rest), then category folders in DIR_ORDER, each folder's docs in DOC_ORDER reading order (CA-15).
// Alphabetical fallbacks keep unlisted folders and files browsable.
export function docSortKey(doc: Pick<DocSummary, "dir" | "path">): [number, number, string, number, string] {
  if (doc.dir === "") {
    return [1, rankIn(PINNED_DOCS, doc.path), "", 0, doc.path];
  }
  const fileName = doc.path.slice(doc.dir.length + 1);
  return [
    doc.dir === "home" ? 0 : 2,
    rankIn(DIR_ORDER, doc.dir),
    doc.dir,
    rankIn(DOC_ORDER[doc.dir], fileName),
    fileName,
  ];
}

// Documentation language (downloaded packs under DATA_DIR/doc-packs/<code>
// overlay the English paths; English stays built-in under docs/)

type AppSettingsStorage = ReturnType<typeof createAppSettingsStorage>;

/** Root folder holding a language's translated tree. English is the docs root itself. */
function langRoot(code: string): string {
  return code === DEFAULT_DOCS_LANGUAGE ? DOCS_DIR : docsPackRoot(code);
}

/** A code is usable only when it is well-formed, path-safe, and its pack is installed. */
function isInstalledLanguage(code: string): boolean {
  if (code === DEFAULT_DOCS_LANGUAGE) return true;
  return isSafeSegment(code) && isDocsPackInstalled(code);
}

/** Languages the app knows how to offer: the static shared label map, English first. */
export function supportedDocLanguages(): string[] {
  const codes = Object.keys(DOCS_LANGUAGE_LABELS).filter((code) => code !== DEFAULT_DOCS_LANGUAGE);
  return [DEFAULT_DOCS_LANGUAGE, ...codes.sort()];
}

interface StoredDocsLanguage {
  /** Normalized stored code, or null when the stored value is unparseable/invalid */
  code: string | null;
  /** Whether any value is stored at all */
  present: boolean;
}

async function readStoredDocsLanguage(storage: AppSettingsStorage): Promise<StoredDocsLanguage> {
  const raw = await storage.get(DOCS_LANGUAGE_SETTINGS_KEY);
  if (raw === null) return { code: DEFAULT_DOCS_LANGUAGE, present: false };
  try {
    return { code: normalizeDocsLanguage((JSON.parse(raw) as { language?: unknown } | null)?.language), present: true };
  } catch {
    return { code: null, present: true };
  }
}

/**
 * Language the viewer serves right now. The stored choice is never mutated here:
 * when its tree is absent at this commit (downgrade/channel switch) serving simply
 * degrades to English, and a later update restores the choice automatically.
 */
async function getActiveDocLanguage(storage: AppSettingsStorage): Promise<string> {
  const stored = await readStoredDocsLanguage(storage);
  if (!stored.code) return DEFAULT_DOCS_LANGUAGE;
  return isInstalledLanguage(stored.code) ? stored.code : DEFAULT_DOCS_LANGUAGE;
}

/** ?lang= override when valid and installed, else the stored active language. */
async function resolveRequestLanguage(lang: unknown, storage: AppSettingsStorage): Promise<string> {
  const requested = typeof lang === "string" ? normalizeDocsLanguage(lang) : null;
  if (requested && isInstalledLanguage(requested)) return requested;
  return getActiveDocLanguage(storage);
}

/**
 * English is the canonical path set; a translated file is an overlay on an English
 * path served from the language's downloaded pack. Falls back to the English file
 * when the overlay is missing, so untranslated docs still open instead of breaking
 * cross-doc links. Each candidate is contained against ITS OWN root (pack folder
 * vs docs/) — the two trees live in different places on disk.
 */
export function resolvePhysical(code: string, segments: string[]): { file: string; language: string; root: string } {
  if (code !== DEFAULT_DOCS_LANGUAGE) {
    const packDir = langRoot(code);
    const candidate = resolveInside(packDir, ...segments);
    if (existsSync(candidate)) return { file: candidate, language: code, root: packDir };
  }
  return {
    file: resolveInside(DOCS_DIR, ...segments),
    language: DEFAULT_DOCS_LANGUAGE,
    root: DOCS_DIR,
  };
}

/** The English index with translated titles/mtimes overlaid where a translation exists. */
async function collectLocalizedDocs(code: string): Promise<DocSummary[]> {
  const base = await collectDocs(DOCS_DIR, "");
  if (code === DEFAULT_DOCS_LANGUAGE) return base;
  return Promise.all(
    base.map(async (doc) => {
      const { file, language } = resolvePhysical(code, doc.path.split("/"));
      if (language === DEFAULT_DOCS_LANGUAGE) return doc;
      try {
        return {
          ...doc,
          language,
          title: await extractTitle(file, doc.title),
          updatedAt: (await stat(file)).mtime.toISOString(),
        };
      } catch {
        return doc;
      }
    }),
  );
}

interface DocLanguageInfo {
  code: string;
  label: string;
  englishLabel: string;
  /** Whether this language's pack is downloaded ("en" is built-in, always true) */
  installed: boolean;
  /** English paths this language's installed pack covers ("en" reports total) */
  translated: number;
  total: number;
}

interface DocsLanguageStatus {
  active: string;
  /** True once the user has explicitly stored a choice (even a broken one) */
  configured: boolean;
  available: DocLanguageInfo[];
  /** Progress of an in-flight pack download, for client polling */
  install: DocsPackInstallProgress | null;
  integrity: {
    ok: boolean;
    /** A value is stored but it is not a usable language code */
    unknownLanguage: boolean;
    /** Stored language is valid but its pack is not installed */
    activeRootMissing: boolean;
    /** The active pack is missing files or has wrong sizes vs its manifest */
    packIncomplete: boolean;
    /** Downloaded packs other than the active language are still on disk */
    leftovers: boolean;
  };
}

/** Path-only walk of the English docs — no file reads, cheap enough for every status call. */
async function collectDocPaths(dir: string, relativeDir: string): Promise<string[]> {
  const paths: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (relativeDir === "" && EXCLUDED_DIRS.has(entry.name)) continue;
      const childRelative = relativeDir ? `${relativeDir}/${entry.name}` : entry.name;
      paths.push(...(await collectDocPaths(join(dir, entry.name), childRelative)));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      if (isExcludedDevelopmentDoc(relativeDir, entry.name)) continue;
      paths.push(relativeDir ? `${relativeDir}/${entry.name}` : entry.name);
    }
  }
  return paths;
}

async function buildLanguageStatus(storage: AppSettingsStorage): Promise<DocsLanguageStatus> {
  const [stored, basePathList, installedPacks] = await Promise.all([
    readStoredDocsLanguage(storage),
    // A missing/unreadable docs folder degrades to empty coverage instead of
    // failing the whole status — the Settings row and Fix button must stay
    // usable in exactly the broken-install case they exist to surface.
    collectDocPaths(DOCS_DIR, "").catch((err) => {
      logger.warn(err, "Failed to walk documentation folder for language status");
      return [] as string[];
    }),
    listInstalledDocsPacks(),
  ]);
  const basePaths = new Set(basePathList);
  const available = await Promise.all(
    supportedDocLanguages().map(async (code) => {
      const labels = DOCS_LANGUAGE_LABELS[code] ?? { label: code, englishLabel: code };
      const installed = isInstalledLanguage(code);
      let translated = 0;
      if (code === DEFAULT_DOCS_LANGUAGE) {
        translated = basePathList.length;
      } else if (installed) {
        const manifest = await readInstalledDocsPackManifest(code);
        translated = manifest ? manifest.files.filter((file) => basePaths.has(file.path)).length : 0;
      }
      return {
        code,
        label: labels.label,
        englishLabel: labels.englishLabel,
        installed,
        translated,
        total: basePathList.length,
      };
    }),
  );

  const active = stored.code && isInstalledLanguage(stored.code) ? stored.code : DEFAULT_DOCS_LANGUAGE;
  const install = getActiveDocsPackInstall();
  const unknownLanguage = stored.present && stored.code === null;
  const activeRootMissing =
    stored.code !== null && stored.code !== DEFAULT_DOCS_LANGUAGE && !isInstalledLanguage(stored.code);
  // Cheap size/existence check only — full hashing is reserved for the fix path.
  const packIncomplete = active !== DEFAULT_DOCS_LANGUAGE ? !(await checkDocsPackConsistency(active)).complete : false;
  const leftovers = installedPacks.some((code) => code !== active);
  // Suppress transient flags while an install is legitimately mid-flight so the
  // client never flashes the Fix affordance during a normal switch.
  const ok = install !== null || (!unknownLanguage && !activeRootMissing && !packIncomplete && !leftovers);
  return {
    active,
    configured: stored.present,
    available,
    install,
    integrity: { ok, unknownLanguage, activeRootMissing, packIncomplete, leftovers },
  };
}

export async function docsRoutes(app: FastifyInstance) {
  const storage = createAppSettingsStorage(app.db);

  // Crashed installs leave .tmp-/.old- folders under doc-packs; clean them at
  // boot so a partial pack never lingers until someone finds the Fix button.
  // Then, once per Engine build (i.e. after every update), refresh the selected
  // language pack if its translations changed upstream — offline boots keep the
  // installed pack and retry next start.
  void sweepStaleDocsPackDirs()
    .catch((err) => logger.warn(err, "Docs pack startup sweep failed"))
    .then(() => reconcileActiveDocsPackOnBoot(storage))
    .catch((err) => logger.warn(err, "Docs pack update check failed"));

  /** List available documentation files plus the on-disk docs folder path */
  app.get<{ Querystring: { lang?: string } }>("/", async (req, reply) => {
    if (!existsSync(DOCS_DIR)) {
      return notFound(reply, "Documentation folder not found");
    }
    try {
      const language = await resolveRequestLanguage(req.query.lang, storage);
      const docs = await collectLocalizedDocs(language);
      docs.sort((a, b) => {
        const ka = docSortKey(a);
        const kb = docSortKey(b);
        return (
          ka[0] - kb[0] || ka[1] - kb[1] || ka[2].localeCompare(kb[2]) || ka[3] - kb[3] || ka[4].localeCompare(kb[4])
        );
      });
      // Root reflects where the ACTIVE language's files live (the downloaded
      // pack for translations) — shown as the on-disk path in the viewer.
      return { root: langRoot(language), language, docs };
    } catch (err) {
      logger.error(err, "Failed to list documentation files");
      return reply.status(500).send({ error: "Failed to list documentation files" });
    }
  });

  /** Full-text search across all documentation files (case-insensitive substring) */
  app.get("/search", async (req, reply) => {
    const { q, lang } = req.query as { q?: string; lang?: string };
    const query = typeof q === "string" ? q.trim().slice(0, 200) : "";
    if (query.length < 2) {
      return reply.status(400).send({ error: "Query must be at least 2 characters" });
    }
    if (!existsSync(DOCS_DIR)) {
      return notFound(reply, "Documentation folder not found");
    }

    try {
      const language = await resolveRequestLanguage(lang, storage);
      // A question ("how do lorebooks work?") is searched on its content words ("lorebooks work"): the whole
      // question almost never occurs verbatim in prose. Each word must occur somewhere in the doc (AND across words).
      const needles = docSearchNeedles(query);
      const phrase = needles.join(" ");
      const onlyFiller = needles.every((needle) => SEARCH_STOP_WORDS.has(needle));
      const results: DocSearchResult[] = [];

      for (const doc of await collectLocalizedDocs(language)) {
        // docs/development and docs/contrib are for people who build on Marinara (V-45).
        if (isDeveloperOnlyDoc(doc.path)) continue;
        let content: string;
        try {
          const { file: filePath } = resolvePhysical(language, doc.path.split("/"));
          if ((await stat(filePath)).size > MAX_DOC_BYTES) continue;
          content = await readFile(filePath, "utf8");
        } catch {
          continue;
        }
        const lowerContent = content.toLowerCase();
        if (!needles.every((needle) => lowerContent.includes(needle))) continue;
        // A query of filler words alone ("who am I") must read as typed: "i" is in every guide.
        if (onlyFiller && !lowerContent.includes(phrase)) continue;

        const snippets: DocSearchSnippet[] = [];
        // Lines that hold the whole phrase make the better snippet, so they come first.
        const phraseSnippets: DocSearchSnippet[] = [];
        let matches = 0;
        let heading: DocSearchResult["heading"] = null;
        let phraseLines = 0;
        let inFence = false;

        content.split(/\r?\n/).forEach((line, index) => {
          if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
          const lowerLine = line.toLowerCase();
          const hitNeedle = needles.find((needle) => lowerLine.includes(needle));
          if (!hitNeedle) return;
          matches++;
          const plainLower = phraseText(line);
          const hasPhrase = needles.length > 1 && holdsPhrase(line, needles, onlyFiller);
          if (!inFence && /^#{2,6}\s/.test(line)) {
            if (hasPhrase) heading = "phrase";
            else if (!heading && needles.every((needle) => plainLower.includes(needle))) heading = "words";
          } else if (hasPhrase) {
            phraseLines++;
          }
          const list = hasPhrase ? phraseSnippets : snippets;
          if (list.length < MAX_SNIPPETS_PER_DOC) {
            // The snippet is the line as it reads (NB-14); a hit only inside a link target falls back to its start.
            const plain = plainDocLine(line);
            const at = hasPhrase ? docPhraseStart(plain, needles, onlyFiller) : plain.toLowerCase().indexOf(hitNeedle);
            list.push({ line: index + 1, text: toSnippet(plain, Math.max(0, at)) });
          }
        });
        snippets.unshift(...phraseSnippets);
        snippets.length = Math.min(snippets.length, MAX_SNIPPETS_PER_DOC);

        // Count a title hit only when no content line matched (the H1 the title
        // came from is already counted by the line scan).
        if (matches === 0 && needles.some((needle) => doc.title.toLowerCase().includes(needle))) matches = 1;

        if (matches > 0) results.push({ ...doc, matches, snippets, heading, phraseLines });
      }

      return { query, language, results: rankDocSearchResults(results, needles) };
    } catch (err) {
      logger.error(err, "Failed to search documentation files");
      return reply.status(500).send({ error: "Failed to search documentation files" });
    }
  });

  /** Serve a single markdown file from the docs folder */
  app.get("/content", async (req, reply) => {
    const { path: docPath, lang } = req.query as { path?: string; lang?: string };
    if (!docPath || typeof docPath !== "string") {
      return reply.status(400).send({ error: "Missing path" });
    }

    const segments = docPath.split("/");
    const filename = segments[segments.length - 1];
    if (!segments.every(isSafeSegment) || !filename || !filename.toLowerCase().endsWith(".md")) {
      return reply.status(400).send({ error: "Invalid path" });
    }
    // Lowercase so the exclusion can't be bypassed on case-insensitive filesystems
    if (segments[0] && EXCLUDED_DIRS.has(segments[0].toLowerCase())) {
      return reply.status(400).send({ error: "Invalid path" });
    }
    // Same rule as the listing: non-curated docs/development files are never served.
    if (isExcludedDevelopmentDoc(segments.slice(0, -1).join("/").toLowerCase(), filename)) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    const language = await resolveRequestLanguage(lang, storage);
    let filePath: string;
    let servedLanguage: string;
    try {
      const { file: candidatePath, language: fileLanguage, root } = resolvePhysical(language, segments);
      if (!existsSync(candidatePath)) {
        return notFound(reply, "Not found");
      }
      filePath = await assertRealPathInside(root, candidatePath);
      servedLanguage = fileLanguage;
    } catch {
      return reply.status(400).send({ error: "Invalid path" });
    }

    try {
      const info = await stat(filePath);
      if (!info.isFile() || info.size > MAX_DOC_BYTES) {
        return reply.status(400).send({ error: "Invalid path" });
      }
      const content = await readFile(filePath, "utf8");
      const title = content.slice(0, 4096).match(/^#\s+(.+?)\s*$/m)?.[1] ?? filename;
      return { path: docPath, language: servedLanguage, title, content, updatedAt: info.mtime.toISOString() };
    } catch (err) {
      logger.error(err, "Failed to read documentation file");
      return reply.status(500).send({ error: "Failed to read documentation file" });
    }
  });

  /** Active docs language, supported languages with install/coverage state, and integrity flags */
  app.get("/language", async () => buildLanguageStatus(storage));

  /**
   * Switch the served documentation language. Downloads the language's pack
   * into the data dir when it isn't installed yet (Download & Replace), then
   * flips the setting and removes every other downloaded pack. Never mutates docs/.
   */
  app.put("/language", async (req, reply) => {
    const body = req.body as { language?: unknown } | null;
    const code = normalizeDocsLanguage(body?.language);
    // Downloads are gated to the static supported set — a merely well-formed
    // code must never steer a fetch (attacker-guided path probing on the base host).
    if (!code || !(code in DOCS_LANGUAGE_LABELS)) {
      return reply.status(400).send({ error: "Unsupported documentation language", code: "unsupported-language" });
    }
    // Refuse early rather than queueing behind a long download for another language.
    const busy = getActiveDocsPackInstall();
    if (busy && busy.language !== code) {
      return reply.status(409).send({
        error: `A download for "${busy.language}" is already running`,
        code: "install-in-progress",
      });
    }
    try {
      // The whole install→set→delete-others sequence runs under the pack
      // mutation lock so a concurrent switch or fix can never delete the pack
      // this request just installed.
      await withDocsPackMutationLock(async () => {
        if (!isInstalledLanguage(code)) await installDocsPack(code);
        await storage.set(DOCS_LANGUAGE_SETTINGS_KEY, JSON.stringify({ language: code }));
        const removed = await removeOtherDocsPacks(code);
        if (removed.length > 0) logger.info("Removed replaced documentation packs: %s", removed.join(", "));
      });
    } catch (err) {
      if (err instanceof DocsPackBusyError) {
        return reply.status(409).send({
          error: `A download for "${err.busyLanguage}" is already running`,
          code: "install-in-progress",
        });
      }
      logger.error(err, "Documentation pack download failed for %s", code);
      return reply.status(502).send({
        error: err instanceof Error ? err.message : "Documentation pack download failed",
        code: "download-failed",
      });
    }
    logger.info("Documentation language set to %s", code);
    return buildLanguageStatus(storage);
  });

  /**
   * Failsafe: verify the active pack (full hashes), re-download it when broken,
   * sweep crashed-install leftovers, delete other languages' packs, and reset a
   * corrupt stored value to English. Never mutates docs/.
   */
  app.post("/language/fix", async (_req, reply) => {
    if (getActiveDocsPackInstall()) {
      return reply.status(409).send({
        error: "A documentation download is already running",
        code: "install-in-progress",
      });
    }
    const actions: string[] = [];
    await withDocsPackMutationLock(async () => {
      const stored = await readStoredDocsLanguage(storage);
      await sweepStaleDocsPackDirs();

      if (stored.present && stored.code === null) {
        await storage.set(DOCS_LANGUAGE_SETTINGS_KEY, JSON.stringify({ language: DEFAULT_DOCS_LANGUAGE }));
        actions.push("reset-invalid-setting");
      } else if (stored.code && stored.code !== DEFAULT_DOCS_LANGUAGE) {
        const healthy = isDocsPackInstalled(stored.code) && (await verifyDocsPackHashes(stored.code));
        if (!healthy) {
          try {
            await installDocsPack(stored.code);
            actions.push("reinstalled-pack");
          } catch (err) {
            // Cannot repair without the network: reset to English so the app is
            // in a clean, fully-working state (the user asked for a fix).
            logger.warn(err, "Could not re-download documentation pack %s; resetting to English", stored.code);
            await storage.set(DOCS_LANGUAGE_SETTINGS_KEY, JSON.stringify({ language: DEFAULT_DOCS_LANGUAGE }));
            actions.push("reset-after-failed-redownload");
          }
        }
      }

      const active = await getActiveDocLanguage(storage);
      const removed = await removeOtherDocsPacks(active);
      if (removed.length > 0) actions.push(`removed-leftover-packs:${removed.join(",")}`);
    });

    if (actions.length > 0) logger.info("Documentation fix applied: %s", actions.join(" "));
    return { ...(await buildLanguageStatus(storage)), repaired: actions.length > 0, actions };
  });
}
