// Knowledge Retrieval files searched by page.
//
// With "Search files by page" on, an uploaded file is not pasted into the agent whole. Each PDF page (or each
// section of a text file) gets a vector once, and every turn only the pages closest to the latest messages go to
// the agent. When the embedding model reads pictures (Nemotron-3.5-Embed), a PDF page is embedded as its picture
// together with its text, so scanned pages, maps, charts and tables are found by what they show, and a page with
// little text reaches the agent as a picture.
//
// Vectors come from the app-wide Embeddings default (Connections > Embeddings), else the built-in small embedder,
// as game assets use them. They are kept in knowledge-sources/.pages/<file id>/ with the rendered page pictures,
// by embedding space and file version, so they are made again only when either changes. The files and their pages
// are reached through media stores (platform/media-store.ts); sharp draws a page picture straight to its path.
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { beginBackgroundWork } from "../background-work.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { findFileInfoSync, makeFolderSync, readFileBytes } from "../../platform/files.js";
import { openMediaStore } from "../../platform/media-store.js";
import { getSharp } from "../../utils/sharp.js";
import { shortVector } from "../../utils/short-vector.js";
import { embeddingPictureFromFile } from "../embedding-pictures.js";
import { localEmbed } from "../../platform/local-models/local-embedder.js";
import { cosineSimilarity } from "../lorebook/embeddings.js";
import {
  DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID,
  embedMemoryRecallTexts,
  type MemoryRecallEmbeddingInputType,
  type MemoryRecallEmbeddingSource,
} from "../memory-recall.js";
import { resolveDefaultEmbeddingSource } from "../memory-recall-embedding.js";
import { bytesToBase64 } from "@marinara-engine/shared";

/** The uploaded files, by their names in knowledge-sources. */
const sources = openMediaStore("knowledgeSources");
/** Pages and vectors, a folder per file id: a store at .pages, so a file id names a folder in it only. */
const pageFiles = openMediaStore("knowledgeSources", dataPath(DATA_DIR, "knowledgeSources", ".pages"));
const INDEX_VERSION = 1;
/** A text file is cut into sections about this long, at paragraph breaks where it can. */
const SECTION_CHARS = 1_800;
/** An index missing pictures after a failure is made again after this long, while the model reads pictures. */
const PICTURE_RETRY_MS = 60 * 60 * 1000;
/** Longest side of a rendered page picture: llama.cpp reads Nemotron's pictures at 1,120 px. */
const PAGE_PICTURE_SIDE = 1_120;
/** Pages sent to the agent each turn. ponytail: fixed; a "Pages to send" setting is the upgrade path. */
export const FILE_PAGES_TO_SEND = 6;
/** Of those, at most this many go as pictures, for pages whose text says too little. */
export const FILE_PAGE_PICTURES_TO_SEND = 4;
/** A page with less text than this is sent as a picture too, when it has one. */
const THIN_PAGE_CHARS = 400;

export interface FilePageSource {
  id: string;
  name: string;
  /** The file's name in the knowledge-sources folder. */
  filename: string;
  size: number;
  uploadedAt: string;
}

interface StoredPage {
  page: number;
  text: string;
  /** Embedded from its picture as well as its text. */
  picture: boolean;
  vector: number[];
}

interface PageIndex {
  version: number;
  space: string;
  /** Pictures were offered to the embedding model for this index. */
  pictures: boolean;
  /** Pictures stopped partway (the server failed), so some pages went as text only. */
  picturesPartial?: boolean;
  /** Pages with no words whose picture could not be drawn or embedded: not searchable. */
  missingPages?: number[];
  builtAt?: number;
  size: number;
  uploadedAt: string;
  pages: StoredPage[];
}

export interface FoundFilePage {
  fileId: string;
  name: string;
  page: number;
  /** "page" for a PDF page, "section" for part of a text file. */
  kind: "page" | "section";
  text: string;
  /** The rendered page picture's path in the pages folder (knowledge-sources/.pages), when it has one. */
  picturePath: string | null;
}

export type FilePageStatus =
  | { state: "ready"; pages: number; pictures: boolean }
  | { state: "indexing"; done: number; total: number }
  | { state: "none" };

export interface FilePageEmbedder {
  source: MemoryRecallEmbeddingSource | null;
  space: string;
}

/** The app-wide Embeddings default, else Marinara's small built-in embedder. */
export async function resolveFilePageEmbedder(
  db: DB,
  override?: MemoryRecallEmbeddingSource | null,
): Promise<FilePageEmbedder> {
  let source = override ?? null;
  if (override === undefined) {
    try {
      source = await resolveDefaultEmbeddingSource(db);
    } catch (error) {
      logger.warn(error, "[knowledge-pages] Could not resolve the Embeddings default; using the built-in embedder");
    }
  }
  return {
    source,
    space: source ? (source.spaceId ?? `label:${source.label}`) : DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID,
  };
}

