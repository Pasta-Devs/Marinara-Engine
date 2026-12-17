// Hosted video providers' requests and clip downloads: the JSON headers each API's calls carry, which clip downloads
// get the provider key, and the errors a failed or non-MP4 download gives. The six providers once had a downloader
// each; they now share one. OpenRouter's content URLs are covered by openrouter-video-polling.regression.ts.
import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";

for (const name of ["GOOGLE_VEO", "XAI", "NANOGPT", "SEEDANCE"]) process.env[`${name}_VIDEO_POLL_INTERVAL_MS`] = "1";
process.env.LOG_LEVEL = "silent";

const KEY = "synthetic-fixture-key";
const CDN = "https://cdn.example";
const MP4 = Buffer.from("000000186674797069736f6d0000020069736f6d6d703432", "hex");
const KEY_HEADERS = ["authorization", "x-api-key", "x-goog-api-key"];

type Sent = { method: string; url: string; headers: Headers };
const sent: Sent[] = [];
let replies = new Map<string, () => Response>();

const originalFetch = globalThis.fetch;
const originalLookup = dns.lookup;
dns.lookup = (async () => [{ address: "8.8.8.8", family: 4 }]) as typeof dns.lookup;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  const method = init?.method ?? "GET";
  sent.push({ method, url, headers: new Headers(init?.headers) });
  return replies.get(`${method} ${url}`)?.() ?? new Response("not found", { status: 404 });
}) as typeof fetch;

const { generateVideo } = await import("../../../packages/server/src/services/video/video-generation.js");

type Provider = {
  name: string;
  service: string;
  baseUrl: string;
  model?: string;
  /** The JSON replies that lead to a finished clip at `clipUrl`, by "METHOD URL". */
  api: (clipUrl: string) => Record<string, unknown>;
  /** The key headers the generation call sends, by lower-case name. */
  startKey: Record<string, string>;
  /** The key headers a clip download sends, for a clip on the API's own origin and on another one. */
  downloadKey: { sameOrigin: Record<string, string>; otherOrigin: Record<string, string> };
};

const bearer = { authorization: `Bearer ${KEY}` };
const providers: Provider[] = [
  {
    name: "Google Veo",
    service: "google_veo",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta",
    api: (clipUrl) => ({
      "POST https://generativelanguage.googleapis.com/v1beta/models/veo-3.1-generate-preview:predictLongRunning": {
        name: "operations/fixture",
      },
      "GET https://generativelanguage.googleapis.com/v1beta/operations/fixture": {
        done: true,
        response: { video: { uri: clipUrl } },
      },
    }),
    startKey: { "x-goog-api-key": KEY },
    downloadKey: { sameOrigin: { "x-goog-api-key": KEY }, otherOrigin: { "x-goog-api-key": KEY } },
  },
  {
    name: "xAI",
    service: "xai",
    baseUrl: "https://api.x.ai/v1",
    api: (clipUrl) => ({
      "POST https://api.x.ai/v1/videos/generations": { request_id: "fixture" },
      "GET https://api.x.ai/v1/videos/fixture": { status: "done", video: { url: clipUrl } },
    }),
    startKey: bearer,
    downloadKey: { sameOrigin: {}, otherOrigin: {} },
  },
  {
    name: "NanoGPT",
    service: "nanogpt",
    baseUrl: "https://nano-gpt.com/api",
    model: "fixture-video-model",
    api: (clipUrl) => ({
      "POST https://nano-gpt.com/api/generate-video": { runId: "fixture" },
      "GET https://nano-gpt.com/api/video/status?requestId=fixture": {
        data: { status: "COMPLETED", output: { video: { url: clipUrl } } },
      },
    }),
    startKey: { "x-api-key": KEY },
    downloadKey: { sameOrigin: {}, otherOrigin: {} },
  },
  {
    name: "Seedance",
    service: "seedance",
    baseUrl: "https://api.seedance2.ai",
    api: (clipUrl) => ({
      "POST https://api.seedance2.ai/v1/videos/generations": { taskId: "fixture" },
      "GET https://api.seedance2.ai/v1/tasks/fixture": { status: "completed", data: { url: clipUrl } },
    }),
    startKey: bearer,
    downloadKey: { sameOrigin: bearer, otherOrigin: {} },
  },
  {
    name: "Atlas Cloud",
    service: "atlas",
    baseUrl: "https://api.atlascloud.ai/api/v1",
    api: (clipUrl) => ({
      "POST https://api.atlascloud.ai/api/v1/model/generateVideo": {
        data: { id: "fixture", status: "completed", outputs: [clipUrl] },
      },
    }),
    startKey: bearer,
    downloadKey: { sameOrigin: bearer, otherOrigin: {} },
  },
];

