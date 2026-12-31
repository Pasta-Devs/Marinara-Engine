// Knowledge Retrieval "Search files by page": a PDF is searched page by page and a text file section by section,
// with vectors kept per file version and embedding space. With an embedding source that reads pictures, PDF pages
// are embedded as their pictures with their text, and a page with little text goes to the agent as a picture; a
// server that turns pictures down leaves the file to its text. A file not ready yet is reported so the caller can
// send it whole, a failed embedding keeps no index and fails the search (so files go whole), and deleting the file
// drops its pages.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatMessage, ChatOptions } from "../../../packages/server/src/services/llm/base-provider.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-knowledge-pages-"));
Object.assign(process.env, {
  DATA_DIR: directory,
  FILE_STORAGE_DIR: join(directory, "storage"),
  MARINARA_ENV_FILE: join(directory, ".env"),
  LOG_LEVEL: "silent",
});
const pages = await import("../../../packages/server/src/services/knowledge/file-pages.js");
// Imported after DATA_DIR is set, like the pages themselves.
const { executeAgent } = await import("../../../packages/server/src/services/agents/agent-executor.js");
const { BaseLLMProvider, LLMHttpError } = await import("../../../packages/server/src/services/llm/base-provider.js");
const { makeRegressionAgentConfig, makeRegressionAgentContext } = await import("../fixtures/prompt-helpers.js");
const { getSharp } = await import("../../../packages/server/src/utils/sharp.js");

// sharp is optional for the server and draws the page pictures: without it, only the picture cases are skipped.
const drawsPictures = !!(await getSharp());
function picturesUnavailable(): boolean {
  if (!drawsPictures) console.log("sharp is not installed here: picture case skipped");
  return !drawsPictures;
}
const { KNOWLEDGE_PAGE_PICTURES_MEMORY_KEY } =
  await import("../../../packages/server/src/services/image/writer-reference-pictures.js");

