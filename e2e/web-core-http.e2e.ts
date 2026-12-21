// The phone build's outbound HTTP in a real browser engine (#11270): the core's request reaches the app with the body
// the caller gave, as bytes with its type, and with the headers the core set, Cookie and Accept-Encoding included,
// which a page's own Request drops. The core is built for a phone through the switch; a fake app stands in for the
// native HTTP. Nothing leaves the browser: the page's origin is answered by Playwright and the app never connects.
import { expect, test } from "@playwright/test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const root = fileURLToPath(new URL("..", import.meta.url));
const APP_ORIGIN = "https://phone-app.test";
let core = "";

type Bundler = (
  options: Record<string, unknown>,
  context: { root: string; mode: "build" | "probe" },
) => Promise<{ result: { outputFiles: Array<{ text: string }> } }>;

test.beforeAll(async () => {
  // A computed path, so the type check does not look for the script's types.
  const switchPath = pathToFileURL(`${root}scripts/web-core-switch.mjs`).href;
  const { bundleWithSwitch } = (await import(switchPath)) as { bundleWithSwitch: Bundler };
  const handOver = {
    name: "host-hand-over",
    setup(build: {
      onResolve: (options: object, run: () => object) => void;
      onLoad: (options: object, run: () => object) => void;
    }) {
      build.onResolve({ filter: /^host-hand-over$/ }, () => ({ path: "host-hand-over", namespace: "host-hand-over" }));
      // What the app does before the core loads: its settings, then its HTTP (here the page's fake app).
      build.onLoad({ filter: /.*/, namespace: "host-hand-over" }, () => ({
        contents: [
          'import { provideHostSettings } from "./packages/server/src/platform-web/host-settings.ts";',
          'import { provideHostHttp } from "./packages/server/src/platform-web/host-http.ts";',
          'provideHostSettings({ LOG_LEVEL: "silent" });',
          "provideHostHttp(globalThis.fakeApp);",
        ].join("\n"),
        resolveDir: root,
        loader: "js",
      }));
    },
  };
  const { result } = await bundleWithSwitch(
    {
      stdin: {
        contents: [
          'import "host-hand-over";',
          'import { safeFetch } from "./packages/server/src/platform/http-client.ts";',
          'import { hostFetch } from "./packages/server/src/platform-web/host-http.ts";',
          "globalThis.phoneCore = { safeFetch, hostFetch };",
        ].join("\n"),
        resolveDir: root,
        sourcefile: "phone-core.ts",
        loader: "ts",
      },
      bundle: true,
      write: false,
      format: "esm",
      platform: "browser",
      logLevel: "silent",
      plugins: [handOver],
    },
    { root, mode: "probe" },
  );
  // The storage modules without a web version yet stay out of the page; nothing here reaches them.
  core = result.outputFiles[0]!.text.replace(
    /import\s*\{([^}]*)\}\s*from\s*"platform:([^"]+)";/gu,
    (_whole, names: string, module: string) =>
      names
        .split(",")
        .map((name) => name.trim())
        .filter(Boolean)
        .map((name) => name.split(/\s+as\s+/u).pop()!)
        .map(
          (name) => `const ${name} = () => { throw new Error(${JSON.stringify(`${module} is not in this page`)}); };`,
        )
        .join("\n"),
  );
  expect(core).not.toContain('"platform:');
});

const PAGE = `<!doctype html><meta charset="utf-8"><title>phone core</title>
<script>
  // The fake app: one address per name, and every request recorded as the app got it.
  window.appRequests = [];
  window.fakeApp = {
    async resolve(name) {
      return name === "provider.test" ? [{ address: "93.184.216.34", family: 4 }] : [];
    },
    async request(request) {
      window.appRequests.push({
        url: request.url,
        method: request.method,
        headers: request.headers,
        body: request.body ? Array.from(request.body) : null,
        connectTo: request.connectTo,
      });
      const body = window.appAnswer ?? new TextEncoder().encode('{"ok":true}');
      return {
        status: 200,
        headers: [["content-type", "application/json"]],
        reachedAddress: request.connectTo,
        body: new ReadableStream({ start(controller) { controller.enqueue(body); controller.close(); } }),
      };
    },
  };
</script>
<script type="module" src="/phone-core.js"></script>`;

