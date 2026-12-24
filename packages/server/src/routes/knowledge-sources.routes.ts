// Routes: Knowledge Sources (file uploads for Knowledge Retrieval agent)
import type { FastifyInstance } from "fastify";
import { RESOURCE_LIST_RATE_LIMIT } from "../middleware/rate-limit.js";
import { basename, extname, relative, resolve, sep } from "../platform/host-path.js";
import { nanoid } from "nanoid";
import { makeFolder, makeFolderSync, readFileBytes } from "../platform/files.js";
import { openMediaStore } from "../platform/media-store.js";
import { completeUpload } from "../utils/media-file-security.js";
import { notFound } from "../utils/not-found.js";
import {
  filePageStatus,
  indexFilePages,
  removeFilePages,
  resolveFilePageEmbedder,
  type FilePageSource,
} from "../services/knowledge/file-pages.js";

// The uploaded files and meta.json, by their names in the knowledge-sources folder.
const sources = openMediaStore("knowledgeSources");
const META_FILE = "meta.json";

// Supported text-based formats (read as UTF-8)
const TEXT_EXTS = new Set([".txt", ".md", ".csv", ".json", ".xml", ".html", ".htm", ".log", ".yaml", ".yml", ".tsv"]);
// PDF support via pdf-parse
const PDF_EXTS = new Set([".pdf"]);
const ALLOWED_EXTS = new Set([...TEXT_EXTS, ...PDF_EXTS]);

interface SourceMeta {
  id: string;
  originalName: string;
  filename: string;
  size: number;
  uploadedAt: string;
}

type MetaStore = Record<string, SourceMeta>;

// In-process cache of extracted file text, keyed by source id. An entry is valid
// only while (size, uploadedAt) match the current meta, so a re-upload (which
// changes both) or a delete invalidates it. Avoids re-reading + re-parsing the
// file (a full PDF parse for PDFs) on every generation turn.
interface CacheEntry {
  size: number;
  uploadedAt: string;
  text: string;
}
// Bounded by total cached characters so a few large PDFs / many sources can't
// grow the process heap without limit. Map iteration order is insertion order,
// so eviction of the first key is an approximate-LRU (entries re-insert on
// refresh). All insert/delete paths route through the helpers below.
const textCache = new Map<string, CacheEntry>();
const MAX_TEXT_CACHE_CHARS = 25_000_000;
let textCacheChars = 0;

function deleteCachedText(fileId: string) {
  const existing = textCache.get(fileId);
  if (existing) textCacheChars -= existing.text.length;
  textCache.delete(fileId);
}

function setCachedText(fileId: string, entry: CacheEntry) {
  deleteCachedText(fileId);
  textCache.set(fileId, entry);
  textCacheChars += entry.text.length;
  while (textCacheChars > MAX_TEXT_CACHE_CHARS) {
    const oldestKey = textCache.keys().next().value;
    if (oldestKey === undefined) break;
    deleteCachedText(oldestKey);
  }
}

// Read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and this would take that refusal for no sources, which writeMeta then saves.
async function readMeta(): Promise<MetaStore> {
  try {
    // A missing meta.json throws too. ignoreBOM keeps a leading byte-order mark, as Node's UTF-8 reading did.
    return JSON.parse(
      new TextDecoder("utf-8", { ignoreBOM: true }).decode(await readFileBytes(sources.pathOf(META_FILE))),
    );
  } catch {
    return {};
  }
}

/** A stored file name meta.json may give: one plain name of a supported type in the knowledge-sources folder. */
function sourceFileName(filename: unknown): string | null {
  if (typeof filename !== "string" || !filename || filename.includes("\0")) return null;
  if (basename(filename) !== filename || filename.includes("/") || filename.includes("\\")) return null;
  if (!ALLOWED_EXTS.has(extname(filename).toLowerCase())) return null;
  try {
    sources.pathOf(filename);
    return filename;
  } catch {
    return null;
  }
}

// Simple in-process queue to serialize writes to META_FILE and avoid
// concurrent write operations that could corrupt or overwrite metadata.
let metaWriteChain: Promise<void> = Promise.resolve();

type MetaStoreUpdater = (current: MetaStore) => MetaStore | Promise<MetaStore>;

