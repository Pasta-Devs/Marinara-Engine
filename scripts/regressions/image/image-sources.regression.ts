// Which image or video source a connection's URL or model means, that each source is listed, and what is said about an
// image service that ended.
import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { mock } from "node:test";
import { imageSourceToDefaultsService } from "../../../packages/shared/src/constants/image-generation-defaults.js";
import {
  IMAGE_GENERATION_SOURCES,
  VIDEO_GENERATION_SOURCES,
  imageServiceEnd,
  inferImageSource,
  inferVideoSource,
} from "../../../packages/shared/src/constants/model-lists.js";
import { catalogMatchesKind } from "../../../packages/client/src/lib/connection-jobs.js";
import { testConnection } from "../../../packages/server/src/services/connections/connection-tests.js";
import { generateImage } from "../../../packages/server/src/services/image/image-generation.js";

assert.equal(inferImageSource("", "https://api.z.ai/api/paas/v4"), "zai");
const googleUrl = "https://generativelanguage.googleapis.com/v1beta";
assert.equal(inferImageSource("gemini-nano-banana-3", googleUrl), "gemini_image");
assert.equal(inferImageSource("gemini-nano-banana-2.1", googleUrl), "gemini_image");
assert.equal(inferImageSource("nano-banana-3", "https://nano-gpt.com/api/v1"), "nanogpt");
// Google's own model list doesn't say what a model makes, so the pickers go by its name.
const kindsOf = (model: string) =>
  (["chat", "image", "video"] as const).filter((kind) => catalogMatchesKind(model, undefined, kind));
assert.deepEqual(kindsOf("gemini-nano-banana-3"), ["image"]);
assert.deepEqual(kindsOf("gemini-omni-1.2-flash"), ["video"]);
assert.deepEqual(kindsOf("gemini-3.8-flash"), ["chat"]);
assert.ok(IMAGE_GENERATION_SOURCES.some((source) => source.id === "zai"));
assert.equal(inferImageSource("flux-model", "https://api.arliai.com/v1"), "arli");
assert.ok(IMAGE_GENERATION_SOURCES.some((source) => source.id === "arli"));
assert.equal(imageSourceToDefaultsService("arli"), "automatic1111");
assert.equal(inferImageSource("", "http://127.0.0.1:7801"), "swarmui");
assert.ok(IMAGE_GENERATION_SOURCES.some((source) => source.id === "swarmui"));
assert.equal(imageSourceToDefaultsService("swarmui"), "comfyui");
assert.equal(inferVideoSource("", "http://127.0.0.1:7801"), "swarmui");
assert.ok(VIDEO_GENERATION_SOURCES.some((source) => source.id === "swarmui"));
assert.equal(inferImageSource("", "https://api.atlascloud.ai/api/v1"), "atlas");
assert.equal(inferVideoSource("", "https://api.atlascloud.ai/api/v1"), "atlas");

// Stability AI stopped making pictures on December 10, 2026, Together AI stops after January 4, 2027. Only their own
// addresses say so: a server that speaks the same API at an address of its own is left alone.
const stabilityUrl = "https://api.stability.ai/v2beta";
const togetherUrl = "https://api.together.xyz/v1";
const togetherEnd = (day: string) => imageServiceEnd("togetherai", togetherUrl, Date.parse(day))?.ended;
assert.equal(imageServiceEnd("stability", stabilityUrl)?.ended, true);
assert.equal(imageServiceEnd("stability", "")?.ended, true, "a blank address stands for the service's own");
assert.equal(togetherEnd("2027-01-04T20:00:00Z"), false, "the last day still counts");
assert.equal(togetherEnd("2027-01-05T00:00:00Z"), true);
for (const own of ["http://localhost:7865/v2beta", "https://stability.ai.example.test/v1", "https://api.openai.com/v1"])
  assert.equal(imageServiceEnd("stability", own), null, own);

const ended = /Stability AI ended its image service on December 10, 2026\. Add a connection to another image service/;
const publicDns = mock.method(dns, "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
let asked = 0;
const goneFetch = mock.method(globalThis, "fetch", async () => {
  asked += 1;
  return new Response(JSON.stringify({ errors: ["gone"] }), {
    status: 404,
    headers: { "content-type": "application/json" },
  });
});
try {
  const draw = (baseUrl: string) =>
    generateImage("stability", baseUrl, "fixture-key", "stability", { prompt: "canal", model: "stable-image-core" });
  await assert.rejects(draw(stabilityUrl), ended);
  await assert.rejects(draw("https://pictures.example.test/v2beta"), (error: Error) => {
    assert.doesNotMatch(error.message, /ended its image service/);
    return true;
  });
  const beforeTest = asked;
  type Tested = Parameters<typeof testConnection>;
  const tested = await testConnection(
    {} as Tested[0],
    {
      provider: "image_generation",
      imageGenerationSource: "stability",
      baseUrl: stabilityUrl,
      apiKey: "fixture-key",
      model: "stable-image-core",
    } as Tested[1],
    false,
  );
  assert.equal(tested.success, false, "the account address still answers, but nothing is drawn any more");
  assert.match(String(tested.message), ended);
  assert.equal(asked, beforeTest);
} finally {
  goneFetch.mock.restore();
  publicDns.mock.restore();
}
