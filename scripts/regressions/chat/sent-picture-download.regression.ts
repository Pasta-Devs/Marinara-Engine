// Saving a picture from the chat image viewer works for a picture sent in chat, whose address is a data: URL. The
// app's Content-Security-Policy (connect-src 'self' http: https: ws: wss:) makes fetch() of a data: URL fail with
// "Failed to fetch", so the fetch below refuses data: URLs the same way (#10855). Server files still download.
import assert from "node:assert/strict";
import "../fixtures/english-ui.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const saved: Array<{ base64: string; mimeType: string; filename: string }> = [];
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    btoa: (binary: string) => Buffer.from(binary, "binary").toString("base64"),
    MarinaraAndroid: {
      saveFile: (base64: string, mimeType: string, filename: string) => saved.push({ base64, mimeType, filename }),
    },
  },
});
const serverFile = Uint8Array.from([7, 8, 9]);
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith("data:")) throw new TypeError("Failed to fetch");
  if (url.endsWith("/missing.png")) return new Response(null, { status: 404 });
  return new Response(new Blob([serverFile], { type: "image/png" }));
}) as typeof fetch;
const { downloadUrlToDevice, prepareImageSave } = await import("../../../packages/client/src/lib/file-download.js");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

await runNamedCases([
  {
    name: "a picture sent in chat saves from its data: URL",
    run: async () => {
      saved.length = 0;
      await downloadUrlToDevice(`data:image/png;base64,${png.toString("base64")}`, "sent-picture.png");
      assert.deepEqual(saved, [
        { base64: png.toString("base64"), mimeType: "image/png", filename: "sent-picture.png" },
      ]);
    },
  },
  {
    name: "the iPhone share sheet gets a sent picture's file from its data: URL",
    run: async () => {
      const prepared = await prepareImageSave(`data:image/jpeg;base64,${jpeg.toString("base64")}`, "sent.jpg");
      assert.equal(prepared.file.name, "sent.jpg");
      assert.equal(prepared.file.type, "image/jpeg");
      assert.deepEqual(Buffer.from(await prepared.file.arrayBuffer()), jpeg);
    },
  },
  {
    name: "a gallery file still downloads from the server, and a missing one still fails",
    run: async () => {
      saved.length = 0;
      await downloadUrlToDevice("/api/gallery/file/kept.png", "kept.png");
      assert.deepEqual(saved, [
        { base64: Buffer.from(serverFile).toString("base64"), mimeType: "image/png", filename: "kept.png" },
      ]);
      await assert.rejects(
        downloadUrlToDevice("/api/gallery/file/missing.png", "missing.png"),
        /Couldn't download the file \(404\)/u,
      );
    },
  },
]);