test.beforeEach(async ({ page }) => {
  await page.route(`${APP_ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/phone-core.js") return route.fulfill({ contentType: "text/javascript", body: core });
    return route.fulfill({ contentType: "text/html", body: PAGE });
  });
  await page.goto(`${APP_ORIGIN}/`);
  await page.waitForFunction(() => "phoneCore" in window);
});

type PhonePage = {
  phoneCore: {
    safeFetch: (url: string, options?: Record<string, unknown>) => Promise<Response>;
    hostFetch: typeof fetch;
  };
  appRequests: Array<{
    url: string;
    method: string;
    headers: Array<[string, string]>;
    body: number[] | null;
    connectTo: string | null;
  }>;
  appAnswer?: Uint8Array;
};

test("each kind of body reaches the app as its bytes, with its type", async ({ page }) => {
  const sent = await page.evaluate(async () => {
    const phone = window as unknown as PhonePage;
    const file = new File(["file text"], "notes.txt", { type: "text/plain" });
    const form = new FormData();
    form.append("field", "value");
    form.append("upload", file);
    const bodies: Array<[string, BodyInit]> = [
      ["string", "héllo wörld"],
      ["bytes", new Uint8Array([0, 1, 2, 254, 255])],
      ["search parameters", new URLSearchParams({ a: "1", b: "two words" })],
      ["form data with a file", form],
      ["blob", new Blob(['{"x":1}'], { type: "application/json" })],
    ];
    const seen: Record<string, { type: string | null; bytes: number[]; form?: Record<string, string> }> = {};
    for (const [kind, body] of bodies) {
      phone.appRequests.length = 0;
      await (await phone.phoneCore.safeFetch("https://provider.test/v1/upload", { method: "POST", body })).text();
      const request = phone.appRequests[0]!;
      const type = new Map(request.headers).get("content-type") ?? null;
      seen[kind] = { type, bytes: request.body ?? [] };
      if (kind === "form data with a file") {
        // Read back the bytes the app got with the type it got: the form must come out as it went in.
        const parsed = await new Response(new Uint8Array(request.body ?? []), {
          headers: { "content-type": type ?? "" },
        }).formData();
        const upload = parsed.get("upload") as File;
        seen[kind].form = {
          field: String(parsed.get("field")),
          name: upload.name,
          type: upload.type,
          text: await upload.text(),
        };
      }
    }
    return seen;
  });

  const utf8 = (text: string) => [...Buffer.from(text)];
  expect(sent.string).toEqual({ type: "text/plain;charset=UTF-8", bytes: utf8("héllo wörld") });
  expect(sent.bytes).toEqual({ type: null, bytes: [0, 1, 2, 254, 255] });
  expect(sent["search parameters"]).toEqual({
    type: "application/x-www-form-urlencoded;charset=UTF-8",
    bytes: utf8("a=1&b=two+words"),
  });
  expect(sent.blob).toEqual({ type: "application/json", bytes: utf8('{"x":1}') });
  const form = sent["form data with a file"]!;
  expect(form.type).toMatch(/^multipart\/form-data; ?boundary=/u);
  expect(form.form).toEqual({ field: "value", name: "notes.txt", type: "text/plain", text: "file text" });
});

test("the headers the core sets reach the app, though a page's own Request drops some of them", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const phone = window as unknown as PhonePage;
    const headers = {
      Cookie: "session=abc",
      "Accept-Encoding": "identity",
      "User-Agent": "Marinara-Engine/test",
      Authorization: "Bearer key",
      "Content-Type": "application/json",
    };
    const reached: Array<Record<string, string>> = [];
    for (const send of [
      () => phone.phoneCore.safeFetch("https://provider.test/v1/chat", { method: "POST", headers, body: "{}" }),
      () => phone.phoneCore.hostFetch("https://provider.test/v1/chat", { method: "POST", headers, body: "{}" }),
    ]) {
      phone.appRequests.length = 0;
      await (await send()).text();
      reached.push(Object.fromEntries(phone.appRequests[0]!.headers));
    }
    // The page's own Request, for comparison.
    const own = new Request("https://provider.test/v1/chat", { method: "POST", headers, body: "{}" });
    return { reached, connectTo: phone.appRequests[0]!.connectTo, own: { cookie: own.headers.get("cookie") } };
  });

  for (const sent of result.reached) {
    expect(sent).toMatchObject({
      cookie: "session=abc",
      "accept-encoding": "identity",
      "user-agent": "Marinara-Engine/test",
      authorization: "Bearer key",
      "content-type": "application/json",
    });
  }
  // The core's own fetch has no checked address; the browser's Request would have dropped the cookie.
  expect(result.connectTo).toBeNull();
  expect(result.own.cookie).toBeNull();
});

test("safeFetch connects to the checked address and decodes a gzip body with the zlib stand-in", async ({ page }) => {
  const json = '{"text":"a reply compressed by a server that was asked for none"}';
  const result = await page.evaluate(
    async (gzipped) => {
      const phone = window as unknown as PhonePage;
      phone.appRequests.length = 0;
      phone.appAnswer = new Uint8Array(gzipped);
      const response = await phone.phoneCore.safeFetch("https://provider.test/v1/models", {
        decodeCompressedResponse: true,
      });
      const text = await response.text();
      phone.appAnswer = undefined;
      return { text, connectTo: phone.appRequests[0]!.connectTo };
    },
    [...gzipSync(json)],
  );
  expect(result).toEqual({ text: json, connectTo: "93.184.216.34" });
});
