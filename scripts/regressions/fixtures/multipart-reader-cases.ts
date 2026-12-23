// The host router's multipart reader (packages/server/src/host-router/multipart.ts) against @fastify/multipart (#11270),
// as cases for server/host-router.regression.ts. The router reads an upload as it arrives. Each body here goes to the
// same route on both hosts: whole to Fastify, and to the router whole, a byte at a time and cut in two at every place,
// so a boundary is split at each of its bytes. What the route sees must match, and where the two differ on purpose both
// answers are written out. Then what only shows while an upload is on its way: how much of it has been read, and what a
// route sees of a client that leaves.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { Readable } from "node:stream";
import type { RegressionCase } from "./named-cases.js";

// The route is written against Fastify's types loosely: the same code registers on both hosts.
type Any = any;

const LIMIT = 64 * 1024 * 1024;
const BOUNDARY = "----WebKitFormBoundaryAbCdEf0123456789";
const TYPE = `multipart/form-data; boundary=${BOUNDARY}`;
const OPEN = `--${BOUNDARY}\r\n`;
const END = `--${BOUNDARY}--\r\n`;

const part = (headers: string, value: string) => `${OPEN}${headers}\r\n\r\n${value}\r\n`;
const field = (name: string, value: string, more = "") =>
  part(`Content-Disposition: form-data; name="${name}"${more}`, value);
const file = (name: string, filename: string, value: string, type = "application/octet-stream") =>
  part(`Content-Disposition: form-data; name="${name}"; filename="${filename}"\r\nContent-Type: ${type}`, value);
const bytesOf = (body: string | Uint8Array) => (typeof body === "string" ? new Uint8Array(Buffer.from(body)) : body);

/** Text as a line of an answer: its characters, or how many there are when it is long. */
const shown = (text: string) => (text.length > 80 ? `${text.length} characters` : JSON.stringify(text));
const reason = (error: Any): string => error.code ?? error.message;

type Reading = "loop" | "buffer" | "resume" | "file";
type Form = { body: string | Uint8Array; type?: string; read?: Reading; options?: Any };

/** What a route sees of a form, a line for each part it is given, then the `fields` object or what the form failed with. */
async function seenBy(request: Any, read: Reading, options: Any): Promise<string[]> {
  const seen: string[] = [];
  let fields: Any = {};
  const readFile = async (part: Any) => {
    const about = `${shown(part.fieldname)} file ${shown(String(part.filename))} ${part.mimetype} ${part.encoding}`;
    try {
      if (read === "resume") {
        part.file.resume();
        return void seen.push(about);
      }
      const chunks: Uint8Array[] = read === "loop" ? [] : [await part.toBuffer()];
      if (read === "loop") for await (const chunk of part.file) chunks.push(chunk);
      const text = shown(Buffer.concat(chunks).toString("latin1"));
      seen.push(`${about}: ${text}, ${part.file.bytesRead} read${part.file.truncated ? ", truncated" : ""}`);
    } catch (error) {
      seen.push(`${about}: ${reason(error)}`);
      throw error;
    }
  };
  try {
    if (read === "file") {
      const given = await request.file(options);
      if (!given) return ["no file"];
      fields = given.fields;
      await readFile(given);
    } else {
      for await (const part of request.parts(options)) {
        fields = part.fields;
        if (part.type === "file") await readFile(part);
        else {
          const cut = `${part.fieldnameTruncated ? ", name cut" : ""}${part.valueTruncated ? ", cut" : ""}`;
          const value = typeof part.value === "string" ? shown(part.value) : `JSON ${JSON.stringify(part.value)}`;
          seen.push(`${shown(String(part.fieldname))} ${part.mimetype} ${part.encoding}: ${value}${cut}`);
        }
      }
    }
  } catch (error) {
    return [...seen, `failed: ${reason(error)}`];
  }
  // Each name's parts, one letter for each: a field or a file.
  const kinds = (parts: Any) => [parts].flat().map((part: Any) => (part.type === "file" ? "F" : "f"));
  return [...seen, `fields: ${Object.keys(fields).map((name) => `${shown(name)} ${kinds(fields[name]).join("")}`)}`];
}

