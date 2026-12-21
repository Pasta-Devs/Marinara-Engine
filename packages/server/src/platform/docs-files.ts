// The documentation's files on disk (#10605): the English guides under docs/, the language packs downloaded into the
// data folder, and the UI language packs beside them. routes/docs.routes.ts, services/docs/docs-pack.service.ts and
// services/docs/ui-pack.service.ts decide what to serve, download and keep; this module reads, writes and walks the
// folders for them.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { DEFAULT_DOCS_LANGUAGE, normalizeDocsLanguage } from "@marinara-engine/shared";
import { getDataDir, getMonorepoRoot } from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";
import { isExcludedDevelopmentDoc } from "../services/professor-mari/documentation-text.js";
import { writeFileAtomic } from "./atomic-write.js";
import { assertInsideDir, resolveInside } from "../utils/security.js";
import { sleep } from "../utils/sleep.js";
import { dataPath } from "./data-layout.js";
import { getHostCapabilities } from "./host.js";

const execFileAsync = promisify(execFile);

export const DOCS_DIR = resolve(getMonorepoRoot(), "docs");

/**
 * Historical name of the in-repo translation root. Downloaded packs now live
 * under DATA_DIR/doc-packs/<code>; this stays excluded from the English walk so
 * a stray docs/i18n folder from an old checkout can never leak into the index.
 */
const I18N_DIRNAME = "i18n";

/** Internal artifact folders (plus the translation root) excluded from the English doc walk */
export const EXCLUDED_DIRS = new Set(["evidence", "pr-evidence", "screenshots", "examples", I18N_DIRNAME]);

/** Max markdown file size served: 5 MB (real docs are well under 100 KB) */
const MAX_DOC_BYTES = 5 * 1024 * 1024;

export interface DocSummary {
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

export function docsFolderExists(): boolean {
  return existsSync(DOCS_DIR);
}

export function docFileExists(path: string): boolean {
  return existsSync(path);
}

/**
 * Realpath-level containment. The root must be the one that produced the
 * candidate: docs/ for English files, the language's pack folder for overlays —
 * a pack lives under DATA_DIR, entirely outside docs/.
 */
export async function assertRealPathInside(rootDir: string, candidatePath: string): Promise<string> {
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

/**
 * `root` joined with `segments`, refused when that leaves `root`. resolveInside already refuses a way out; the second
 * test repeats its rule in the shape code scanners follow, so the path is contained whichever caller passes it.
 */
function pathInside(root: string, ...segments: string[]): string {
  const folder = resolve(root);
  const path = resolve(resolveInside(folder, ...segments));
  if (!path.startsWith(`${folder}${sep}`)) throw new Error("Path escapes the allowed directory");
  return path;
}

/** Root folder holding a language's translated tree. English is the docs root itself. */
export function langRoot(code: string): string {
  return code === DEFAULT_DOCS_LANGUAGE ? DOCS_DIR : docsPackRoot(code);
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
    const candidate = pathInside(packDir, ...segments);
    if (existsSync(candidate)) return { file: candidate, language: code, root: packDir };
  }
  return {
    file: pathInside(DOCS_DIR, ...segments),
    language: DEFAULT_DOCS_LANGUAGE,
    root: DOCS_DIR,
  };
}

/** The English index with translated titles/mtimes overlaid where a translation exists. */
export async function collectLocalizedDocs(code: string): Promise<DocSummary[]> {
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

/** Path-only walk of the English docs — no file reads, cheap enough for every status call. */
export async function collectDocPaths(dir: string, relativeDir: string): Promise<string[]> {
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

/** A doc's text for search, or null when it is larger than a served doc may be. Throws when it cannot be read. */
export async function readSearchableDoc(filePath: string): Promise<string | null> {
  if ((await stat(filePath)).size > MAX_DOC_BYTES) return null;
  return readFile(filePath, "utf8");
}

/** A doc to serve with its modification time, or null when it is not a file or too large. Throws when unreadable. */
export async function readServedDoc(filePath: string): Promise<{ content: string; updatedAt: string } | null> {
  const info = await stat(filePath);
  if (!info.isFile() || info.size > MAX_DOC_BYTES) return null;
  const content = await readFile(filePath, "utf8");
  return { content, updatedAt: info.mtime.toISOString() };
}

/** Root folder holding downloaded packs, one subfolder per language code. */
export function docsPacksRoot(): string {
  return dataPath(getDataDir(), "docPacks");
}

/** A language's pack folder. Throws when the code would leave the packs' folder. */
export function docsPackRoot(code: string): string {
  return pathInside(docsPacksRoot(), code);
}

/** A language counts as installed only when its verified manifest landed (written last into the temp dir before the atomic swap). */
export function isDocsPackInstalled(code: string): boolean {
  return existsSync(join(docsPackRoot(code), "manifest.json"));
}

/** Remove crashed installs' leftovers. Runs at startup, install start, and fix. */
export async function sweepStaleDocsPackDirs(): Promise<void> {
  const root = docsPacksRoot();
  if (!existsSync(root)) return;
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.isDirectory() && (entry.name.startsWith(".tmp-") || entry.name.startsWith(".old-"))) {
      await rm(join(root, entry.name), { recursive: true, force: true }).catch((err) => {
        logger.warn(err, "Could not remove stale docs pack folder %s", entry.name);
      });
    }
  }
}

/** Delete every downloaded pack except `keep` ("en" keeps nothing — English is built-in). */
export async function removeOtherDocsPacks(keep: string): Promise<string[]> {
  const root = docsPacksRoot();
  if (!existsSync(root)) return [];
  const removed: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    if (normalizeDocsLanguage(entry.name) !== entry.name) continue;
    if (entry.name === keep) continue;
    await rm(join(root, entry.name), { recursive: true, force: true });
    removed.push(entry.name);
  }
  return removed;
}