function indexPath(fileId: string): string {
  return `${fileId}/index.json`;
}

function picturePath(fileId: string, page: number): string {
  return `${fileId}/${page}.jpg`;
}

function isPdf(filename: string): boolean {
  return filename.toLowerCase().endsWith(".pdf");
}

/** The file as UTF-8 text, a leading byte-order mark kept. Throws when it is missing. */
async function readSourceText(filename: string): Promise<string> {
  const bytes = await sources.read(filename);
  if (!bytes) throw new Error(`Knowledge source ${filename} is missing`);
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
}

/** Drop a file's pages and vectors (the file was deleted or replaced). */
export async function removeFilePages(fileId: string): Promise<void> {
  parsedIndexes.delete(fileId);
  try {
    await pageFiles.remove(fileId);
  } catch (error) {
    logger.warn(error, "[knowledge-pages] Could not remove the pages of %s", fileId);
  }
}

// Bound both the number of small indexes and their combined size on disk. A larger file still works on demand.
const MAX_CACHED_INDEXES = 64;
const MAX_INDEX_BYTES = 16 * 1024 * 1024;
// A null entry saves each status poll from reading an incompatible index again until the file changes.
const parsedIndexes = new Map<string, { stamp: string; bytes: number; index: PageIndex | null }>();

// Read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and this would take that refusal for no index and make the file searchable again.
async function readIndex(fileId: string): Promise<PageIndex | null> {
  try {
    const path = indexPath(fileId);
    // Followed through a link and refused unless a plain file: a FIFO there would block the server.
    const info = findFileInfoSync(pageFiles.pathOf(path));
    if (!info?.isFile) return null;
    const stamp = `${info.size}:${info.mtimeMs}`;
    const cached = parsedIndexes.get(fileId);
    if (cached?.stamp === stamp) {
      parsedIndexes.delete(fileId);
      parsedIndexes.set(fileId, cached);
      return cached.index;
    }
    const bytes = await readFileBytes(pageFiles.pathOf(path));
    const parsed = JSON.parse(new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes)) as PageIndex;
    const index = parsed.version === INDEX_VERSION && Array.isArray(parsed.pages) ? parsed : null;
    parsedIndexes.delete(fileId);
    if (bytes.byteLength <= MAX_INDEX_BYTES) {
      let total = bytes.byteLength;
      for (const entry of parsedIndexes.values()) total += entry.bytes;
      for (const [id, entry] of parsedIndexes) {
        if (total <= MAX_INDEX_BYTES && parsedIndexes.size < MAX_CACHED_INDEXES) break;
        parsedIndexes.delete(id);
        total -= entry.bytes;
      }
      parsedIndexes.set(fileId, { stamp, bytes: bytes.byteLength, index });
    }
    return index;
  } catch {
    return null;
  }
}

/** The kept index, when it still fits this file version and embedding space (and pictures, when offered now). */
async function currentIndex(file: FilePageSource, embedder: FilePageEmbedder): Promise<PageIndex | null> {
  const index = await readIndex(file.id);
  if (!index) return null;
  if (index.space !== embedder.space || index.size !== file.size || index.uploadedAt !== file.uploadedAt) return null;
  // A model that reads pictures arrived after the file was indexed: index its pages again with their pictures.
  if (!index.pictures && isPdf(file.filename) && embedder.source?.embedPictures) return null;
  return index;
}

/** Pictures failed partway: the index stays in use, and its pictures are tried again once in a while. */
function pictureRetryDue(index: PageIndex, embedder: FilePageEmbedder): boolean {
  return (
    !!(index.picturesPartial || index.missingPages?.length) &&
    !!embedder.source?.embedPictures &&
    Date.now() - (index.builtAt ?? 0) > PICTURE_RETRY_MS
  );
}

/**
 * Page search can stand in for the whole file: it has pages, and none is missing that this model could have read
 * as a picture. Otherwise the file goes whole.
 */
function searchable(index: PageIndex, embedder: FilePageEmbedder): boolean {
  return index.pages.length > 0 && !(index.missingPages?.length && embedder.source?.embedPictures);
}