const headerLines = (count: number) => Array.from({ length: count }, (_, at) => `\r\nX-Header-${at}: v`).join("");
const NEAR_BOUNDARY = `a\nb\r\nc\rd\n--${BOUNDARY}\n\r\n--${BOUNDARY.slice(0, -1)}\r\n-${BOUNDARY}\r\n\r\n--\r`;
const two = field("a", "1") + field("b", "2");
const oneFile = field("a", "1") + file("f", "x", "hello") + field("b", "2") + END;

/** Forms the two hosts must read alike. */
const ALIKE: Record<string, Form> = {
  "fields and a file": { body: oneFile },
  "a file through toBuffer()": { body: oneFile, read: "buffer" },
  "a file drained with resume()": { body: oneFile, read: "resume" },
  "the first file through request.file()": { body: oneFile, read: "file" },
  "request.file() of a form without one": { body: two + END, read: "file" },
  "an empty body": { body: "" },
  "a form with no parts": { body: END },
  "an end with no line break after it": { body: `${field("a", "1")}--${BOUNDARY}--` },
  "an empty file": { body: file("f", "", "") + END },
  "a file of line breaks": { body: file("f", "x", "\r\n\r\n") + END },
  "a preamble and an epilogue": { body: `Before\r\nthe form\r\n${oneFile}after\r\n${OPEN}it` },
  "a file with runs like the boundary": { body: file("f", "x", NEAR_BOUNDARY) + field("b", "2") + END },
  "a one-letter boundary": {
    body: oneFile.replaceAll(BOUNDARY, "x"),
    type: "multipart/form-data; charset=utf-8; boundary=x",
  },
  "a quoted boundary": { body: oneFile, type: `multipart/form-data; boundary="${BOUNDARY}"` },
  "no boundary in the request's type": { body: oneFile, type: "multipart/form-data" },
  "a body that is no form": { body: "just text" },
  "a body cut in a field": { body: `${two}${OPEN}Content-Disposition: form-data; name="c"\r\n\r\npart of i` },
  "a body cut in the headers": { body: `${two}${OPEN}Content-Dispo` },
  "a folded header": { body: part(`Content-Disposition: form-data;\r\n name="a"; \r\n\tfilename="f.txt"`, "1") + END },
  "headers in capitals": {
    body: part(`CONTENT-DISPOSITION: FORM-DATA; NAME="a"; FILENAME="Q.txt"\r\nCONTENT-TYPE: Image/PNG`, "1") + END,
  },
  "a header without spaces or quotes": { body: part("Content-Disposition:form-data;name=a;filename=q.txt", "1") + END },
  "a repeated Content-Disposition": { body: field("a", "1", `\r\nContent-Disposition: form-data; name="b"`) + END },
  "a repeated Content-Type": { body: file("f", "x", "1", "image/png\r\nContent-Type: image/gif") + END },
  "a repeated name in one header": { body: field("a", "1", `; name="b"`) + END },
  "a long header": { body: field("a", "1", `\r\nX-Long: ${"y".repeat(20_000)}`) + END },
  "headers over 80 KiB": { body: field("a", "1", `\r\nX-Long: ${"y".repeat(100_000)}`) + field("b", "2") + END },
  "2,500 headers": { body: field("a", "1", headerLines(2_500)) + END },
  "file names with paths": {
    body:
      ["C:\\\\cards\\\\card.png", "C:\\cards\\card.png", "../../etc/passwd", "..", ".", "dir/", "card\\"]
        .map((name) => file("f", name, "1"))
        .join("") + END,
  },
  "file names with odd characters": {
    body:
      ["日本語 ü.png", 'a \\"b\\".txt', "a%22b.txt", "semi;colon.txt", " space .txt", "a%0D%0Ab", "a=b, c.txt"]
        .map((name) => file("f", name, "1"))
        .join("") + END,
  },
  "field names with odd characters": {
    body: ["a%22b", "日本", 'a \\"b\\"', "a;b=c", ""].map((name) => field(name, "1")).join("") + END,
  },
  "a file name in both spellings": {
    body: field("f", "1", `; filename="plain.txt"; filename*=UTF-8''%e2%82%ac.txt`) + END,
  },
  "a file name before the name": { body: part(`Content-Disposition: form-data; filename="x"; name="f"`, "1") + END },
  "text that is not UTF-8": {
    body: Buffer.concat([
      Buffer.from(`${field("a", "").slice(0, -2)}`),
      Buffer.from([0xff, 0x41]),
      Buffer.from(`\r\n${END}`),
    ]),
  },
  "a byte order mark": { body: field("a", "\uFEFFhi") + END },
  "a type with parameters": { body: file("f", "x", "1", "text/plain; charset=utf-8") + END },
  "a file without a type": { body: field("f", "1", `; filename="x"`) + END },
  "a transfer encoding, which nobody decodes": {
    body: file("f", "x", "aGVsbG8=", "text/plain\r\nContent-Transfer-Encoding: BASE64") + END,
  },
  "a repeated name": { body: field("a", "1") + field("a", "2") + file("a", "x", "3") + field("a", "4") + END },
  "a file over fileSize": { body: oneFile, options: { limits: { fileSize: 4 } } },
  "a file over fileSize, through toBuffer()": { body: oneFile, read: "buffer", options: { limits: { fileSize: 4 } } },
  "a file over fileSize, through request.file()": { body: oneFile, read: "file", options: { limits: { fileSize: 4 } } },
  "a file over fileSize without throwFileSizeLimit": {
    body: oneFile,
    options: { limits: { fileSize: 4 }, throwFileSizeLimit: false },
  },
  "toBuffer() over fileSize without throwFileSizeLimit": {
    body: oneFile,
    read: "buffer",
    options: { limits: { fileSize: 4 }, throwFileSizeLimit: false },
  },
  "a file of exactly fileSize": { body: oneFile, options: { limits: { fileSize: 5 } } },
  "more files than files": { body: oneFile + END, options: { limits: { files: 0 } } },
  "more fields than fields": { body: two + END, options: { limits: { fields: 1 } } },
  "more parts than parts": { body: two + END, options: { limits: { parts: 1 } } },
  "more fields than fields after a file": { body: oneFile, options: { limits: { fields: 1 } } },
  "more fields than fields after request.file()'s": {
    body: oneFile,
    read: "file",
    options: { limits: { fields: 1 } },
  },
  "a field over fieldSize": {
    body: field("a", "123") + field("b", "1234") + END,
    options: { limits: { fieldSize: 3 } },
  },
  "more headers than headerPairs": { body: oneFile, options: { limits: { headerPairs: 1 } } },
};