/** Downloaded pack folders present on disk (valid language-code names only). */
export async function listInstalledDocsPacks(): Promise<string[]> {
  const root = docsPacksRoot();
  if (!existsSync(root)) return [];
  const entries = await readdir(root, { withFileTypes: true });
  return entries
    .filter(
      (entry) => entry.isDirectory() && !entry.name.startsWith(".") && normalizeDocsLanguage(entry.name) === entry.name,
    )
    .map((entry) => entry.name)
    .sort();
}

/** An installed pack's manifest.json as written. Throws when it cannot be read. */
export function readDocsPackManifestText(code: string): Promise<string> {
  return readFile(join(docsPackRoot(code), "manifest.json"), "utf8");
}

/** A pack file's bytes, by its manifest path. Throws when it cannot be read. */
export function readDocsPackFile(code: string, path: string): Promise<Buffer> {
  return readFile(join(docsPackRoot(code), ...path.split("/")));
}

/** Whether a pack file, by its manifest path, is a file and its size. Throws when it is missing. */
export async function statDocsPackFile(code: string, path: string): Promise<{ isFile: boolean; size: number }> {
  const info = await stat(join(docsPackRoot(code), ...path.split("/")));
  return { isFile: info.isFile(), size: info.size };
}

/** A new empty folder that a pack download fills before it replaces the installed pack. */
export async function createDocsPackStaging(language: string): Promise<string> {
  const temporary = join(docsPacksRoot(), `.tmp-${language}-${process.pid}-${Date.now().toString(36)}`);
  await mkdir(temporary, { recursive: true });
  return temporary;
}

/** Writes one downloaded file into the staging folder, at its manifest path. */
export async function writeStagedDocsPackFile(temporary: string, path: string, content: Uint8Array): Promise<void> {
  const target = resolveInside(temporary, ...path.split("/"));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

export async function writeStagedDocsPackManifest(temporary: string, text: string): Promise<void> {
  await writeFile(join(temporary, "manifest.json"), text);
}

/** Replaces the installed pack with the filled staging folder. */
export async function installStagedDocsPack(temporary: string, language: string): Promise<void> {
  const destination = docsPackRoot(language);
  await rm(destination, { recursive: true, force: true });
  await renameWithRetry(temporary, destination);
}

export async function removeDocsPackStaging(temporary: string): Promise<void> {
  await rm(temporary, { recursive: true, force: true });
}

/** Windows can transiently refuse dir renames while a read handle is open (EPERM/EBUSY). */
async function renameWithRetry(from: string, to: string): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (err) {
      lastError = err;
      await sleep(200 * attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Could not finalize the documentation pack install");
}

/** The checkout's commit as `git rev-parse HEAD` prints it. Throws when git or the checkout is missing. */
export async function monorepoGitHead(): Promise<string> {
  if (!getHostCapabilities().sourceCheckout) throw new Error("This install is not a source checkout");
  const { stdout } = await execFileAsync("git", ["rev-parse", "HEAD"], {
    cwd: getMonorepoRoot(),
    timeout: 5_000,
  });
  return stdout;
}

/** The UI language packs' folder in the data folder. */
export function uiPacksDir(): string {
  return dataPath(getDataDir(), "uiPacks");
}

/**
 * A UI pack's text, or null when it is not a file or larger than `maxBytes`. Throws when it is missing, unreadable or
 * resolves outside the UI packs' folder.
 */
export async function readUIPackText(path: string, maxBytes: number): Promise<string | null> {
  const root = await realpath(uiPacksDir());
  assertInsideDir(root, await realpath(path));
  const info = await stat(path);
  if (!info.isFile() || info.size > maxBytes) return null;
  return readFile(path, "utf8");
}

export async function writeUIPackFile(destination: string, content: Uint8Array): Promise<void> {
  await mkdir(uiPacksDir(), { recursive: true });
  await writeFileAtomic(destination, content);
}
