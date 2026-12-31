// Hosted video providers' requests and clip downloads: the JSON headers each API's calls carry, which clip downloads
// get the provider key, and the errors a failed or non-MP4 download gives. The providers once had a downloader
// each; they now share one. OpenRouter's content URLs are covered by openrouter-video-polling.regression.ts. Kling's
// request bodies, limits and errors are here too.
import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";

for (const name of ["GOOGLE_VEO", "XAI", "NANOGPT", "SEEDANCE", "KLING"])
  process.env[`${name}_VIDEO_POLL_INTERVAL_MS`] = "1";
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
const { resolveGameVideoRuntime } = await import("../../../packages/server/src/services/video/game-video-runtime.js");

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
    name: "Kling",
    service: "kling",
    baseUrl: "https://api-singapore.klingai.com",
    api: (clipUrl) => ({
      "POST https://api-singapore.klingai.com/text-to-video/kling-4.5-preview": {
        code: 0,
        data: { id: "fixture", status: "submitted" },
      },
      "GET https://api-singapore.klingai.com/tasks?task_ids=fixture": {
        code: 0,
        data: [{ id: "fixture", status: "succeeded", outputs: [{ type: "video", url: clipUrl }] }],
      },
    }),
    startKey: bearer,
    downloadKey: { sameOrigin: {}, otherOrigin: {} },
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

const KLING = "https://api-singapore.klingai.com";
const klingRequest = { prompt: "A banner moving in the wind", durationSeconds: 5, aspectRatio: "9:16" as const };
const picture = (text: string) => ({ base64: Buffer.from(text).toString("base64"), mimeType: "image/png" });

