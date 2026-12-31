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

type Sent = { method: string; url: string; headers: Headers; body: string };
const sent: Sent[] = [];
let replies = new Map<string, () => Response>();

const originalFetch = globalThis.fetch;
const originalLookup = dns.lookup;
dns.lookup = (async () => [{ address: "8.8.8.8", family: 4 }]) as typeof dns.lookup;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = input instanceof Request ? input.url : String(input);
  const method = init?.method ?? "GET";
  sent.push({ method, url, headers: new Headers(init?.headers), body: String(init?.body ?? "") });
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
    model: "veo-3.1-generate-preview",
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
        const calls = sent.filter(
          (request) => request.url !== clipUrl && !/\.json$|\/video-models\?/.test(request.url),
        );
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
  {
    name: "NanoGPT gets the next size up when its list has not got the chosen one",
    async run() {
      const nanoGpt = providers.find((provider) => provider.service === "nanogpt")!;
      // A path of its own, so the list the cases above failed to read is not the one kept for it.
      const root = "https://nano-gpt.com/listed/api";
      const parameters = (resolution: object) => ({ supported_parameters: { parameters: { resolution } } });
      const list = [
        { id: "kling/v4.5-preview", ...parameters({ enum: ["480p", "1080p"] }) },
        { id: "vidu/q3", ...parameters({ options: [{ value: "540p" }, { value: "720p" }] }) },
        { id: "sizes-in-pixels", ...parameters({ enum: ["1280x720"] }) },
      ];
      for (const [model, chosen, expected] of [
        ["kling/v4.5-preview", "720p", "1080p"],
        ["kling/v4.5-preview", "480p", "480p"],
        ["vidu/q3", "1080p", "720p"],
        ["sizes-in-pixels", "768p", "720p"],
        ["not-listed", "1080p", "1080p"],
      ] as const) {
        serve(nanoGpt, `${CDN}/clip.mp4`, () => new Response(MP4));
        for (const [route, reply] of [...replies])
          replies.set(route.replace("nano-gpt.com/api", "nano-gpt.com/listed/api"), reply);
        replies.set(`GET ${root}/v1/video-models?detailed=true`, () => Response.json({ data: list }));
        await generateVideo("nanogpt", root, KEY, "nanogpt", {
          model,
          prompt: "A banner moving in the wind",
          durationSeconds: 5,
          aspectRatio: "16:9",
          resolution: chosen,
        });
        const start = sent.find((call) => call.method === "POST")!;
        assert.equal((JSON.parse(start.body) as { resolution: string }).resolution, expected, `${model} ${chosen}`);
      }
    },
  },
  {
    name: "Google video starts on Gemini Omni 1.2 Flash with its length and size, and fetches a clip left as a link",
    async run() {
      const google = "https://generativelanguage.googleapis.com/v1beta";
      const video = (fields: object) => ({
        steps: [{ type: "model_output", content: [{ type: "video", mime_type: "video/mp4", ...fields }] }],
      });
      const omni = (service: string, baseUrl: string, request: object = {}) =>
        generateVideo(service, baseUrl, KEY, service, {
          prompt: "A banner moving in the wind",
          durationSeconds: 60,
          aspectRatio: "9:16",
          ...request,
        });
      const states = ["PROCESSING", "ACTIVE", "ACTIVE"];
      replies = new Map<string, () => Response>([
        [
          `POST ${google}/interactions`,
          () => Response.json(video({ uri: "https://other.example/v1beta/files/clip-1:download?alt=media" })),
        ],
        [`GET ${google}/files/clip-1`, () => Response.json({ state: states.shift() })],
        [`GET ${google}/files/clip-1:download?alt=media`, () => new Response(MP4)],
      ]);
      // A connection saved for Veo without a model runs Omni too: Google serves no Veo model any more.
      for (const service of ["gemini_omni", "google_veo"]) {
        sent.length = 0;
        assert.equal((await omni(service, google, { resolution: "1080p" })).base64, MP4.toString("base64"));
        const body = JSON.parse(sent[0]!.body) as { model: string; response_format: object };
        assert.equal(body.model, "gemini-omni-1.2-flash");
        assert.deepEqual(body.response_format, {
          type: "video",
          aspect_ratio: "9:16",
          duration: "15s",
          resolution: "1080p",
          delivery: "uri",
        });
        assert.ok(sent.every((call) => call.url.startsWith(google)));
        assert.ok(sent.every((call) => call.headers.get("x-goog-api-key") === KEY));
      }
      replies = new Map([["GET https://unused", () => new Response()]]);
      const proxy = "https://proxy.example/v1beta";
      replies.set(`POST ${proxy}/interactions`, () => Response.json(video({ data: MP4.toString("base64") })));
      sent.length = 0;
      assert.equal((await omni("gemini_omni", proxy, { durationSeconds: 1 })).base64, MP4.toString("base64"));
      assert.deepEqual((JSON.parse(sent[0]!.body) as { response_format: object }).response_format, {
        type: "video",
        aspect_ratio: "9:16",
        duration: "3s",
        resolution: "720p",
      });
    },
  },
  {
    name: "a Google model that was switched off is named together with the one to choose",
    async run() {
      const gone = () => Response.json({ error: { message: "model is not found" } }, { status: 404 });
      const google = "https://generativelanguage.googleapis.com/v1beta";
      const proxy = "https://proxy.example/v1beta";
      const request = { prompt: "x", durationSeconds: 8, aspectRatio: "16:9" as const };
      for (const [service, model, path] of [
        ["gemini_omni", "gemini-omni-flash-preview", "interactions"],
        ["google_veo", "veo-3.1-fast-generate-preview", "models/veo-3.1-fast-generate-preview:predictLongRunning"],
      ] as const) {
        replies = new Map([
          [`POST ${google}/${path}`, gone],
          [`POST ${proxy}/${path}`, gone],
        ]);
        await assert.rejects(generateVideo(service, google, KEY, service, { ...request, model }), {
          message: `Google switched off ${model}. Open this connection and choose gemini-omni-1.2-flash as its model.`,
        });
        await assert.rejects(generateVideo(service, proxy, KEY, service, { ...request, model }), /404: model is not/);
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