const NO_NAME = "failed: A multipart part has no form-data name";
const BAD_HEADER = "failed: A multipart part has a header that cannot be read";
const BAD_BOUNDARY = "Unexpected data after a multipart boundary";
const CUT = "Unexpected end of multipart data";
const ONLY_A = ['"a" text/plain 7bit: "1"', 'fields: "a" f'];
const ONLY_B = ['"b" text/plain 7bit: "2"', 'fields: "b" f'];
const A_AND_B = ['"a" text/plain 7bit: "1"', '"b" text/plain 7bit: "2"', 'fields: "a" f,"b" f'];
const FILE_CUT = '"f" file "x" application/octet-stream 7bit: ';

/** A form cut in the field that follows its file. */
const cutAfterFile = `${oneFile.slice(0, oneFile.indexOf('"b"'))}"b"\r\n\r\npart of i`;

/** Forms the two hosts read otherwise, with what the route sees on each. */
const APART: Record<string, Form & { fastify: string[] | "no answer"; router: string[] }> = {
  "a body cut in a file": {
    body: `${field("a", "1")}${file("f", "x", "part of i").slice(0, -2)}`,
    fastify: [ONLY_A[0]!, `${FILE_CUT}ERR_STREAM_PREMATURE_CLOSE`, "failed: ERR_STREAM_PREMATURE_CLOSE"],
    router: [ONLY_A[0]!, `${FILE_CUT}${CUT}`, `failed: ${CUT}`],
  },
  "a body cut after a file": {
    body: `${field("a", "1")}${file("f", "x", "hello")}`,
    fastify: [ONLY_A[0]!, `${FILE_CUT}ERR_STREAM_PREMATURE_CLOSE`, "failed: ERR_STREAM_PREMATURE_CLOSE"],
    router: [ONLY_A[0]!, `${FILE_CUT}${CUT}`, `failed: ${CUT}`],
  },
  "a body cut in a field after a file": {
    body: cutAfterFile,
    fastify: [ONLY_A[0]!, `${FILE_CUT}ERR_STREAM_PREMATURE_CLOSE`, "failed: ERR_STREAM_PREMATURE_CLOSE"],
    router: [ONLY_A[0]!, `${FILE_CUT}${CUT}`, `failed: ${CUT}`],
  },
  "a body cut in a field after request.file()'s": {
    body: cutAfterFile,
    read: "file",
    fastify: [`${FILE_CUT}ERR_STREAM_PREMATURE_CLOSE`, "failed: ERR_STREAM_PREMATURE_CLOSE"],
    router: [`${FILE_CUT}${CUT}`, `failed: ${CUT}`],
  },
  "a header without a colon after a file": {
    body: file("f", "x", "1") + field("b", "2", "\r\nnonsense") + END,
    fastify: [`${FILE_CUT}"1", 1 read`, ONLY_B[0]!, 'fields: "f" F,"b" f'],
    router: [`${FILE_CUT}${BAD_HEADER.slice("failed: ".length)}`, BAD_HEADER],
  },
  "bare line feeds": {
    body: oneFile.replaceAll("\r\n", "\n"),
    fastify: [`failed: ${CUT}`],
    router: [`failed: ${BAD_BOUNDARY}`],
  },
  "a bare line feed in the headers": {
    body: field("a", "1", "\nX-Y: z") + field("b", "2") + END,
    fastify: ONLY_B,
    router: [BAD_HEADER],
  },
  "a header without a colon": {
    body: field("a", "1", "\r\nnonsense") + field("b", "2") + END,
    fastify: A_AND_B,
    router: [BAD_HEADER],
  },
  "a first header without a colon": {
    body: part('nonsense\r\nContent-Disposition: form-data; name="a"', "1") + field("b", "2") + END,
    fastify: ONLY_B,
    router: [BAD_HEADER],
  },
  "a part without a Content-Disposition": {
    body: part("Content-Type: text/plain", "1") + field("b", "2") + END,
    fastify: ONLY_B,
    router: [NO_NAME],
  },
  "a part without headers": {
    body: `${OPEN}\r\n1\r\n${field("b", "2")}${END}`,
    fastify: ONLY_B,
    router: [NO_NAME],
  },
  "a part without a name": {
    body: part("Content-Disposition: form-data", "1") + field("b", "2") + END,
    fastify: ['"undefined" text/plain 7bit: "1"', ONLY_B[0]!, 'fields: "undefined" f,"b" f'],
    router: [NO_NAME],
  },
  "a part that is no form-data": {
    body: part('Content-Disposition: attachment; name="a"', "1") + field("b", "2") + END,
    fastify: ONLY_B,
    router: [NO_NAME],
  },
  "a single dash after a boundary": {
    body: `${field("a", "1")}--${BOUNDARY}-\r\n${field("b", "2")}${END}`,
    fastify: ONLY_A,
    router: [`failed: ${BAD_BOUNDARY}`],
  },
  // A sender picks a boundary its files don't hold. @fastify/busboy never ends this form, so it is not asked here.
  "a file with the whole boundary in it": {
    body: file("f", "x", `aa\r\n--${BOUNDARY}zz\r\nmore`) + field("b", "2") + END,
    fastify: "no answer",
    router: [`${FILE_CUT}${BAD_BOUNDARY}`, `failed: ${BAD_BOUNDARY}`],
  },
  "spaces after a boundary": {
    body: `--${BOUNDARY} \t\r\n${field("a", "1").slice(OPEN.length)}${field("b", "2")}${END}`,
    fastify: ONLY_B,
    router: A_AND_B,
  },
  "a Content-Disposition after 2,000 headers": {
    body: part(`X-First: v${headerLines(2_000)}\r\nContent-Disposition: form-data; name="a"`, "1") + END,
    fastify: ["fields: "],
    router: ONLY_A,
  },
  // RFC 7578 forbids filename* in a form, and no browser sends it.
  "a file name only as filename*": {
    body: field("a", "1", "; filename*=UTF-8''%e2%82%ac.txt") + END,
    fastify: ['"a" file "€.txt" text/plain 7bit: "1", 1 read', 'fields: "a" F'],
    router: ONLY_A,
  },
  "a JSON field": {
    body: field("a", '{"x":1}', "\r\nContent-Type: application/json") + END,
    fastify: ['"a" application/json 7bit: JSON {"x":1}', ONLY_A[1]!],
    router: [`"a" text/plain 7bit: ${JSON.stringify('{"x":1}')}`, ONLY_A[1]!],
  },
  "a field in another charset": {
    body: Buffer.concat([
      Buffer.from(field("a", "", "\r\nContent-Type: text/plain; charset=latin1").slice(0, -2)),
      Buffer.from([0xe9]),
      Buffer.from(`\r\n${END}`),
    ]),
    fastify: ['"a" text/plain 7bit: "é"', ONLY_A[1]!],
    router: ['"a" text/plain 7bit: "\uFFFD"', ONLY_A[1]!],
  },
  "bytes without a file name": {
    body: field("a", "1", "\r\nContent-Type: application/octet-stream") + END,
    fastify: ['"a" file "undefined" application/octet-stream 7bit: "1", 1 read', 'fields: "a" F'],
    router: ONLY_A,
  },
  "a Content-Type that is none": {
    body: file("f", "x", "1", "nonsense") + END,
    fastify: ['"f" file "x" nonsense 7bit: "1", 1 read', 'fields: "f" F'],
    router: ['"f" file "x" text/plain 7bit: "1", 1 read', 'fields: "f" F'],
  },
  "a name every object has": {
    body: field("__proto__", "1") + field("b", "2") + END,
    fastify: [ONLY_B[0]!, "failed: FST_PROTO_VIOLATION"],
    router: ["failed: FST_PROTO_VIOLATION"],
  },
  "a field name over fieldNameSize": {
    body: field("abcd", "1") + END,
    options: { limits: { fieldNameSize: 1 } },
    fastify: ['"abcd" text/plain 7bit: "1"', 'fields: "abcd" f'],
    router: ['"a" text/plain 7bit: "1", name cut', ONLY_A[1]!],
  },
  "a second file, before the route reaches it": {
    body: file("f", "x", "1") + file("g", "y", "2") + END,
    read: "file",
    fastify: [`${FILE_CUT}"1", 1 read`, 'fields: "f" F,"g" F'],
    router: [`${FILE_CUT}"1", 1 read`, 'fields: "f" F'],
  },
};

