// Professor Mari's documentation files on disk (#10605): which guides under the workspace's docs/ she may search and
// read, within size, count and depth limits, and their bounded reads through real paths. services/professor-mari/
// documentation-tools.ts searches and quotes them.
import type { Dirent } from "node:fs";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import {
  currentDocPath,
  EXCLUDED_DOC_DIRS,
  isExcludedDevelopmentDoc,
} from "../services/professor-mari/documentation-text.js";

const MAX_DOC_FILE_BYTES = 1024 * 1024;
const MAX_DOC_CANDIDATES = 500;
const MAX_DOC_DIRECTORIES = 250;
const MAX_DOC_DEPTH = 8;
export const MAX_DOC_AGGREGATE_BYTES = 8 * 1024 * 1024;

export interface DocumentationDiscovery {
  files: Array<{ absolutePath: string; path: string }>;
  totalBytes: number;
  directories: number;
  incomplete: boolean;
  stopped: boolean;
}

async function addDocumentationCandidate(filePath: string, path: string, discovery: DocumentationDiscovery) {
  if (discovery.files.length >= MAX_DOC_CANDIDATES) {
    discovery.incomplete = true;
    discovery.stopped = true;
    return;
  }
  try {
    const info = await lstat(filePath);
    if (!info.isFile() || info.size > MAX_DOC_FILE_BYTES) {
      if (info.isFile()) discovery.incomplete = true;
      return;
    }
    if (discovery.totalBytes + info.size > MAX_DOC_AGGREGATE_BYTES) {
      discovery.incomplete = true;
      discovery.stopped = true;
      return;
    }
    discovery.files.push({ absolutePath: filePath, path });
    discovery.totalBytes += info.size;
  } catch {
    // A file can disappear during an update; omit it from this search.
  }
}

async function collectMarkdownFiles(
  dir: string,
  docsRoot: string,
  discovery: DocumentationDiscovery,
  depth: number,
): Promise<void> {
  if (discovery.stopped) return;
  if (depth > MAX_DOC_DEPTH || discovery.directories >= MAX_DOC_DIRECTORIES) {
    discovery.incomplete = true;
    discovery.stopped = true;
    return;
  }
  discovery.directories += 1;
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (discovery.stopped) return;
    if (entry.isDirectory()) {
      if (EXCLUDED_DOC_DIRS.has(entry.name.toLowerCase())) continue;
      await collectMarkdownFiles(join(dir, entry.name), docsRoot, discovery, depth + 1);
      continue;
    }
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith(".md")) continue;
    const relativeDir = relative(docsRoot, dir).split(sep).join("/");
    if (isExcludedDevelopmentDoc(relativeDir.toLowerCase(), entry.name)) continue;
    const absolutePath = join(dir, entry.name);
    const path = `docs/${relative(docsRoot, absolutePath).split(sep).join("/")}`;
    await addDocumentationCandidate(absolutePath, path, discovery);
  }
}

export async function canonicalDocumentationFiles(workspaceRoot: string): Promise<DocumentationDiscovery> {
  const root = await realpath(resolve(workspaceRoot));
  const discovery: DocumentationDiscovery = {
    files: [],
    totalBytes: 0,
    directories: 0,
    incomplete: false,
    stopped: false,
  };
  await addDocumentationCandidate(join(root, "README.md"), "README.md", discovery);
  let docsRoot: string;
  try {
    docsRoot = await realpath(join(root, "docs"));
  } catch {
    return discovery;
  }
  if (!isPathWithin(root, docsRoot)) {
    discovery.incomplete = true;
    discovery.stopped = true;
    return discovery;
  }
  await collectMarkdownFiles(docsRoot, docsRoot, discovery, 0);
  return discovery;
}

export async function readBoundedMarkdown(filePath: string, maxBytes = MAX_DOC_FILE_BYTES): Promise<string | null> {
  try {
    const info = await lstat(filePath);
    const byteLimit = Math.min(MAX_DOC_FILE_BYTES, Math.max(0, maxBytes));
    if (!info.isFile() || info.size > byteLimit) return null;
    const content = await readFile(filePath);
    if (content.byteLength > byteLimit) return null;
    return content.toString("utf8");
  } catch {
    return null;
  }
}

function isPathWithin(parent: string, child: string) {
  const normalizedParent = process.platform === "win32" ? parent.toLowerCase() : parent;
  const normalizedChild = process.platform === "win32" ? child.toLowerCase() : child;
  const prefix = normalizedParent.endsWith(sep) ? normalizedParent : `${normalizedParent}${sep}`;
  return normalizedChild === normalizedParent || normalizedChild.startsWith(prefix);
}

async function resolveCanonicalDocPath(workspaceRoot: string, requestedPath: string) {
  const cleaned = requestedPath.trim().replace(/^\.\//u, "").replace(/\\/gu, "/");
  const normalized = cleaned.startsWith("docs/") ? `docs/${currentDocPath(cleaned.slice("docs/".length))}` : cleaned;
  if (normalized !== "README.md" && (!normalized.startsWith("docs/") || !normalized.toLowerCase().endsWith(".md"))) {
    throw new Error("docs_read path must be README.md or an English Markdown file under docs/");
  }
  const segments = normalized.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("docs_read path is invalid");
  }
  if (segments.slice(1).some((segment) => EXCLUDED_DOC_DIRS.has(segment.toLowerCase()))) {
    throw new Error("docs_read path is outside the canonical user documentation set");
  }
  if (isExcludedDevelopmentDoc(segments.slice(1, -1).join("/").toLowerCase(), segments.at(-1) ?? "")) {
    throw new Error("docs_read path is outside the canonical user documentation set");
  }
  const workspace = await realpath(resolve(workspaceRoot));
  const requested = resolve(workspace, ...segments);
  const requestedInfo = await lstat(requested);
  if (!requestedInfo.isFile()) throw new Error(`Documentation file not found: ${normalized}`);
  const canonicalTarget = await realpath(requested);
  if (normalized === "README.md") {
    const canonicalReadme = await realpath(join(workspace, "README.md"));
    if (canonicalTarget !== canonicalReadme || !isPathWithin(workspace, canonicalTarget)) {
      throw new Error("docs_read README path escapes the canonical workspace boundary");
    }
  } else {
    const canonicalDocsRoot = await realpath(join(workspace, "docs"));
    if (!isPathWithin(workspace, canonicalDocsRoot) || !isPathWithin(canonicalDocsRoot, canonicalTarget)) {
      throw new Error("docs_read path escapes the canonical documentation boundary");
    }
  }
  return { normalized, absolute: canonicalTarget };
}

/** Full bounded source for readers that apply their own output budget. */
export async function readCanonicalDocumentationFile(workspaceRoot: string, requestedPath: string) {
  const { normalized, absolute } = await resolveCanonicalDocPath(workspaceRoot, requestedPath);
  const content = await readBoundedMarkdown(absolute);
  if (content === null) throw new Error(`Documentation file not found or too large: ${normalized}`);
  return { path: normalized, content };
}