/** Makes a clip with a stand-in for Kling whose task goes through `tasks`, and returns the calls it got. */
async function kling(
  request: Partial<Parameters<typeof generateVideo>[4]>,
  tasks: object[] = [{ status: "succeeded", outputs: [{ type: "video", url: `${CDN}/kling.mp4` }] }],
  start: () => Response = () => Response.json({ code: 0, data: { id: "job", status: "submitted" } }),
) {
  sent.length = 0;
  const waiting = [...tasks];
  replies = new Map<string, () => Response>([
    ...["text", "image"].map(
      (kind) => [`POST ${KLING}/${kind}-to-video/${request.model ?? "kling-4.5-preview"}`, start] as const,
    ),
    [
      `GET ${KLING}/tasks?task_ids=job`,
      () => Response.json({ code: 0, data: [{ id: "job", ...(waiting.length > 1 ? waiting.shift() : waiting[0]) }] }),
    ],
    [`GET ${CDN}/kling.mp4`, () => new Response(MP4)],
  ]);
  const { base64 } = await generateVideo("kling", "", KEY, "kling", { ...klingRequest, ...request });
  assert.equal(base64, MP4.toString("base64"));
  return { url: sent[0]!.url, body: JSON.parse(sent[0]!.body), polls: sent.filter((call) => /tasks/.test(call.url)) };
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
    name: "Kling gets a prompt alone, a first picture, or a first and last picture where the model takes both",
    async run() {
      const options = { watermark_info: { enabled: false } };
      const text = await kling({ resolution: "1080p" });
      assert.equal(text.url, `${KLING}/text-to-video/kling-4.5-preview`);
      assert.deepEqual(text.body, {
        prompt: klingRequest.prompt,
        settings: { duration: 5, resolution: "1080p", aspect_ratio: "9:16" },
        options,
      });
      const [first, last] = [picture("first"), picture("last")];
      const frames = (...images: Array<[string, string]>) => [
        { type: "prompt", text: klingRequest.prompt },
        ...images.map(([type, url]) => ({ type, url })),
      ];
      // Kling reads bare Base64, and the clip keeps the first picture's shape.
      const asDataUrl = { ...first, base64: `data:image/png;base64,${first.base64}` };
      const image = await kling({ referenceImage: asDataUrl, resolution: "1080p" });
      assert.equal(image.url, `${KLING}/image-to-video/kling-4.5-preview`);
      assert.deepEqual(image.body, {
        contents: frames(["first_frame", first.base64]),
        settings: { duration: 5, resolution: "1080p" },
        options,
      });
      for (const [model, takesLast] of [
        ["kling-4.5-preview", true],
        ["kling-4.0", true],
        ["kling-4.0-flash", false],
        ["kling-3.0-turbo", false],
      ] as const) {
        const { body } = await kling({ model, referenceImage: first, lastFrameImage: last });
        assert.deepEqual(
          body.contents,
          frames(
            ["first_frame", first.base64],
            ...(takesLast ? [["last_frame", last.base64] as [string, string]] : []),
          ),
          model,
        );
      }
    },
  },
  {
    name: "Kling gets the nearest length and size its model makes, and only 3.0 Turbo's prompt is cut",
    async run() {
      const prompt = "wind, ".repeat(1000);
      const uncut = resolveGameVideoRuntime({ videoGenerationSource: "gemini_omni" }).promptLimits;
      for (const [model, longest, sizes, promptLimit] of [
        ["kling-4.5-preview", 45, { "480p": "480p", "720p": "480p", "768p": "480p", "1080p": "1080p" }, null],
        ["kling-4.0", 30, { "480p": "720p", "720p": "720p", "768p": "720p", "1080p": "1080p" }, null],
        ["kling-4.0-flash", 20, { "480p": "720p", "720p": "720p", "768p": "720p", "1080p": "720p" }, null],
        ["kling-3.0-turbo", 15, { "480p": "720p", "720p": "720p", "768p": "720p", "1080p": "1080p" }, 2500],
      ] as const) {
        for (const [resolution, expected] of Object.entries(sizes)) {
          const { body } = await kling({ model, prompt, durationSeconds: 60, resolution: resolution as "480p" });
          assert.deepEqual(body.settings, { duration: longest, resolution: expected, aspect_ratio: "9:16" }, model);
          if (promptLimit) assert.ok(body.prompt.length <= promptLimit && body.prompt.length > 2000, model);
          else assert.equal(body.prompt, prompt, model);
        }
        assert.equal((await kling({ model, durationSeconds: 1 })).body.settings.duration, 3, model);
        const runtime = resolveGameVideoRuntime({ videoGenerationSource: "kling", videoService: "kling", model });
        assert.equal(runtime.fitDuration(60), longest, model);
        assert.equal(runtime.fitDuration(1), 3, model);
        assert.equal(runtime.resolution, sizes["1080p"], model);
        assert.equal(runtime.baseUrl, KLING);
        assert.deepEqual(runtime.promptLimits, { ...uncut, finalPrompt: promptLimit }, model);
      }
      // A model Marinara does not know goes out with the chosen values.
      for (const model of ["constructor", "toString", "__proto__"]) {
        assert.equal((await kling({ model, durationSeconds: 50 })).body.settings.duration, 50, model);
        assert.equal(resolveGameVideoRuntime({ videoGenerationSource: "kling", model }).model, model);
      }
      const { body } = await kling({ model: "kling-9", durationSeconds: 50, resolution: "768p" });
      assert.deepEqual(body.settings, { duration: 50, resolution: "768p", aspect_ratio: "9:16" });
      assert.equal(resolveGameVideoRuntime({ videoGenerationSource: "kling" }).model, "kling-4.5-preview");
    },
  },
  {
    name: "a Kling job is asked for until it is done, and its problems come in plain words without the key",
    async run() {
      const done = { status: "succeeded", outputs: [{ type: "video", url: `${CDN}/kling.mp4` }] };
      const { polls } = await kling({}, [{ status: "submitted" }, { status: "processing" }, done]);
      assert.equal(polls.length, 3);
      await assert.rejects(kling({}, [{ status: "failed", message: "The picture is too small" }]), {
        message: "Kling could not make this clip: The picture is too small",
      });
      for (const [status, code, expected] of [
        [401, 1002, "Kling did not accept this API key."],
        [429, 1102, "The units on this Kling account are used up or expired."],
        [403, 1103, "This Kling account has no access to this model."],
        [400, 1301, "Kling's content rules blocked this clip."],
        [429, 1303, "Kling is already making as many clips as this account allows."],
        [403, 1305, "This API key does not accept requests from this IP address."],
        [503, 5001, "Something went wrong on Kling's side."],
        // Kling can also answer 200 with an error number.
        [200, 1201, "Kling could not use this request."],
      ] as const) {
        const answer = () => Response.json({ code, message: `Reason for ${KEY}` }, { status });
        await assert.rejects(kling({}, undefined, answer), {
          message: `${expected} Kling says: Reason for [redacted] (${code})`,
        });
        assert.equal(sent.length, 1, "a refused clip is not asked for again");
      }
      // Long answers are cut short, and no part of the key may be left at the cut.
      for (const [status, limit] of [
        [500, 500],
        [200, 300],
      ] as const) {
        const answer = () => new Response("x".repeat(limit - 10) + KEY, { status });
        await assert.rejects(kling({}, undefined, answer), (error: Error) => !error.message.includes(KEY.slice(0, 6)));
      }
    },
  },
  {
    name: "a Kling clip that is being made survives a short outage, but not a refusal or a long one",
    async run() {
      const answers = (replacements: Array<() => Response>, download: Array<() => Response> = []) => {
        const task = `GET ${KLING}/tasks?task_ids=job`;
        // The stand-in is set up inside kling(), so these take its place when the clip has started.
        return kling({}, undefined, () => {
          const ready = replies.get(task)!;
          const clip = replies.get(`GET ${CDN}/kling.mp4`)!;
          replies.set(task, () => (replacements.shift() ?? ready)());
          replies.set(`GET ${CDN}/kling.mp4`, () => (download.shift() ?? clip)());
          return Response.json({ code: 0, data: { id: "job", status: "submitted" } });
        });
      };
      const dropped = () => {
        throw new TypeError("fetch failed");
      };
      const busy = () => Response.json({ code: 1302, message: "Too fast" }, { status: 429 });
      const down = () => new Response("Bad gateway", { status: 502 });
      const says = (code: number, status: number) => () => Response.json({ code, message: "No" }, { status });
      const asked = () => sent.filter((call) => /tasks/.test(call.url)).length;
      const downloads = () => sent.filter((call) => call.url === `${CDN}/kling.mp4`).length;

      assert.equal((await answers([dropped, busy, down, says(5001, 200)])).polls.length, 5);
      assert.equal((await answers([], [down, dropped])).polls.length, 1);
      assert.equal(downloads(), 3, "a dropped download is tried again, without asking about the clip again");

      // Kling can refuse by status or, with status 200, by its error number.
      for (const refused of [says(1002, 401), says(1201, 200)]) {
        await assert.rejects(answers([refused]), /Kling (did not accept|could not use)/);
        assert.equal(asked(), 1, "a refusal ends the wait at once");
      }
      for (const lost of [() => new Response("gone", { status: 403 }), () => new Response("not a clip at all")]) {
        await assert.rejects(answers([], [lost]), /\(403\)|non-MP4/);
        assert.equal(downloads(), 1, "an address that hands over no clip is not asked again");
      }
      await assert.rejects(answers(Array(20).fill(down)), /Kling returned an error \(502\)/);
      assert.equal(asked(), 6, "a long outage ends the wait after six attempts");
      await assert.rejects(answers([], Array(20).fill(dropped)), /fetch failed/);
      assert.deepEqual([asked(), downloads()], [1, 6]);
    },
  },
  {
    name: "stopping a Kling clip ends the wait",
    async run() {
      const controller = new AbortController();
      const stopped = new Error("stopped by the player");
      const processing = {
        get status() {
          controller.abort(stopped);
          return "processing";
        },
      };
      await assert.rejects(kling({ signal: controller.signal }, [processing]), stopped);
      assert.equal(sent.length, 2, "nothing is asked after the stop");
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