async function writeMeta(mutator: MetaStoreUpdater) {
  // Re-read meta INSIDE the serialized critical section so each mutation observes
  // prior committed state — a pre-captured snapshot would let two overlapping
  // upload/delete calls each persist their own stale view (lost update / TOCTOU).
  const apply = async () => {
    const next = await mutator(await readMeta());
    // Atomic write: a crash mid-write must not leave a truncated meta.json.
    await sources.write(META_FILE, JSON.stringify(next, null, 2));
  };
  // Run the mutation whether the previous link resolved or rejected, but keep
  // propagating failures to this call's awaiter.
  metaWriteChain = metaWriteChain.then(apply, apply);

  await metaWriteChain;
}

/**
 * Look up a knowledge-source file by its ID. Returns its resolved path, original
 * name, and the size/uploadedAt used as the extracted-text cache key, or null if
 * not found.
 */
export async function getSourceFilePath(
  id: string,
): Promise<{ filePath: string; originalName: string; size: number; uploadedAt: string } | null> {
  const meta = await readMeta();
  const entry = meta[id];
  if (!entry) return null;
  const filename = sourceFileName(entry.filename);
  if (!filename) return null;
  return {
    filePath: sources.pathOf(filename),
    originalName: entry.originalName,
    size: entry.size,
    uploadedAt: entry.uploadedAt,
  };
}

/** A source as the page search reads it, or null when it is not here. */
export async function getFilePageSource(id: string): Promise<FilePageSource | null> {
  const entry = (await readMeta())[id];
  const filename = entry ? sourceFileName(entry.filename) : null;
  if (!entry || !filename || !sources.existsSync(filename)) return null;
  return {
    id,
    name: entry.originalName,
    filename,
    size: entry.size,
    uploadedAt: entry.uploadedAt,
  };
}

/**
 * Extract plain text from a file based on its extension.
 *
 * When `fileId` and `metadata` are supplied, the result is cached and reused
 * across calls while the file's (size, uploadedAt) are unchanged, so the
 * generation pipeline does not re-read/re-parse the same source every turn.
 */
export async function extractFileText(
  filePath: string,
  fileId?: string,
  metadata?: { size: number; uploadedAt: string },
): Promise<string> {
  // Ensure the resolved path is within the knowledge-sources folder (defense-in-depth)
  const resolved = resolve(filePath);
  const root = resolve(sources.root);
  if (resolved !== root && !resolved.startsWith(root + sep)) {
    return "";
  }
  // The file's path in the folder, read through the store.
  const name = relative(root, resolved);

  if (fileId && metadata) {
    const cached = textCache.get(fileId);
    if (cached && cached.size === metadata.size && cached.uploadedAt === metadata.uploadedAt) {
      // Refresh recency so eviction is LRU, not FIFO: re-inserting moves this id
      // to the end of the Map (same entry, so the char count is unchanged).
      textCache.delete(fileId);
      textCache.set(fileId, cached);
      return cached.text;
    }
  }

  const ext = extname(filePath).toLowerCase();
  let text = "";
  let extractionFailed = false;

  if (TEXT_EXTS.has(ext)) {
    const bytes = await sources.read(name);
    if (!bytes) throw new Error(`Knowledge source ${name} is missing`);
    // ignoreBOM keeps a leading byte-order mark in the text, as Node's UTF-8 reading did.
    text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  } else if (PDF_EXTS.has(ext)) {
    let pdf: { getText: () => Promise<{ text: string }>; destroy: () => Promise<void> | void } | undefined;
    try {
      const { PDFParse } = await import("pdf-parse");
      const bytes = await sources.read(name);
      if (!bytes) throw new Error(`Knowledge source ${name} is missing`);
      pdf = new PDFParse({ data: bytes });
      const result = await pdf.getText();
      text = result.text;
    } catch {
      text = "[PDF text extraction failed]";
      extractionFailed = true;
    } finally {
      // Always free the parser's workers/memory, even on a getText() failure,
      // and never let a destroy() error mask a successful extraction.
      if (pdf) {
        try {
          await pdf.destroy();
        } catch {
          /* ignore cleanup failure */
        }
      }
    }
  }

  // Only cache a successful extraction. A transient parse failure must not poison
  // the source for the process lifetime — skip the cache so the next turn re-attempts.
  if (fileId && metadata && !extractionFailed) {
    setCachedText(fileId, { size: metadata.size, uploadedAt: metadata.uploadedAt, text });
  }

  return text;
}