/** Cut a text file into sections at paragraph breaks, each about SECTION_CHARS long. */
export function splitTextIntoSections(text: string, sectionChars = SECTION_CHARS): string[] {
  const sections: string[] = [];
  let current = "";
  for (const paragraph of text.split(/\n\s*\n/u)) {
    const piece = paragraph.trim();
    if (!piece) continue;
    if (current && current.length + piece.length + 2 > sectionChars) {
      sections.push(current);
      current = "";
    }
    if (piece.length > sectionChars) {
      for (let start = 0; start < piece.length; start += sectionChars) {
        const part = piece.slice(start, start + sectionChars);
        if (current) {
          sections.push(current);
          current = "";
        }
        sections.push(part);
      }
      continue;
    }
    current = current ? `${current}\n\n${piece}` : piece;
  }
  if (current) sections.push(current);
  return sections;
}

type PdfDocument = {
  getText: (params?: { partial?: number[] }) => Promise<{ pages: Array<{ num: number; text: string }> }>;
  getScreenshot: (params: {
    partial: number[];
    desiredWidth: number;
    imageBuffer: boolean;
    imageDataUrl: boolean;
  }) => Promise<{ pages: Array<{ data: Uint8Array; width: number; height: number }> }>;
  destroy: () => Promise<void> | void;
};

async function openPdf(filename: string): Promise<PdfDocument> {
  const { PDFParse } = await import("pdf-parse");
  const bytes = await sources.read(filename);
  if (!bytes) throw new Error(`Knowledge source ${filename} is missing`);
  return new PDFParse({ data: bytes }) as unknown as PdfDocument;
}