/** A PDF whose pages each show one line of Helvetica text (an empty line leaves a page without text). */
function pdfWithPages(lines: string[]): Buffer {
  const objects: string[] = [];
  const pageIds = lines.map((_, index) => 4 + index * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${lines.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  lines.forEach((line, index) => {
    const pageId = pageIds[index]!;
    // Each "|" starts a new line, so a long page stays inside the page.
    const shown = line
      .split("|")
      .map((part) => `(${part}) Tj T*`)
      .join(" ");
    const stream = line ? `BT /F1 14 Tf 18 TL 40 740 Td ${shown} ET` : "0 0 1 rg 100 100 300 300 re f";
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  let body = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) body += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

// Words stand for meanings: one dimension per group a text names, so "harbor" finds the harbor page.
const groups = [
  ["harbor", "dock", "ship"],
  ["dragon", "wyrm"],
  ["bread", "bakery", "baker"],
  ["map", "picture"],
];
const vectorOf = (text: string) => {
  const meanings = groups.map((words) => (words.some((word) => text.toLowerCase().includes(word)) ? 1 : 0));
  return [...meanings, meanings.includes(1) ? 0 : 1];
};
const embeddedTexts: string[] = [];
const pictureCalls: Array<{ text?: string; picture: string }> = [];
let refusePictures = false;
const textSource = {
  spaceId: "fixture:pages",
  label: "Fixture",
  async embed(texts: string[], _signal?: AbortSignal, inputType?: string) {
    if (inputType !== "query") embeddedTexts.push(...texts);
    return texts.map(vectorOf);
  },
};
const pictureSource = {
  ...textSource,
  spaceId: "fixture:pages-pictures",
  // The picture of an empty page is a map, in this fixture.
  async embedPictures(documents: Array<{ picture: string; text?: string }>) {
    if (refusePictures) return null;
    pictureCalls.push(...documents);
    return documents.map((document) => vectorOf(document.text?.trim() ? document.text : "map picture"));
  },
};

const sourcesDir = join(directory, "knowledge-sources");
mkdirSync(sourcesDir, { recursive: true });
const pdfPath = join(sourcesDir, "atlas.pdf");
// Longer than a thin page, so the agent gets this page as words only.
const harborText = `The harbor docks hold three ships.${"|Gulls circle over the quay at noon.".repeat(12)}`;
writeFileSync(pdfPath, pdfWithPages([harborText, "A dragon sleeps under the hill", ""]));
const pdf = { id: "atlas", name: "atlas.pdf", filename: "atlas.pdf", size: 1, uploadedAt: "2026-12-12T00:00:00.000Z" };
const textPath = join(sourcesDir, "notes.md");
writeFileSync(
  textPath,
  `The bakery opens at dawn.\n\n${"Filler words about nothing. ".repeat(80)}\n\nThe dragon hoards gold.`,
);
const notes = { id: "notes", name: "notes.md", filename: "notes.md", size: 2, uploadedAt: "2026-12-12T00:00:00.000Z" };

try {
  await runNamedCases([
    {
      name: "a text file is cut into sections at paragraph breaks",
      run: () => {
        const sections = pages.splitTextIntoSections(`One.\n\n${"x".repeat(50)}\n\nTwo.`, 40);
        assert.deepEqual(sections, ["One.", "x".repeat(40), "x".repeat(10), "Two."]);
      },
    },
    {
      name: "a file not ready yet is reported, then found page by page once ready",
      run: async () => {
        const embedder = await pages.resolveFilePageEmbedder(null as never, textSource);
        const first = await pages.searchFilePages({ files: [pdf, notes], query: "a ship at the docks", embedder });
        assert.deepEqual(first.pages, []);
        assert.deepEqual(
          first.notReady.map((file) => file.id),
          ["atlas", "notes"],
        );
        await pages.indexFilePages(pdf, embedder);
        await pages.indexFilePages(notes, embedder);
        assert.deepEqual(await pages.filePageStatus(pdf, embedder), { state: "ready", pages: 2, pictures: false });
        const found = await pages.searchFilePages({ files: [pdf, notes], query: "a ship at the docks", embedder });
        assert.deepEqual(found.notReady, []);
        assert.equal(found.pages[0]?.fileId, "atlas");
        assert.equal(found.pages[0]?.page, 1);
        assert.equal(found.pages[0]?.kind, "page");
        const dragon = await pages.searchFilePages({ files: [pdf, notes], query: "the wyrm", embedder, topK: 2 });
        assert.deepEqual(
          dragon.pages.map((page) => page.fileId).sort(),
          ["atlas", "notes"],
          "a PDF page and a text section alike",
        );
        assert.equal(dragon.pages.find((page) => page.fileId === "atlas")?.page, 2);
        const section = dragon.pages.find((page) => page.fileId === "notes");
        assert.equal(section?.kind, "section");
        assert.match(section?.text ?? "", /dragon hoards gold/u);
      },
    },
    {
      name: "kept vectors are reused until the file or the embedding space changes",
      run: async () => {
        const embedder = await pages.resolveFilePageEmbedder(null as never, textSource);
        embeddedTexts.length = 0;
        await pages.indexFilePages(pdf, embedder);
        assert.equal(embeddedTexts.length, 0);
        await pages.indexFilePages({ ...pdf, size: 99 }, embedder);
        assert.equal(embeddedTexts.length, 2, "a new upload of the file is read again");
      },
    },
    {
      name: "a busy library evicts old page indexes and reloads them without embedding again",
      run: async () => {
        const embedder = await pages.resolveFilePageEmbedder(null as never, textSource);
        const load = (id: string) => pages.indexFilePages({ ...notes, id }, embedder);
        const saved = readFileSync(join(sourcesDir, ".pages", notes.id, "index.json"));
        const files = Array.from({ length: 65 }, (_, i) => `book-${i}`);
        for (const id of files) {
          const folder = join(sourcesDir, ".pages", id);
          mkdirSync(folder, { recursive: true });
          writeFileSync(join(folder, "index.json"), saved);
        }
        embeddedTexts.length = 0;
        const oldest = await load("book-0");
        assert.ok(oldest);
        const recent = await load("book-1");
        for (const id of files.slice(2, 64)) await load(id);
        assert.equal(await load("book-0"), oldest);
        await load("book-64");
        assert.equal(await load("book-0"), oldest);
        const reloaded = await load("book-1");
        assert.notEqual(reloaded, recent);
        assert.deepEqual(reloaded, recent);
        assert.equal(embeddedTexts.length, 0);
      },
    },
    {
      name: "an incompatible page index is remembered until its stamp changes or the library evicts it",
      run: async () => {
        const embedder = await pages.resolveFilePageEmbedder(null as never, textSource);
        const status = async (id: string) => (await pages.filePageStatus({ ...notes, id }, embedder)).state;
        const saved = readFileSync(join(sourcesDir, ".pages", notes.id, "index.json"), "utf8");
        const obsolete = JSON.stringify({ ...JSON.parse(saved), version: 0 }).padEnd(saved.length);
        const write = (id: string, text: string) => {
          const folder = join(sourcesDir, ".pages", id);
          mkdirSync(folder, { recursive: true });
          const path = join(folder, "index.json");
          writeFileSync(path, text);
          utimesSync(path, 1_700_000_000, 1_700_000_000);
        };

        write("old", obsolete);
        assert.equal(await status("old"), "none");
        // Put valid bytes behind the same size and timestamp. A second disk read would report "ready".
        write("old", saved);
        assert.equal(await status("old"), "none", "a poll reuses the previous result");
        for (let i = 0; i < 64; i++) {
          const id = `obsolete-${i}`;
          write(id, obsolete);
          await status(id);
        }
        assert.equal(await status("old"), "ready", "incompatible indexes share the 64-entry limit");
        write("obsolete-63", saved + "\n");
        assert.equal(await status("obsolete-63"), "ready", "a different file size makes a repair visible immediately");
      },
    },
    {
      name: "with a model that reads pictures, pages go as pictures and a page without text reaches the agent as one",
      run: async () => {
        if (picturesUnavailable()) return;
        const embedder = await pages.resolveFilePageEmbedder(null as never, pictureSource);
        await pages.indexFilePages(pdf, embedder);
        assert.equal(pictureCalls.length, 3, "every page, the empty one too");
        assert.match(pictureCalls[0]!.picture, /^data:image\/jpeg;base64,/u);
        assert.match(pictureCalls[0]!.text ?? "", /^The harbor docks hold three ships\./u);
        assert.ok((pictureCalls[0]!.text ?? "").length > 400, "the page's words go with its picture");
        assert.deepEqual(await pages.filePageStatus(pdf, embedder), { state: "ready", pages: 3, pictures: true });
        const found = await pages.searchFilePages({ files: [pdf], query: "the old map", embedder, topK: 1 });
        assert.equal(found.pages[0]?.page, 3, "found by what it shows");
        const picture = found.pages[0]?.picturePath;
        assert.ok(picture && existsSync(join(sourcesDir, ".pages", picture)), "its picture is in the pages folder");
        const { pictures } = await pages.choosePagesToSend(found.pages);
        assert.equal(pictures.length, 1);
        assert.equal(pictures[0]!.label, "atlas.pdf, page 3");
        const harbor = await pages.searchFilePages({ files: [pdf], query: "harbor", embedder, topK: 1 });
        assert.deepEqual(
          await pages.choosePagesToSend(harbor.pages),
          { pages: harbor.pages, pictures: [] },
          "a page with its words goes as text",
        );
      },
    },
    {
      name: "a page without text goes only with its picture, and the next found page takes the place of one without",
      run: async () => {
        if (picturesUnavailable()) return;
        const scanPath = join(sourcesDir, "sketchbook.pdf");
        writeFileSync(scanPath, pdfWithPages(["", "", "", "", "", "", "A dragon map", "The bakery map"]));
        const sketchbook = {
          id: "sketchbook",
          name: "sketchbook.pdf",
          filename: "sketchbook.pdf",
          size: 5,
          uploadedAt: notes.uploadedAt,
        };
        const embedder = await pages.resolveFilePageEmbedder(null as never, pictureSource);
        await pages.indexFilePages(sketchbook, embedder);
        const found = await pages.searchFilePages({
          files: [sketchbook],
          query: "the map",
          embedder,
          topK: pages.FILE_PAGES_TO_SEND * 2,
        });
        assert.deepEqual(
          found.pages.slice(0, 6).map((page) => page.text),
          ["", "", "", "", "", ""],
          "the six wordless pages are found first",
        );
        const chosen = await pages.choosePagesToSend(found.pages);
        assert.equal(chosen.pictures.length, pages.FILE_PAGE_PICTURES_TO_SEND);
        assert.deepEqual(
          chosen.pages.map((page) => page.page),
          [1, 2, 3, 4, 7, 8],
          "the wordless pages beyond the picture limit make room for the pages with text",
        );
        const without = await pages.choosePagesToSend(found.pages, { pictureLimit: 0 });
        assert.deepEqual(without.pictures, []);
        assert.deepEqual(
          without.pages.map((page) => page.page),
          [7, 8],
          "with no pictures sent, no page that is only a picture is sent",
        );
      },
    },
    {
      name: "for an agent sent no pictures, wordless pages found first leave room for a page with words",
      run: async () => {
        if (picturesUnavailable()) return;
        const albumPath = join(sourcesDir, "album.pdf");
        writeFileSync(albumPath, pdfWithPages([...Array<string>(12).fill(""), "A dragon map"]));
        const album = { id: "album", name: "album.pdf", filename: "album.pdf", size: 7, uploadedAt: notes.uploadedAt };
        const embedder = await pages.resolveFilePageEmbedder(null as never, pictureSource);
        await pages.indexFilePages(album, embedder);
        const search = (textOnly: boolean) =>
          pages.searchFilePages({
            files: [album],
            query: "the map",
            embedder,
            topK: pages.FILE_PAGES_TO_SEND * 2,
            textOnly,
          });
        const all = await search(false);
        assert.ok(
          all.pages.every((page) => !page.text),
          "the twelve wordless pages fill every place of the search",
        );
        const textOnly = await search(true);
        const chosen = await pages.choosePagesToSend(textOnly.pages, { pictureLimit: 0 });
        assert.deepEqual(
          chosen.pages.map((page) => page.page),
          [13],
          "the page with words is found and sent",
        );
      },
    },
    {
      name: "a Knowledge Retrieval model on record as refusing pictures is not sent page pictures again",
      run: async () => {
        const provider = new (class extends BaseLLMProvider {
          requests: ChatMessage[][] = [];
          constructor() {
            super("", "");
          }
          async *chat(input: ChatMessage[], _options: ChatOptions) {
            this.requests.push(input);
            if (input.some((message) => message.images?.length)) {
              throw new LLMHttpError("This model does not support image inputs", { status: 400 });
            }
            yield "No relevant information found.";
          }
        })();
        const config = makeRegressionAgentConfig({
          type: "knowledge-retrieval",
          name: "Knowledge Retrieval",
          connectionId: "conn-text-only",
          settings: { resultType: "context_injection" },
        });
        const context = makeRegressionAgentContext({
          memory: {
            [KNOWLEDGE_PAGE_PICTURES_MEMORY_KEY]: {
              instruction: "Pages.",
              pictures: [{ label: "atlas.pdf, page 3", dataUrl: "data:image/jpeg;base64,AAAA" }],
            },
          },
        });
        await executeAgent(config as never, context, provider, "text-model");
        assert.equal(provider.requests.length, 2, "the first try carries the pictures and is retried without them");
        provider.requests.length = 0;
        await executeAgent(config as never, context, provider, "text-model");
        assert.equal(provider.requests.length, 1, "the refusal on record: one request");
        assert.ok(!provider.requests[0]!.some((message) => message.images?.length), "and it carries no pictures");
      },
    },
    {
      name: "a server that turns pictures down leaves the file to its text",
      run: async () => {
        if (picturesUnavailable()) return;
        refusePictures = true;
        const embedder = await pages.resolveFilePageEmbedder(null as never, {
          ...pictureSource,
          spaceId: "fixture:refuses",
        });
        await pages.indexFilePages(pdf, embedder);
        // The same server once it is known to refuse pictures: its source no longer offers them.
        const refused = await pages.resolveFilePageEmbedder(null as never, {
          ...pictureSource,
          spaceId: "fixture:refuses",
          embedPictures: undefined,
        });
        assert.deepEqual(await pages.filePageStatus(pdf, refused), { state: "ready", pages: 2, pictures: false });
        assert.deepEqual(
          await pages.filePageStatus(pdf, embedder),
          { state: "none" },
          "while pictures may still work, the page without words is missing, so the file goes whole",
        );
        refusePictures = false;
        await pages.indexFilePages(pdf, embedder);
        assert.equal((await pages.filePageStatus(pdf, embedder)).state, "none", "not read again at once");
        const kept = join(sourcesDir, ".pages", "atlas", "index.json");
        writeFileSync(kept, JSON.stringify({ ...JSON.parse(readFileSync(kept, "utf8")), builtAt: 0 }));
        await pages.indexFilePages(pdf, embedder);
        assert.deepEqual(
          await pages.filePageStatus(pdf, embedder),
          { state: "ready", pages: 3, pictures: true },
          "an hour later the pictures are tried again",
        );
      },
    },
    {
      name: "a partial index stays in use while its pictures are tried again, and a failed retry keeps it",
      run: async () => {
        if (picturesUnavailable()) return;
        const ledgerPath = join(sourcesDir, "ledger.pdf");
        writeFileSync(ledgerPath, pdfWithPages(["The harbor docks hold ships.", "A dragon sleeps under the hill."]));
        const ledger = {
          id: "ledger",
          name: "ledger.pdf",
          filename: "ledger.pdf",
          size: 6,
          uploadedAt: notes.uploadedAt,
        };
        let mode: "refuse" | "fail" = "refuse";
        let pictureTries = 0;
        const embedder = await pages.resolveFilePageEmbedder(null as never, {
          ...textSource,
          spaceId: "fixture:partial",
          async embedPictures() {
            pictureTries += 1;
            if (mode === "refuse") return null;
            throw new Error("The server is down");
          },
        });
        await pages.indexFilePages(ledger, embedder);
        assert.deepEqual(await pages.filePageStatus(ledger, embedder), { state: "ready", pages: 2, pictures: false });
        const kept = join(sourcesDir, ".pages", "ledger", "index.json");
        writeFileSync(kept, JSON.stringify({ ...JSON.parse(readFileSync(kept, "utf8")), builtAt: 0 }));
        const settle = async () => {
          for (
            let tries = 0;
            tries < 200 && (await pages.filePageStatus(ledger, embedder)).state === "indexing";
            tries++
          ) {
            await new Promise((resolve) => setTimeout(resolve, 25));
          }
        };

        mode = "fail";
        pictureTries = 0;
        const found = await pages.searchFilePages({ files: [ledger], query: "harbor", embedder });
        assert.equal(found.pages[0]?.fileId, "ledger", "the partial index is still searched while its retry runs");
        assert.deepEqual(found.notReady, []);
        await settle();
        assert.ok(pictureTries > 0, "the pictures were tried again");
        assert.equal(
          (await pages.filePageStatus(ledger, embedder)).state,
          "ready",
          "the failed retry left the index working",
        );

        pictureTries = 0;
        await pages.searchFilePages({ files: [ledger], query: "harbor", embedder });
        await settle();
        assert.equal(pictureTries, 0, "a search shortly after a failed build does not start another");

        // The same file read by a text-only model: the page pictures left on disk are not sent.
        const textOnly = await pages.resolveFilePageEmbedder(null as never, {
          ...textSource,
          spaceId: "fixture:ledger-text",
        });
        await pages.indexFilePages(ledger, textOnly);
        assert.ok(existsSync(join(sourcesDir, ".pages", "ledger", "1.jpg")), "the pictures of this version are kept");
        const textFound = await pages.searchFilePages({ files: [ledger], query: "harbor", embedder: textOnly });
        assert.ok(textFound.pages.length > 0);
        assert.ok(
          textFound.pages.every((page) => page.picturePath === null),
          "a text-only index uses no picture it did not draw",
        );
      },
    },
    {
      name: "a page without words whose picture cannot be embedded keeps no index",
      run: async () => {
        if (picturesUnavailable()) return;
        const embedder = await pages.resolveFilePageEmbedder(null as never, {
          ...pictureSource,
          spaceId: "fixture:wordless-fails",
          async embedPictures(documents: Array<{ picture: string; text?: string }>) {
            return documents.some((document) => !document.text?.trim()) ? null : pictureSource.embedPictures(documents);
          },
        });
        assert.equal(await pages.indexFilePages(pdf, embedder), null);
        assert.deepEqual(await pages.filePageStatus(pdf, embedder), { state: "none" });
      },
    },
    {
      name: "a file deleted while it is read leaves no pages behind",
      run: async () => {
        const gonePath = join(sourcesDir, "gone.md");
        writeFileSync(gonePath, "The baker sings.");
        const gone = { id: "gone", name: "gone.md", filename: "gone.md", size: 3, uploadedAt: notes.uploadedAt };
        const embedder = await pages.resolveFilePageEmbedder(null as never, {
          ...textSource,
          spaceId: "fixture:gone",
          async embed(texts: string[], signal?: AbortSignal, inputType?: string) {
            rmSync(gonePath, { force: true });
            return textSource.embed(texts, signal, inputType);
          },
        });
        assert.equal(await pages.indexFilePages(gone, embedder), null);
        assert.equal(existsSync(join(sourcesDir, ".pages", "gone")), false);
      },
    },
    {
      name: "a scanned PDF and a model that reads only text: the file goes whole",
      run: async () => {
        const scanPath = join(sourcesDir, "scan.pdf");
        writeFileSync(scanPath, pdfWithPages([""]));
        const scan = { id: "scan", name: "scan.pdf", filename: "scan.pdf", size: 4, uploadedAt: notes.uploadedAt };
        const embedder = await pages.resolveFilePageEmbedder(null as never, { ...textSource, spaceId: "fixture:scan" });
        await pages.indexFilePages(scan, embedder);
        assert.deepEqual(await pages.filePageStatus(scan, embedder), { state: "none" });
        const found = await pages.searchFilePages({ files: [scan], query: "the map", embedder });
        assert.deepEqual(
          found.notReady.map((file) => file.id),
          ["scan"],
        );
      },
    },
    {
      name: "a failed embedding keeps no index and fails the search, so files go whole until it recovers",
      run: async () => {
        let failing = true;
        const flaky = {
          ...textSource,
          spaceId: "fixture:flaky",
          async embed(texts: string[], signal?: AbortSignal, inputType?: string) {
            return failing ? null : textSource.embed(texts, signal, inputType);
          },
        };
        const embedder = await pages.resolveFilePageEmbedder(null as never, flaky);
        assert.equal(await pages.indexFilePages(notes, embedder), null, "the build fails instead of saving gaps");
        assert.deepEqual(await pages.filePageStatus(notes, embedder), { state: "none" });
        failing = false;
        await pages.indexFilePages(notes, embedder);
        assert.equal((await pages.filePageStatus(notes, embedder)).state, "ready", "the next try after recovery works");
        failing = true;
        await assert.rejects(
          pages.searchFilePages({ files: [notes], query: "the bakery", embedder }),
          /Could not embed the page search/u,
          "a failed query embedding throws, so the caller sends every file whole",
        );
        const blank = await pages.searchFilePages({ files: [notes], query: "  ", embedder });
        assert.deepEqual(
          blank.notReady.map((file) => file.id),
          ["notes"],
          "nothing to search with sends the files whole",
        );
      },
    },
    {
      name: "deleting a file drops its pages",
      run: async () => {
        assert.ok(existsSync(join(sourcesDir, ".pages", "atlas")));
        await pages.removeFilePages("atlas");
        assert.equal(existsSync(join(sourcesDir, ".pages", "atlas")), false);
      },
    },
  ]);
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log("knowledge-file-pages regression passed");