export async function knowledgeSourcesRoutes(app: FastifyInstance) {
  app.get("/", { config: { rateLimit: RESOURCE_LIST_RATE_LIMIT } }, async () => {
    makeFolderSync(sources.root);
    const meta = await readMeta();
    return Object.values(meta).sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  });

  // Upload a new source file
  app.post("/upload", async (req, reply) => {
    await makeFolder(sources.root);
    const data = await req.file();
    if (!data) {
      return reply.status(400).send({ error: "No file uploaded" });
    }

    const ext = extname(data.filename).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return reply.status(400).send({
        error: `Unsupported file type: ${ext}. Supported: ${[...ALLOWED_EXTS].join(", ")}`,
      });
    }

    const id = nanoid();
    const filename = `${id}${ext}`;

    // Streamed to a temporary name as it arrives, then renamed into place.
    await sources.write(filename, completeUpload(data.file));

    const fileInfo = await sources.stat(filename);
    if (!fileInfo) throw new Error(`Knowledge source ${filename} is missing after its upload`);
    const entry: SourceMeta = {
      id,
      originalName: basename(data.filename),
      filename,
      size: fileInfo.size,
      uploadedAt: new Date().toISOString(),
    };
    await writeMeta((current) => {
      current[id] = entry;
      return current;
    });
    // No cache invalidation needed: each upload mints a fresh nanoid, so there is
    // never a prior extracted-text entry for this id. (Delete invalidates on removal.)

    return entry;
  });

  // Delete a source file
  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const { id } = req.params;
    const meta = await readMeta();
    const entry = meta[id];
    if (!entry) {
      return notFound(reply, "Source not found");
    }

    const filename = sourceFileName(entry.filename);
    if (!filename) {
      await writeMeta((current) => {
        delete current[id];
        return current;
      });
      deleteCachedText(id);
      await removeFilePages(id);
      return { success: true };
    }
    try {
      sources.removeSync(filename);
    } catch {
      /* not a file that can be removed */
    }
    await writeMeta((current) => {
      delete current[id];
      return current;
    });
    deleteCachedText(id);
    await removeFilePages(id);
    return { success: true };
  });

  // ── Search by page: how far each file is, and getting files ready ahead of the chat ──
  app.get<{ Querystring: { ids?: string } }>("/pages", async (req) => {
    const ids = String(req.query.ids ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 100);
    const embedder = await resolveFilePageEmbedder(app.db);
    const readsPictures = !!embedder.source?.embedPictures;
    return {
      readsPictures,
      // The embedding space, so the page's retry count starts again after a change of Embeddings model.
      space: embedder.space,
      files: Object.fromEntries(
        (
          await Promise.all(
            ids.map(async (id) => {
              const file = await getFilePageSource(id);
              return file ? [[id, await filePageStatus(file, embedder)] as const] : [];
            }),
          )
        ).flat(),
      ),
    };
  });

  app.post<{ Body: { ids?: unknown } }>("/pages/prepare", async (req) => {
    const ids = Array.isArray(req.body?.ids)
      ? req.body.ids.filter((id): id is string => typeof id === "string").slice(0, 100)
      : [];
    const embedder = await resolveFilePageEmbedder(app.db);
    for (const id of ids) {
      const file = await getFilePageSource(id);
      if (file) void indexFilePages(file, embedder);
    }
    return { started: ids.length };
  });

  // ── Get text content of a source (for preview / debugging) ──
  app.get<{ Params: { id: string } }>("/:id/text", async (req, reply) => {
    const { id } = req.params;
    const meta = await readMeta();
    const entry = meta[id];
    if (!entry) {
      return notFound(reply, "Source not found");
    }

    const filename = sourceFileName(entry.filename);
    if (!filename || !sources.existsSync(filename)) {
      return notFound(reply, "File not found on disk");
    }

    const text = await extractFileText(sources.pathOf(filename), id, {
      size: entry.size,
      uploadedAt: entry.uploadedAt,
    });
    return { id, originalName: entry.originalName, text };
  });
}
