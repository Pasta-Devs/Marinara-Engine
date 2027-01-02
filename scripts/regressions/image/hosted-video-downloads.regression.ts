// Hosted video providers' requests and clip downloads: the JSON headers each API's calls carry, which clip downloads
// get the provider key, and the errors a failed or non-MP4 download gives. The providers once had a downloader
// each; they now share one. OpenRouter's content URLs are covered by openrouter-video-polling.regression.ts. Kling's
// request bodies, limits and errors are here too, and what each provider gets of a last frame and pictures of people.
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
const { getSharp } = await import("../../../packages/server/src/utils/sharp.js");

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
type Picture = { base64: string; mimeType: "image/png" };
const picture = (text: string): Picture => ({ base64: Buffer.from(text).toString("base64"), mimeType: "image/png" });

/** Makes a clip with a stand-in for Kling whose task goes through `tasks`, and returns the calls it got. */
async function kling(
  request: Partial<Parameters<typeof generateVideo>[4]>,
  tasks: object[] = [{ status: "succeeded", outputs: [{ type: "video", url: `${CDN}/kling.mp4` }] }],
  start: () => Response = () => Response.json({ code: 0, data: { id: "job", status: "submitted" } }),
) {
  sent.length = 0;
  const waiting = [...tasks];
  replies = new Map<string, () => Response>([
    ...["text-to-video", "image-to-video", "omni-video"].map(
      (kind) => [`POST ${KLING}/${kind}/${request.model ?? "kling-4.5-preview"}`, start] as const,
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

const PROMPT = "A banner moving in the wind";
const [first, last, anna, ben] = ["first", "last", "anna", "ben"].map(picture) as [Picture, Picture, Picture, Picture];
const dataUrl = ({ base64 }: Picture) => `data:image/png;base64,${base64}`;
const people = [
  { ...anna, name: "Anna" },
  { ...ben, name: "Ben" },
];
/** The line after the prompt, as the maintainer worded it. */
const both = (annaTag: string, benTag: string) =>
  `Besides the first frame, there is a picture of each person: ${annaTag} is Anna, ${benTag} is Ben. Use them only for each person's face, hair and build. The clothes, the place and the light come from the first frame.`;
const justAnna = (tag: string) =>
  `Besides the first frame, there is a picture of Anna: ${tag}. Use it only for their face, hair and build. The clothes, the place and the light come from the first frame.`;

/** Makes a clip that starts from a picture with one of `providers`, and returns the bodies of its generation calls. */
async function bodiesFor(
  service: string,
  request: Partial<Parameters<typeof generateVideo>[4]>,
  more: Record<string, () => Response> = {},
  baseUrl?: string,
): Promise<Array<Record<string, unknown>>> {
  const provider = providers.find((entry) => entry.service === service)!;
  const base = baseUrl ?? provider.baseUrl;
  serve(provider, `${CDN}/clip.mp4`, () => new Response(MP4));
  for (const [route, reply] of [...replies]) replies.set(route.replace(provider.baseUrl, base), reply);
  for (const [route, reply] of Object.entries(more)) replies.set(route, reply);
  const { base64 } = await generateVideo(service, base, KEY, service, {
    model: provider.model,
    prompt: PROMPT,
    durationSeconds: 5,
    aspectRatio: "16:9",
    resolution: "1080p",
    referenceImage: first,
    ...request,
  });
  assert.equal(base64, MP4.toString("base64"), service);
  return sent
    .filter((call) => call.method === "POST" && !call.url.includes("litterbox"))
    .map((call) => JSON.parse(call.body));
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
    name: "Kling 4.0 gets pictures of people between its frames, and its other models none",
    async run() {
      const person = (index: number, { base64 }: Picture) => ({
        type: "refer_image",
        url: base64,
        id: `person_${index}`,
      });
      const text = (note?: string) => ({
        type: "prompt",
        text: note ? `${klingRequest.prompt}\n${note}` : klingRequest.prompt,
      });
      const firstFrame = { type: "first_frame", url: first.base64 };
      const lastFrame = { type: "last_frame", url: last.base64 };
      const note = both("@person_1", "@person_2");
      for (const [model, kind, contents] of [
        ["kling-4.0", "omni-video", [text(note), firstFrame, person(1, anna), person(2, ben), lastFrame]],
        ["kling-4.0-flash", "omni-video", [text(note), firstFrame, person(1, anna), person(2, ben)]],
        ["kling-4.5-preview", "image-to-video", [text(), firstFrame, lastFrame]],
        ["kling-3.0-turbo", "image-to-video", [text(), firstFrame]],
      ] as const) {
        const { url, body } = await kling({
          model,
          resolution: "720p",
          referenceImage: first,
          lastFrameImage: last,
          characterImages: people,
        });
        assert.equal(url, `${KLING}/${kind}/${model}`);
        assert.deepEqual(
          body,
          {
            contents,
            settings: { duration: 5, resolution: model === "kling-4.5-preview" ? "480p" : "720p" },
            options: { watermark_info: { enabled: false } },
          },
          model,
        );
      }
      const one = await kling({ model: "kling-4.0", referenceImage: first, characterImages: [people[0]!] });
      assert.equal(one.body.contents[0].text, `${klingRequest.prompt}\n${justAnna("@person_1")}`);
      // Ten pictures in all, the frames among them, and the last frame goes before a tenth.
      const crowd = Array.from({ length: 10 }, (_, index) => ({ ...picture(`face ${index}`), name: `Face ${index}` }));
      for (const [lastFrameImage, faces] of [
        [null, 9],
        [last, 8],
      ] as const) {
        const { body } = await kling({
          model: "kling-4.0",
          referenceImage: first,
          lastFrameImage,
          characterImages: crowd,
        });
        const sentFaces = body.contents.filter((entry: { type: string }) => entry.type === "refer_image");
        assert.deepEqual(
          sentFaces.map((entry: { url: string }) => entry.url),
          crowd.slice(0, faces).map(({ base64 }) => base64),
        );
      }
      // Without a first frame there is nothing for them to go beside.
      const words = await kling({ model: "kling-4.0", lastFrameImage: last, characterImages: people });
      assert.equal(words.url, `${KLING}/text-to-video/kling-4.0`);
      assert.equal(words.body.prompt, klingRequest.prompt);
      // An address pasted with its route works for this one too.
      await generateVideo("kling", `${KLING}/omni-video/kling-4.0`, KEY, "kling", {
        ...klingRequest,
        model: "kling-4.0",
      });
      assert.equal(sent[0]!.url, `${KLING}/text-to-video/kling-4.0`);
    },
  },
  {
    name: "a narrow or small cut-out goes to Kling on a white card of a shape it takes",
    async run() {
      const sharp = await getSharp();
      assert.ok(sharp, "this needs the installed image processor");
      const cutout = async (width: number, height: number) => ({
        name: "Anna",
        mimeType: "image/png" as const,
        base64: (
          await sharp({ create: { width, height, channels: 4, background: { r: 200, g: 30, b: 30, alpha: 1 } } })
            .png()
            .toBuffer()
        ).toString("base64"),
      });
      for (const [size, expected] of [
        [
          [200, 1000],
          [400, 1000],
        ],
        [
          [100, 200],
          [300, 300],
        ],
        [
          [1500, 400],
          [1500, 600],
        ],
        [
          [800, 1200],
          [800, 1200],
        ],
      ] as const) {
        const cut = await cutout(...size);
        const { body } = await kling({ model: "kling-4.0", referenceImage: first, characterImages: [cut] });
        const sentPicture = body.contents[2].url as string;
        const { data, info } = await sharp(Buffer.from(sentPicture, "base64"))
          .removeAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        assert.deepEqual([info.width, info.height], expected, size.join("x"));
        const padded = expected[0] !== size[0] || expected[1] !== size[1];
        assert.deepEqual([...data.subarray(0, 3)], padded ? [255, 255, 255] : [200, 30, 30], size.join("x"));
        if (!padded) assert.equal(sentPicture, cut.base64, "a picture that fits goes as it is");
      }
    },
  },
  {
    name: "Grok Imagine Video 1.5 gets a last frame and pictures of people at 720p, and its other models neither",
    async run() {
      const alone = {
        prompt: PROMPT,
        duration: 5,
        aspect_ratio: "16:9",
        resolution: "1080p",
        image: { url: dataUrl(first) },
      };
      for (const model of [
        "grok-imagine-video-1.5",
        "grok-imagine-video-1.5-preview",
        "grok-imagine-video-1.5-2026-05-30",
      ]) {
        assert.deepEqual(await bodiesFor("xai", { model }), [{ model, ...alone }]);
        assert.deepEqual(await bodiesFor("xai", { model, lastFrameImage: last, characterImages: people }), [
          {
            model,
            ...alone,
            prompt: `${PROMPT}\n${both("<IMAGE_1>", "<IMAGE_2>")}`,
            resolution: "720p",
            last_frame: { url: dataUrl(last) },
            reference_images: [{ url: dataUrl(anna) }, { url: dataUrl(ben) }],
          },
        ]);
      }
      const [ending] = await bodiesFor("xai", { lastFrameImage: last, resolution: "480p" });
      assert.deepEqual([ending!.prompt, ending!.resolution, "reference_images" in ending!], [PROMPT, "480p", false]);
      for (const model of ["grok-imagine-video-1.5-lite", "grok-imagine-video"]) {
        assert.deepEqual(await bodiesFor("xai", { model, lastFrameImage: last, characterImages: people }), [
          { model, ...alone },
        ]);
      }
      // A prompt at xAI's limit makes room for the line about the people.
      const [long] = await bodiesFor("xai", { prompt: "wind, ".repeat(700), characterImages: people });
      assert.ok(String(long!.prompt).length <= 3800);
      assert.ok(String(long!.prompt).endsWith(`\n${both("<IMAGE_1>", "<IMAGE_2>")}`));
    },
  },
  {
    name: "NanoGPT gets a last frame where its list has one, and two models get pictures of people",
    async run() {
      const root = "https://nano-gpt.com/pictures/api";
      const model = (id: string, parameters: object, limit: number | null = null) => ({
        id,
        supported_parameters: { max_prompt_characters: limit, parameters },
      });
      const list = {
        [`GET ${root}/v1/video-models?detailed=true`]: () =>
          Response.json({
            data: [
              model("kling-4.0", { lastImageUrl: { aliases: ["lastImageDataUrl", "end_image_url"] } }, 400),
              model("pruna-ai/p-video-2-pro/text-to-video", { end_image: { aliases: ["lastImageDataUrl"] } }),
              model("fixture/frames", { lastImageUrl: { aliases: ["last_image", "lastImageDataUrl"] } }),
              model("fixture/first", { last_image: { description: "Last Frame URL" } }),
            ],
          }),
      };
      const ask = async (request: Parameters<typeof bodiesFor>[1]) =>
        (await bodiesFor("nanogpt", request, list, root))[0]!;
      const alone = (id: string) => ({
        model: id,
        prompt: PROMPT,
        duration: "5s",
        aspect_ratio: "16:9",
        resolution: "1080p",
        imageDataUrl: dataUrl(first),
      });
      const pictures = { lastFrameImage: last, characterImages: people };
      const pruna = "pruna-ai/p-video-2-pro/text-to-video";
      for (const id of ["kling-4.0", pruna, "fixture/frames", "fixture/first"])
        assert.deepEqual(await ask({ model: id }), alone(id));
      assert.deepEqual(await ask({ model: pruna, ...pictures }), {
        ...alone(pruna),
        prompt: `${PROMPT}\n${both("reference image 1", "reference image 2")}`,
        generation_mode: "reference-to-video",
        lastImageDataUrl: dataUrl(last),
        referenceImages: [dataUrl(anna), dataUrl(ben)],
      });
      // Kling takes the people or the last frame, and the last frame goes first.
      assert.deepEqual(await ask({ model: "kling-4.0", ...pictures }), {
        ...alone("kling-4.0"),
        lastImageDataUrl: dataUrl(last),
      });
      assert.deepEqual(await ask({ model: "kling-4.0", characterImages: people }), {
        ...alone("kling-4.0"),
        prompt: `${PROMPT}\n${both("@Image2", "@Image3")}`,
        mode: "reference-to-video",
        referenceImages: [dataUrl(anna), dataUrl(ben)],
      });
      const long = await ask({ model: "kling-4.0", prompt: "wind, ".repeat(100), characterImages: people });
      assert.ok(String(long.prompt).length <= 400 && String(long.prompt).endsWith(both("@Image2", "@Image3")));
      assert.deepEqual(await ask({ model: "fixture/frames", ...pictures }), {
        ...alone("fixture/frames"),
        lastImageDataUrl: dataUrl(last),
      });
      assert.deepEqual(await ask({ model: "fixture/first", ...pictures }), alone("fixture/first"));

      // Together these pass NanoGPT's 4 MB, so they go smaller, as the JPEG that Kling reads.
      const sharp = await getSharp();
      assert.ok(sharp, "this needs the installed image processor");
      const noise = async () => ({
        mimeType: "image/png" as const,
        base64: (
          await sharp({
            create: { width: 700, height: 900, channels: 3, noise: { type: "gaussian", mean: 128, sigma: 60 } },
          } as Parameters<typeof sharp>[0])
            .png()
            .toBuffer()
        ).toString("base64"),
      });
      const [scene, faceA, faceB] = [await noise(), await noise(), await noise()];
      const big = await ask({
        model: "kling-4.0",
        referenceImage: scene,
        characterImages: [
          { ...faceA, name: "Anna" },
          { ...faceB, name: "Ben" },
        ],
      });
      assert.ok(Buffer.byteLength(JSON.stringify(big)) <= 4 * 1024 * 1024);
      const all = [big.imageDataUrl, ...(big.referenceImages as string[])] as string[];
      assert.equal(all.length, 3);
      assert.ok(all.every((url) => url.startsWith("data:image/jpeg;base64,")));
      // Where they can't be made small enough, the clip is made from the first frame alone.
      const unreadable = { ...picture("x".repeat(3_200_000)), name: "Anna" };
      assert.deepEqual(await ask({ model: "kling-4.0", characterImages: [unreadable] }), alone("kling-4.0"));
      // A last frame that fits still goes, without the people.
      assert.deepEqual(await ask({ model: pruna, lastFrameImage: last, characterImages: [unreadable] }), {
        ...alone(pruna),
        lastImageDataUrl: dataUrl(last),
      });
      // A photo a phone turned by its EXIF tag arrives upright once it is made smaller.
      const photo = await sharp(Buffer.from(scene.base64, "base64"))
        .resize(2100, 2700)
        .withMetadata({ orientation: 6 })
        .jpeg({ quality: 100 })
        .toBuffer();
      const turned = { mimeType: "image/jpeg" as const, base64: photo.toString("base64"), name: "Anna" };
      const [upright] = (await ask({ model: "kling-4.0", characterImages: [turned] })).referenceImages as string[];
      const { width, height } = await sharp(Buffer.from(upright!.split(",")[1]!, "base64")).metadata();
      assert.ok(photo.length > 3_200_000 && width! > height!, `${photo.length} bytes, ${width} by ${height}`);
    },
  },
  {
    name: "Seedance gets a last frame only through a public link, and Veo gets one, but neither pictures of people",
    async run() {
      const firstLink = { ...first, url: "https://public.example/first.png" };
      const pictures = { referenceImage: firstLink, lastFrameImage: last, characterImages: people };
      const urls = async (request: Parameters<typeof bodiesFor>[1]) => {
        const [body] = await bodiesFor("seedance", request, {
          "POST https://litterbox.catbox.moe/resources/internals/api.php": () => new Response(`${CDN}/uploaded.png`),
        });
        assert.equal((body!.input as { prompt: string }).prompt, PROMPT);
        return (body!.input as { image_urls: string[] }).image_urls;
      };
      assert.deepEqual(await urls(pictures), [firstLink.url]);
      const publicReferenceUpload = { enabled: true, expiry: "1h" };
      assert.deepEqual(await urls({ ...pictures, publicReferenceUpload }), [firstLink.url, `${CDN}/uploaded.png`]);

      const [veo] = await bodiesFor("google_veo", { lastFrameImage: last, characterImages: people });
      const frame = (image: Picture) => ({ inlineData: { mimeType: "image/png", data: image.base64 } });
      assert.deepEqual(veo!.instances, [{ prompt: PROMPT, image: frame(first), lastFrame: frame(last) }]);
    },
  },
  {
    name: "Atlas Cloud gets a last frame in its model's own field, and pictures of people for Kling 4.0 alone",
    async run() {
      const schema = (model: string, properties: object) => ({
        [`GET https://static.atlascloud.ai/model/schema/${model.replaceAll("/", "-")}.json`]: () =>
          Response.json({
            components: { schemas: { Input: { properties: { prompt: { type: "string" }, ...properties } } } },
          }),
      });
      const text = { type: "string" };
      const list = { type: "array" };
      const pictures = { lastFrameImage: last, characterImages: people };
      const alone = (model: string) => ({ model, prompt: PROMPT, image: dataUrl(first) });
      for (const [model, properties, expected] of [
        ["fixture/last", { image: text, last_image: text }, { last_image: dataUrl(last) }],
        ["fixture/end", { image: text, end_image: text }, { end_image: dataUrl(last) }],
        ["fixture/first", { image: text }, {}],
        // Its schema lists all three, but the model refuses them together.
        [
          "kwaivgi/kling-v4.5-preview/image-to-video",
          { image: text, last_image: text, reference_images: list },
          { last_image: dataUrl(last) },
        ],
        [
          "kwaivgi/kling-v4.0/reference-to-video",
          { image: text, last_image: text, reference_images: list },
          {
            prompt: `${PROMPT}\n${both("@image_3", "@image_4")}`,
            last_image: dataUrl(last),
            reference_images: [dataUrl(anna), dataUrl(ben)],
          },
        ],
        [
          "kwaivgi/kling-v4.0-flash/reference-to-video",
          { image: text, reference_images: list },
          {
            prompt: `${PROMPT}\n${both("@image_2", "@image_3")}`,
            reference_images: [dataUrl(anna), dataUrl(ben)],
          },
        ],
      ] as const) {
        assert.deepEqual(await bodiesFor("atlas", { model }, schema(model, properties)), [alone(model)], model);
        assert.deepEqual(
          await bodiesFor("atlas", { model, ...pictures }, schema(model, properties)),
          [{ ...alone(model), ...expected }],
          model,
        );
      }
      // Gemini Omni makes at most ten seconds between two pictures, whichever service runs it.
      const omni = "google/gemini-omni-1.2-flash/image-to-video";
      const fields = { image: text, last_image: text, duration: { type: "integer", minimum: 3, maximum: 15 } };
      for (const [lastFrameImage, seconds] of [
        [null, 15],
        [last, 10],
      ] as const) {
        const [body] = await bodiesFor(
          "atlas",
          { model: omni, durationSeconds: 15, lastFrameImage },
          schema(omni, fields),
        );
        assert.equal(body!.duration, seconds);
      }
      // Without its schema a model gets the first frame alone.
      const [unknown] = await bodiesFor("atlas", { model: "fixture/unpublished", ...pictures });
      assert.deepEqual([unknown!.prompt, unknown!.image, "last_image" in unknown!], [PROMPT, dataUrl(first), false]);
    },
  },
  {
    name: "Gemini Omni gets a last frame or pictures of people, and makes the clip without the people when it refuses them",
    async run() {
      const base = "https://proxy.example/pictures/v1beta";
      const clip = () =>
        Response.json({
          steps: [
            {
              type: "model_output",
              content: [{ type: "video", mime_type: "video/mp4", data: MP4.toString("base64") }],
            },
          ],
        });
      const ask = async (request: object, ...answers: Array<() => Response>) => {
        sent.length = 0;
        replies = new Map([[`POST ${base}/interactions`, () => (answers.shift() ?? clip)()]]);
        const { base64 } = await generateVideo("gemini_omni", base, KEY, "gemini_omni", {
          prompt: PROMPT,
          durationSeconds: 15,
          aspectRatio: "16:9",
          referenceImage: first,
          ...request,
        });
        assert.equal(base64, MP4.toString("base64"));
        return sent.map((call) => JSON.parse(call.body));
      };
      const image = ({ base64 }: Picture) => ({ type: "image", data: base64, mime_type: "image/png" });
      const expected = (text: string, images: Picture[], seconds: number, task?: string) => ({
        model: "gemini-omni-1.2-flash",
        input: [...images.map(image), { type: "text", text }],
        response_format: { type: "video", aspect_ratio: "16:9", duration: `${seconds}s`, resolution: "720p" },
        ...(task ? { generation_config: { video_config: { task } } } : {}),
      });
      assert.deepEqual(await ask({}), [expected(PROMPT, [first], 15, "image_to_video")]);
      const ending = `${PROMPT}\nImage 1 is the first frame. Image 2 is the last frame.`;
      for (const characterImages of [undefined, people]) {
        assert.deepEqual(await ask({ lastFrameImage: last, characterImages }), [
          expected(ending, [first, last], 10, "image_to_video"),
        ]);
      }
      const withPeople = expected(
        `${PROMPT}\nImage 1 is the first frame. ${both("Image 2", "Image 3")}`,
        [first, anna, ben],
        10,
      );
      assert.deepEqual(await ask({ characterImages: people }), [withPeople]);
      const crowd = Array.from({ length: 8 }, (_, index) => ({ ...picture(`face ${index}`), name: `Face ${index}` }));
      assert.equal((await ask({ characterImages: crowd }))[0].input.length, 7, "six pictures in all, and the prompt");

      const refused = () => Response.json({ error: { message: "blocked" } }, { status: 400 });
      const failed = () => Response.json({ status: "failed" });
      for (const answer of [refused, failed]) {
        assert.deepEqual(await ask({ characterImages: people }, answer), [
          withPeople,
          expected(PROMPT, [first], 10, "image_to_video"),
        ]);
        await assert.rejects(ask({ characterImages: people }, answer, answer));
        assert.equal(sent.length, 2, "once more, and no further");
        await assert.rejects(ask({ lastFrameImage: last }, answer));
        assert.equal(sent.length, 1, "a request without pictures of people is not repeated");
      }
      for (const status of [401, 429, 503]) {
        const busy = () => Response.json({ error: { message: "not now" } }, { status });
        await assert.rejects(ask({ characterImages: people }, busy), new RegExp(`returned ${status}`));
        assert.equal(sent.length, 1, `${status} says nothing about the pictures`);
      }
      const dropped = () => {
        throw new TypeError("fetch failed");
      };
      await assert.rejects(ask({ characterImages: people }, dropped));
      assert.equal(sent.length, 1, "a lost connection is no refusal, and the clip may be paid for");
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