function serve(provider: Provider, clipUrl: string, clip: () => Response) {
  sent.length = 0;
  replies = new Map(
    Object.entries(provider.api(clipUrl)).map(([route, body]) => [route, () => Response.json(body)] as const),
  );
  replies.set(`GET ${clipUrl}`, clip);
}

function generate(provider: Provider) {
  return generateVideo(provider.service, provider.baseUrl, KEY, provider.service, {
    model: provider.model,
    prompt: "A banner moving in the wind",
    durationSeconds: 5,
    aspectRatio: "16:9",
    resolution: "720p",
  });
}

function keyHeaders(headers: Headers): Record<string, string> {
  return Object.fromEntries(KEY_HEADERS.flatMap((name) => (headers.has(name) ? [[name, headers.get(name)!]] : [])));
}

const cases: RegressionCase[] = [
  {
    name: "each hosted API's calls send JSON with the key in that API's header",
    async run() {
      for (const provider of providers) {
        const clipUrl = `${CDN}/clips/fixture.mp4`;
        serve(provider, clipUrl, () => new Response(MP4));
        assert.equal((await generate(provider)).base64, MP4.toString("base64"), provider.name);
        const calls = sent.filter((request) => request.url !== clipUrl && !request.url.endsWith(".json"));
        assert.ok(calls.length > 0, `${provider.name} made API calls`);
        for (const call of calls) {
          const label = `${provider.name} ${call.method} ${call.url}`;
          assert.deepEqual(keyHeaders(call.headers), provider.startKey, label);
          const sendsJson = call.method === "POST" || provider.service !== "xai";
          // Atlas Cloud's calls carry no Accept header, and xAI's status checks no Content-Type.
          assert.equal(call.headers.get("content-type"), sendsJson ? "application/json" : null, label);
          assert.equal(call.headers.get("accept"), provider.service === "atlas" ? null : "application/json", label);
        }
      }
    },
  },
  {
    name: "a clip download carries the provider key only where it did before",
    async run() {
      for (const provider of providers) {
        for (const [where, origin] of [
          ["sameOrigin", new URL(provider.baseUrl).origin],
          ["otherOrigin", CDN],
        ] as const) {
          const clipUrl = `${origin}/clips/fixture.mp4`;
          serve(provider, clipUrl, () => new Response(MP4));
          assert.equal((await generate(provider)).base64, MP4.toString("base64"), `${provider.name} ${where}`);
          const downloads = sent.filter((request) => request.url === clipUrl);
          assert.equal(downloads.length, 1, `${provider.name} ${where} downloads the clip once`);
          assert.equal(downloads[0]!.headers.get("accept"), "video/mp4,video/*;q=0.9,*/*;q=0.1");
          assert.deepEqual(keyHeaders(downloads[0]!.headers), provider.downloadKey[where], `${provider.name} ${where}`);
        }
      }
    },
  },
  {
    name: "a failed, non-MP4 or plain-HTTP download names the provider and sends nothing unsafe",
    async run() {
      for (const provider of providers) {
        const clipUrl = `${CDN}/clips/fixture.mp4`;
        serve(provider, clipUrl, () => Response.json({ error: { message: "clip expired" } }, { status: 410 }));
        await assert.rejects(generate(provider), {
          message: `Failed to download ${provider.name} video (410): clip expired`,
        });
        serve(provider, clipUrl, () => new Response("not a video"));
        await assert.rejects(generate(provider), { message: `${provider.name} returned a non-MP4 video payload` });
        const plainHttp = "http://cdn.example/clips/fixture.mp4";
        serve(provider, plainHttp, () => new Response(MP4));
        await assert.rejects(generate(provider));
        assert.ok(!sent.some((request) => request.url === plainHttp), `${provider.name} never fetches plain HTTP`);
      }
    },
  },
];

try {
  await runNamedCases(cases);
} finally {
  globalThis.fetch = originalFetch;
  dns.lookup = originalLookup;
}