/** A body given a piece at a time, each when it is asked for, that counts how many were given; `open` never ends it. */
function arriving(pieces: Uint8Array[], open = false) {
  const source = { given: 0, cancelled: false, stream: undefined as unknown as ReadableStream<Uint8Array> };
  source.stream = new ReadableStream(
    {
      pull(controller) {
        if (source.given < pieces.length) controller.enqueue(pieces[source.given++]!);
        else if (!open) controller.close();
      },
      cancel: () => void (source.cancelled = true),
    },
    { highWaterMark: 0 },
  );
  return source;
}

const post = (url: string, body: ReadableStream<Uint8Array>, signal?: AbortSignal) =>
  new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": TYPE },
    body,
    signal,
    duplex: "half",
  } as RequestInit);

/** Waits as long as the router would need to read on by itself, if it did. */
const turns = async () => {
  for (let turn = 0; turn < 20; turn += 1) await new Promise((resolve) => setImmediate(resolve));
};
const text = (value: string) => new Uint8Array(Buffer.from(value));
/** A form with one file in ten pieces of a letter each, and what goes before and after it in a piece of its own. */
const [fileHead, fileEnd] = file("f", "x", "|").split("|") as [string, string];
const letters = Array.from("abcdefghij", text);

/** The cases, and close() for the hosts they run on. */
export async function multipartReaderCases({ Fastify, multipart, HostRouter }: Record<string, Any>) {
  const fastify = Fastify({ bodyLimit: LIMIT });
  const router = new HostRouter({ bodyLimit: LIMIT, multipartLimits: { fileSize: LIMIT } });
  await fastify.register(multipart, { limits: { fileSize: LIMIT } });
  /** What the routes below do while a test watches them, by the test's name for the request. */
  const watched = new Map<string, (request: Any) => Promise<unknown>>();
  for (const host of [fastify, router]) {
    host.post("/form", (request: Any) =>
      seenBy(request, request.query.read, request.query.options ? JSON.parse(request.query.options) : undefined),
    );
    host.post("/watched/:name", (request: Any) => watched.get(request.params.name)!(request));
    await host.ready();
  }

  const asked = (form: Form) => ({
    method: "POST",
    url:
      `/form?read=${form.read ?? "loop"}` +
      (form.options ? `&options=${encodeURIComponent(JSON.stringify(form.options))}` : ""),
    headers: { "content-type": form.type ?? TYPE },
  });
  async function fromFastify(form: Form): Promise<string[]> {
    return (await fastify.inject({ ...asked(form), payload: Buffer.from(bytesOf(form.body)) })).json();
  }
  async function fromRouter(form: Form, pieces: Uint8Array[]): Promise<string[]> {
    const arriving = pieces.values();
    const payload = new ReadableStream<Uint8Array>({
      pull(controller) {
        const next = arriving.next();
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      },
    });
    return (await router.inject({ ...asked(form), payload })).json();
  }

  /** The router's answer to a form, which must be the same however the body is cut into pieces. */
  async function routerAnswer(form: Form): Promise<string[]> {
    const body = bytesOf(form.body);
    const whole = await fromRouter(form, [body]);
    const bytes = Array.from(body, (_, at) => body.subarray(at, at + 1));
    assert.deepEqual(await fromRouter(form, bytes), whole, "a byte at a time");
    // A long body is cut at 2,000 places, a short one at every place.
    for (let at = 1; at < body.length; at += Math.ceil(body.length / 2000)) {
      const cut = [body.subarray(0, at), body.subarray(at)];
      assert.deepEqual(await fromRouter(form, cut), whole, `cut at byte ${at} of ${body.length}`);
    }
    return whole;
  }

  const cases: RegressionCase[] = [
    {
      name: "forms read alike, however they are cut",
      run: async () => {
        for (const [name, form] of Object.entries(ALIKE)) {
          assert.deepEqual(await routerAnswer(form), await fromFastify(form), name);
        }
      },
    },
    {
      name: "forms read otherwise answer as written here",
      run: async () => {
        for (const [name, form] of Object.entries(APART)) {
          assert.deepEqual(await routerAnswer(form), form.router, `${name}, on the router`);
          if (form.fastify !== "no answer")
            assert.deepEqual(await fromFastify(form), form.fastify, `${name}, on Fastify`);
        }
      },
    },
    {
      name: "a large file full of near boundaries arrives whole, in pieces of any size",
      run: async () => {
        // The same numbers each time (a linear congruential generator), so a failure can be run again.
        let state = 11270;
        const below = (limit: number) => {
          state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
          return (state >>> 8) % limit;
        };
        const delimiter = Buffer.from(`\r\n--${BOUNDARY}`);
        const chunks: Buffer[] = [];
        for (let size = 0; size < 2 * 1024 * 1024; size += chunks.at(-1)!.length) {
          const start = delimiter.subarray(0, below(delimiter.length));
          chunks.push(Buffer.concat([start, Buffer.from(Array.from({ length: below(200) }, () => below(256)))]));
        }
        const large = Buffer.concat(chunks);
        assert.equal(large.includes(delimiter), false);
        const seen: string[] = [];
        const digest = async (request: Any) => {
          const hash = createHash("sha256");
          const { file } = await request.file();
          for await (const chunk of file) hash.update(chunk);
          seen.push(`${file.bytesRead} ${hash.digest("hex")}`);
          return {};
        };
        watched.set("digest", digest);
        const body = Buffer.concat([Buffer.from(fileHead), large, Buffer.from(`${fileEnd}${END}`)]);
        const pieces: Uint8Array[] = [];
        for (let at = 0; at < body.length;) {
          const size = 1 + below([3, 100, 70_000][below(3)]!);
          pieces.push(new Uint8Array(body.subarray(at, at + size)));
          at += size;
        }
        const headers = { "content-type": TYPE };
        await fastify.inject({ method: "POST", url: "/watched/digest", headers, payload: Readable.from(pieces) });
        await router.inject({ method: "POST", url: "/watched/digest", headers, payload: ReadableStream.from(pieces) });
        const expected = `${large.length} ${createHash("sha256").update(large).digest("hex")}`;
        assert.deepEqual(seen, [expected, expected]);
      },
    },
    {
      name: "no more of an upload is read than the route has taken",
      run: async () => {
        const pieces = [text(fileHead), ...letters, text(fileEnd + field("b", "2")), text(file("g", "y", "2") + END)];
        const source = arriving(pieces);
        const steps: Array<[string, number]> = [];
        const step = async (name: string) => {
          await turns();
          steps.push([name, source.given]);
        };
        watched.set("slow", async (request) => {
          const parts = request.parts();
          const { value: first } = await parts.next();
          await step("the file is handed out");
          for await (const chunk of first.file) {
            await step(`read ${chunk.toString()}`);
            if (String(chunk) === "c") break;
          }
          const { value: field } = await parts.next();
          await step(`the rest is passed over: ${field.fieldname}`);
          const { value: second } = await parts.next();
          await step(`the next file: ${second.fieldname}`);
          return {};
        });
        assert.equal((await router.handle(post("/watched/slow", source.stream))).status, 200);
        await step("the route answered");
        assert.deepEqual(steps, [
          ["the file is handed out", 1],
          ["read a", 2],
          ["read b", 3],
          ["read c", 4],
          ["the rest is passed over: b", 13],
          ["the next file: g", 13],
          ["the route answered", 13],
        ]);
      },
    },
    {
      name: "the fields after a file are there once it is read",
      run: async () => {
        // As the profile import and the card import read them, whichever piece they arrive in.
        const seen: string[] = [];
        watched.set("fields after", async (request) => {
          const given = await request.file();
          seen.push(Object.keys(given.fields).join());
          await given.toBuffer();
          seen.push(Object.keys(given.fields).join(), given.fields.b.value);
          return {};
        });
        const pieces = [
          text(field("a", "1") + fileHead),
          ...letters,
          ...Array.from(fileEnd + field("b", "2") + END, text),
        ];
        assert.equal((await router.handle(post("/watched/fields after", arriving(pieces).stream))).status, 200);
        assert.deepEqual(seen, ["a,f", "a,f,b", "2"]);
      },
    },
    {
      name: "a file the route has gone past, or closed, is never taken for a whole one",
      run: async () => {
        const seen: string[] = [];
        // The first file's 12 pieces, with the second's head in the last, then the second's ten letters and the end.
        const source = arriving([
          text(fileHead),
          ...letters,
          text(fileEnd + fileHead),
          ...letters,
          text(fileEnd + END),
        ]);
        const read = async (file: Any) => {
          try {
            let size = 0;
            for await (const chunk of file) {
              size += chunk.length;
              if (size === 2) file.destroy();
            }
            seen.push(`read ${size}`);
          } catch (error) {
            seen.push(`${(error as Error).message}, after ${source.given} pieces of the body`);
          }
        };
        watched.set("late", async (request) => {
          const files: Any[] = [];
          for await (const part of request.parts()) {
            files.push(part.file);
            if (files.length === 2) await read(part.file);
          }
          await read(files[0]);
          return {};
        });
        assert.equal((await router.handle(post("/watched/late", source.stream))).status, 200);
        assert.deepEqual(seen, [
          "Premature close, after 14 pieces of the body",
          "A multipart file must be read before the next part is asked for, after 23 pieces of the body",
        ]);
      },
    },
    {
      name: "a client that leaves in the middle of a file fails its reading",
      run: async () => {
        /** The next upload is read to its end: tells when a file's first bytes came, or it was left unread, and the end. */
        const watch = (skipFile = false) => {
          let begun = () => {};
          const reading = new Promise<void>((resolve) => (begun = resolve));
          const ended = new Promise<string[]>((resolve) => {
            watched.set("leave", async (request) => {
              const seen: string[] = [];
              try {
                for await (const part of request.parts()) {
                  seen.push(part.fieldname);
                  if (part.type === "field") continue;
                  begun();
                  if (skipFile) continue;
                  for await (const chunk of part.file) seen.push(String(chunk));
                }
                seen.push("whole");
              } catch (error) {
                seen.push(`failed: ${reason(error)}`);
              }
              resolve(seen);
              return {};
            });
          });
          return { reading, ended };
        };
        const begun = `${field("a", "1")}${fileHead}abc`;
        const LEFT = "failed: ECONNRESET";

        await fastify.listen({ host: "127.0.0.1", port: 0 });
        const { port } = fastify.server.address() as AddressInfo;
        const onFastify = watch();
        const upload = http.request({
          port,
          method: "POST",
          path: "/watched/leave",
          headers: { "content-type": TYPE },
        });
        upload.on("error", () => {});
        upload.write(begun);
        await onFastify.reading;
        upload.destroy();
        const seen = await onFastify.ended;
        // The bytes sent just before the client left may or may not reach the route.
        assert.deepEqual([...seen.slice(0, 2), seen.at(-1)], ["a", "f", "failed: ERR_STREAM_PREMATURE_CLOSE"]);

        const leavings: Array<[sent: string, skipFile: boolean, seen: string[]]> = [
          [begun, false, ["a", "f", "abc", LEFT]],
          [begun, true, ["a", "f", LEFT]],
          // The file came whole, and the client left in the field after it, or after the form and before the body's end.
          [cutAfterFile, false, ["a", "f", "hello", LEFT]],
          [oneFile, false, ["a", "f", "hello", LEFT]],
        ];
        for (const [sent, skipFile, expected] of leavings) {
          const onRouter = watch(skipFile);
          const leaving = new AbortController();
          const source = arriving([text(sent)], true);
          const answer = router.handle(post("/watched/leave", source.stream, leaving.signal));
          await onRouter.reading;
          await turns();
          leaving.abort();
          await assert.rejects(answer, { name: "AbortError" });
          assert.deepEqual(await onRouter.ended, expected);
          assert.ok(source.cancelled, "the upload is told that nobody reads it");
        }

        // An upload that breaks off with a reason, as the core's page ends one that is too large.
        const broken = watch();
        const pieces = [text(begun)].values();
        const breaking = new ReadableStream<Uint8Array>({
          pull(controller) {
            const next = pieces.next();
            if (next.done) controller.error(new Error("The upload broke off"));
            else controller.enqueue(next.value);
          },
        });
        assert.equal((await router.handle(post("/watched/leave", breaking))).status, 200);
        const read = await broken.ended;
        assert.deepEqual([...read.slice(0, 2), read.at(-1)], ["a", "f", "failed: The upload broke off"]);
      },
    },
  ];
  return { cases, close: () => Promise.all([fastify.close(), router.close()]) };
}