/** Render one PDF page to a JPEG inside PAGE_PICTURE_SIDE at `target` in the pages folder; false if it fails. */
async function renderPdfPage(pdf: PdfDocument, page: number, target: string): Promise<boolean> {
  try {
    const shot = await pdf.getScreenshot({
      partial: [page],
      desiredWidth: PAGE_PICTURE_SIDE,
      imageBuffer: true,
      imageDataUrl: false,
    });
    const data = shot.pages[0]?.data;
    if (!data?.length) return false;
    const sharp = await getSharp();
    if (!sharp) return false;
    await sharp(Buffer.from(data))
      .resize({ width: PAGE_PICTURE_SIDE, height: PAGE_PICTURE_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toFile(pageFiles.pathOf(target));
    return true;
  } catch (error) {
    logger.warn(error, "[knowledge-pages] Could not draw page %d", page);
    return false;
  }
}

async function pictureDataUrl(path: string): Promise<string | null> {
  try {
    const bytes = await pageFiles.read(path);
    return bytes ? `data:image/jpeg;base64,${bytesToBase64(bytes)}` : null;
  } catch {
    return null;
  }
}

async function embed(
  texts: string[],
  embedder: FilePageEmbedder,
  inputType: MemoryRecallEmbeddingInputType,
  signal?: AbortSignal,
): Promise<number[][]> {
  return embedMemoryRecallTexts(texts, {
    embeddingSource: embedder.source,
    localEmbedder: localEmbed,
    signal,
    inputType,
  });
}

const progress = new Map<string, { done: number; total: number }>();
const running = new Map<string, Promise<PageIndex | null>>();
/** When a build started by a search last failed, by file and embedding space: searches wait before trying again. */
const failedBuilds = new Map<string, number>();
const FAILED_BUILD_WAIT_MS = 5 * 60 * 1000;

// One file at a time: a picture page keeps the embedding model busy for seconds on a processor.
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

async function buildIndex(
  file: FilePageSource,
  embedder: FilePageEmbedder,
  onProgress?: (done: number, total: number) => void,
): Promise<PageIndex | null> {
  const kept = await currentIndex(file, embedder);
  if (kept && !pictureRetryDue(kept, embedder)) return kept;
  // Page pictures depend only on the file version: kept for the same version, so a search still using the old
  // index keeps them and a failed rebuild leaves that index working.
  const previous = await readIndex(file.id);
  if (!previous || previous.size !== file.size || previous.uploadedAt !== file.uploadedAt) {
    await pageFiles.remove(file.id);
  }
  // sharp draws the page pictures into it.
  makeFolderSync(pageFiles.pathOf(file.id));
  const withPictures = isPdf(file.filename) && !!embedder.source?.embedPictures;
  let pages: Array<{ page: number; text: string }>;
  let pdf: PdfDocument | null = null;
  try {
    if (isPdf(file.filename)) {
      pdf = await openPdf(file.filename);
      pages = (await pdf.getText()).pages.map((entry) => ({ page: entry.num, text: entry.text.trim() }));
    } else {
      pages = splitTextIntoSections(await readSourceText(file.filename)).map((text, index) => ({
        page: index + 1,
        text,
      }));
    }
    progress.set(`${file.id}:${embedder.space}`, { done: 0, total: pages.length });
    onProgress?.(0, pages.length);
    const stored: StoredPage[] = [];
    let picturesTaken = withPictures;
    /** Some page that should have gone as a picture went as text only (the server failed, or it would not draw). */
    let picturesPartial = false;
    const missingPages: number[] = [];
    for (const entry of pages) {
      let vector: number[] | null = null;
      let picture = false;
      const drawn = !!pdf && picturesTaken && (await renderPdfPage(pdf, entry.page, picturePath(file.id, entry.page)));
      if (pdf && picturesTaken && !drawn) picturesPartial = true;
      if (drawn) {
        // The kept page picture is larger, for the agent to read; the embedding model gets a smaller copy.
        const dataUrl = await embeddingPictureFromFile(pageFiles.pathOf(picturePath(file.id, entry.page)));
        const vectors = dataUrl
          ? await embedder.source!.embedPictures!([{ picture: dataUrl, text: entry.text }])
          : null;
        if (vectors?.[0]) {
          vector = vectors[0];
          picture = true;
        } else {
          // A page without words has nothing to fall back on: keep no index, so a later turn tries again.
          if (!entry.text) throw new Error(`Could not embed the picture of page ${entry.page}`);
          // The server turned pictures down: the rest of this file goes as text.
          picturesTaken = false;
          picturesPartial = true;
        }
      } else if (pdf && withPictures && !picturesTaken) {
        // Kept for the agent even when the page was embedded by its text.
        await renderPdfPage(pdf, entry.page, picturePath(file.id, entry.page));
      }
      if (!vector && entry.text) {
        vector = (await embed([entry.text], embedder, "document"))[0] ?? null;
        // A failed embedding must not leave a "ready" index with pages missing: the file would be left out
        // of the prompt instead of sent whole. Throwing keeps no index, so the next turn tries again.
        if (!vector) throw new Error(`Could not embed ${isPdf(file.filename) ? "page" : "section"} ${entry.page}`);
      }
      if (vector) stored.push({ page: entry.page, text: entry.text, picture, vector: shortVector(vector) });
      else if (withPictures) missingPages.push(entry.page);
      progress.set(`${file.id}:${embedder.space}`, { done: stored.length, total: pages.length });
      onProgress?.(stored.length, pages.length);
    }
    // Deleted while it was being read: leave nothing behind.
    if (!sources.existsSync(file.filename)) {
      await pageFiles.remove(file.id);
      return null;
    }
    const index: PageIndex = {
      version: INDEX_VERSION,
      space: embedder.space,
      pictures: withPictures,
      ...(picturesPartial ? { picturesPartial: true } : {}),
      ...(missingPages.length > 0 ? { missingPages } : {}),
      builtAt: Date.now(),
      size: file.size,
      uploadedAt: file.uploadedAt,
      pages: stored,
    };
    await pageFiles.write(indexPath(file.id), JSON.stringify(index));
    // Deleted during that write: the delete removes the file before its pages, so this leaves nothing either.
    if (!sources.existsSync(file.filename)) {
      await pageFiles.remove(file.id);
      return null;
    }
    logger.info(
      "[knowledge-pages] %s: %d of %d page(s) searchable%s",
      file.name,
      stored.length,
      pages.length,
      stored.some((page) => page.picture) ? " (with pictures)" : "",
    );
    return index;
  } finally {
    progress.delete(`${file.id}:${embedder.space}`);
    if (pdf) {
      try {
        await pdf.destroy();
      } catch {
        /* ignore cleanup failure */
      }
    }
  }
}

/** Start getting a file ready for a search, unless a build a search started failed a short while ago. */
function prepareInBackground(file: FilePageSource, embedder: FilePageEmbedder): void {
  const key = `${file.id}:${embedder.space}`;
  if (Date.now() - (failedBuilds.get(key) ?? 0) < FAILED_BUILD_WAIT_MS) return;
  void indexFilePages(file, embedder).then((index) => {
    if (index) failedBuilds.delete(key);
    else failedBuilds.set(key, Date.now());
  });
}

/** Make a file searchable by page, or join the run already doing it. Never throws; null when it failed. */
export function indexFilePages(file: FilePageSource, embedder: FilePageEmbedder): Promise<PageIndex | null> {
  const key = `${file.id}:${embedder.space}`;
  const existing = running.get(key);
  if (existing) return existing;
  const run = oneAtATime(async () => {
    const job = beginBackgroundWork({ kind: "file-pages", label: file.name, using: embedder.source?.label });
    try {
      // Each page keeps the top bar's entry current (a long file must not drop off the list while it is read).
      return await buildIndex(file, embedder, (done, total) => job.update({ done, total }));
    } finally {
      job.end();
    }
  })
    .catch((error: unknown) => {
      logger.warn(error, "[knowledge-pages] Could not make %s searchable by page", file.name);
      return null;
    })
    .finally(() => running.delete(key));
  running.set(key, run);
  return run;
}

export async function filePageStatus(file: FilePageSource, embedder: FilePageEmbedder): Promise<FilePageStatus> {
  const current = progress.get(`${file.id}:${embedder.space}`);
  if (current && running.has(`${file.id}:${embedder.space}`)) return { state: "indexing", ...current };
  if (running.has(`${file.id}:${embedder.space}`)) return { state: "indexing", done: 0, total: 0 };
  const index = await currentIndex(file, embedder);
  // A file with no searchable page (a scanned PDF and a model that reads only text) is sent whole.
  return index && searchable(index, embedder)
    ? { state: "ready", pages: index.pages.length, pictures: index.pages.some((page) => page.picture) }
    : { state: "none" };
}

/**
 * The pages of `files` closest to `query`, best first. Files not searchable yet start getting ready in the
 * background and come back in `notReady`, so the caller can send them whole this time.
 */
export async function searchFilePages(args: {
  files: FilePageSource[];
  query: string;
  embedder: FilePageEmbedder;
  topK?: number;
  /** Only pages with words: for an agent that is sent no pictures, so a page that is only a picture takes no place. */
  textOnly?: boolean;
  signal?: AbortSignal;
}): Promise<{ pages: FoundFilePage[]; notReady: FilePageSource[] }> {
  const ready: Array<{ file: FilePageSource; index: PageIndex }> = [];
  const notReady: FilePageSource[] = [];
  for (const file of args.files) {
    const index = await currentIndex(file, args.embedder);
    if (index && searchable(index, args.embedder)) ready.push({ file, index });
    else notReady.push(file);
    if (!index || pictureRetryDue(index, args.embedder)) prepareInBackground(file, args.embedder);
  }
  const candidates = ready.flatMap(({ file, index }) =>
    index.pages.flatMap((page) => (args.textOnly && !page.text.trim() ? [] : [{ file, index, page }])),
  );
  if (candidates.length === 0) return { pages: [], notReady };
  // Nothing to search with: every file goes whole, as with page search off.
  if (!args.query.trim()) return { pages: [], notReady: args.files };
  const [queryVector] = await embed([args.query], args.embedder, "query", args.signal);
  // Throw so the caller sends every file whole instead of leaving the ready ones out.
  if (!queryVector) throw new Error("Could not embed the page search");
  const topK = args.topK ?? FILE_PAGES_TO_SEND;
  const pages = candidates
    .map((candidate) => ({ ...candidate, score: cosineSimilarity(queryVector, candidate.page.vector) }))
    .sort((left, right) => right.score - left.score)
    .slice(0, topK)
    .map(({ file, index, page }) => {
      // Only pictures this index drew: a text-only index uses none left from an earlier one.
      const picture = index.pictures ? picturePath(file.id, page.page) : "";
      return {
        fileId: file.id,
        name: file.name,
        page: page.page,
        kind: isPdf(file.filename) ? ("page" as const) : ("section" as const),
        text: page.text,
        picturePath: picture && pageFiles.existsSync(picture) ? picture : null,
      };
    });
  return { pages, notReady };
}

/**
 * What goes to the agent from the found pages, best first: at most `pageLimit` pages, those whose own text says too
 * little with their pictures (at most `pictureLimit`). A page without text whose picture is not sent is left out, and
 * the next found page takes its place.
 */
export async function choosePagesToSend(
  found: readonly FoundFilePage[],
  { pageLimit = FILE_PAGES_TO_SEND, pictureLimit = FILE_PAGE_PICTURES_TO_SEND } = {},
): Promise<{ pages: FoundFilePage[]; pictures: Array<{ label: string; dataUrl: string }> }> {
  const pages: FoundFilePage[] = [];
  const pictures: Array<{ label: string; dataUrl: string }> = [];
  for (const page of found) {
    if (pages.length >= pageLimit) break;
    let pictured = false;
    if (pictures.length < pictureLimit && page.picturePath && page.text.length < THIN_PAGE_CHARS) {
      const dataUrl = await pictureDataUrl(page.picturePath);
      if (dataUrl) {
        pictures.push({ label: `${page.name}, page ${page.page}`, dataUrl });
        pictured = true;
      }
    }
    if (pictured || page.text.trim()) pages.push(page);
  }
  return { pages, pictures };
}
