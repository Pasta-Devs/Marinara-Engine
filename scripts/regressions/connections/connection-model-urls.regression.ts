// Model list and connection test URLs: Google's paged models URL, the catalog URL a connection test fetches, and
// normalizing a Google base URL, plus the ComfyUI model names read from its loader info.
import assert from "node:assert/strict";
import { buildConnectionTestCatalogUrl } from "../../../packages/server/src/services/connections/provider-requests.js";
import { buildGoogleModelsPageUrl } from "../../../packages/server/src/services/connections/model-discovery.js";
import {
  buildGoogleVertexModelUrl,
  normalizeGoogleGenerativeLanguageBaseUrl,
} from "../../../packages/server/src/services/llm/providers/google.provider.js";

const googleModelsPageUrl = buildGoogleModelsPageUrl(
  "https://gemini-proxy.example.test/v1beta",
  "/models",
  "next page/token",
);
assert.equal(
  buildConnectionTestCatalogUrl("https://api.elevenlabs.io/", "audio", "/models", "elevenlabs"),
  "https://api.elevenlabs.io/v1/models",
  "ElevenLabs audio connection tests must normalize a trailing slash and use the versioned models endpoint",
);
assert.equal(
  buildConnectionTestCatalogUrl("https://api.elevenlabs.io/v1/", "audio", "/models", "elevenlabs"),
  "https://api.elevenlabs.io/v1/models",
  "An explicitly versioned ElevenLabs URL with a trailing slash must not duplicate the API version",
);
assert.equal(
  buildConnectionTestCatalogUrl("https://api.openai.com/v1", "audio", "/models", "openai"),
  "https://api.openai.com/v1/models",
  "Other audio sources keep their configured models endpoint",
);
assert.equal(
  buildConnectionTestCatalogUrl("http://localhost:8880/v1/audio/speech?api-version=2", "audio", "/models", "openai"),
  "http://localhost:8880/v1/models?api-version=2",
  "#10193: a whole /audio/speech address tests its own server's model list and keeps the query string",
);
assert.equal(
  buildConnectionTestCatalogUrl("http://localhost:8000/", "audio", "/models", "pockettts"),
  "http://localhost:8000/models",
  "PocketTTS keeps its path",
);
assert.equal(
  normalizeGoogleGenerativeLanguageBaseUrl("https://generativelanguage.googleapis.com/v1"),
  "https://generativelanguage.googleapis.com/v1beta",
  "Legacy Gemini v1 connection URLs must use the supported v1beta endpoint",
);
assert.equal(
  normalizeGoogleGenerativeLanguageBaseUrl("https://generativelanguage.googleapis.com"),
  "https://generativelanguage.googleapis.com/v1beta",
);
assert.equal(
  normalizeGoogleGenerativeLanguageBaseUrl("https://generativelanguage.googleapis.com/v1beta"),
  "https://generativelanguage.googleapis.com/v1beta",
);
assert.equal(
  normalizeGoogleGenerativeLanguageBaseUrl("https://generativelanguage.googleapis.com/v1?key=legacy#models"),
  "https://generativelanguage.googleapis.com/v1beta",
  "Gemini base URL query and fragment text must not become part of appended model paths",
);
assert.equal(
  googleModelsPageUrl,
  "https://gemini-proxy.example.test/v1beta/models?pageSize=1000&pageToken=next%20page%2Ftoken",
);
assert.equal(
  new URL(googleModelsPageUrl).searchParams.has("key"),
  false,
  "Gemini API keys must stay out of model URLs",
);

// #11903: Google lists Vertex models only in v1beta1 and outside every project. Every address that works for replies
// must find that list, and still build the same reply address.
{
  const google = "https://aiplatform.googleapis.com";
  const project = "/projects/my-project/locations/global";
  const models = "/publishers/google/models";
  for (const [baseUrl, listed, replies] of [
    [`${google}/v1${project}`, google, `${google}/v1${project}`],
    [`${google}/v1${project}/`, google, `${google}/v1${project}`],
    [`${google}/v1beta1${project}`, google, `${google}/v1beta1${project}`],
    [`${google}/v1${project}${models}`, google, `${google}/v1${project}`],
    [`${google}/v1${project}${models}/gemini-x:generateContent`, google, `${google}/v1${project}`],
    [`${google}/v1`, google, `${google}/v1`],
    [
      "https://us-central1-aiplatform.googleapis.com/v1/projects/p/locations/us-central1",
      "https://us-central1-aiplatform.googleapis.com",
      "https://us-central1-aiplatform.googleapis.com/v1/projects/p/locations/us-central1",
    ],
    [
      `https://proxy.example.test/vertex/v1${project}`,
      "https://proxy.example.test/vertex",
      `https://proxy.example.test/vertex/v1${project}`,
    ],
  ] as const) {
    assert.equal(buildGoogleVertexModelUrl(baseUrl, "m", "models"), `${listed}/v1beta1${models}`, baseUrl);
    assert.equal(buildGoogleVertexModelUrl(baseUrl, "m", "countTokens"), `${replies}${models}/m:countTokens`, baseUrl);
  }
}

// Issue #3993 — ComfyUI model fetch must list the DiffusionModels (UNETLoader)
// folder and keep missing loader metadata distinguishable from an empty list.
{
  const { parseComfyLoaderModelNames } =
    await import("../../../packages/server/src/services/connections/model-discovery.js");
  const checkpointInfo = {
    CheckpointLoaderSimple: { input: { required: { ckpt_name: [["sd15.safetensors", "shared.safetensors"]] } } },
  };
  const unetInfo = {
    UNETLoader: {
      input: { required: { unet_name: [["anima.safetensors", "zimage.safetensors", "shared.safetensors"]] } },
    },
  };
  assert.deepEqual(parseComfyLoaderModelNames(checkpointInfo, "CheckpointLoaderSimple", "ckpt_name"), [
    "sd15.safetensors",
    "shared.safetensors",
  ]);
  assert.deepEqual(parseComfyLoaderModelNames(unetInfo, "UNETLoader", "unet_name"), [
    "anima.safetensors",
    "zimage.safetensors",
    "shared.safetensors",
  ]);
  assert.deepEqual(
    parseComfyLoaderModelNames(
      { CheckpointLoaderSimple: { input: { required: { ckpt_name: [[]] } } } },
      "CheckpointLoaderSimple",
      "ckpt_name",
    ),
    [],
    "A genuinely empty checkpoint list must stay a list, not a missing-schema signal",
  );
  assert.equal(
    parseComfyLoaderModelNames({}, "CheckpointLoaderSimple", "ckpt_name"),
    null,
    "Missing checkpoint schema must be reported as null so the route can 502",
  );
  assert.equal(
    parseComfyLoaderModelNames({}, "UNETLoader", "unet_name"),
    null,
    "A ComfyUI build without UNETLoader must be detectable so the route can degrade to checkpoints",
  );
  assert.equal(
    parseComfyLoaderModelNames(
      { CheckpointLoaderSimple: { input: { required: { ckpt_name: ["not-an-array"] } } } },
      "CheckpointLoaderSimple",
      "ckpt_name",
    ),
    null,
    "Malformed options must not be mistaken for an empty model list",
  );
  const checkpointNames = parseComfyLoaderModelNames(checkpointInfo, "CheckpointLoaderSimple", "ckpt_name") ?? [];
  const unetNames = parseComfyLoaderModelNames(unetInfo, "UNETLoader", "unet_name") ?? [];
  assert.deepEqual(
    [...new Set([...checkpointNames, ...unetNames])],
    ["sd15.safetensors", "shared.safetensors", "anima.safetensors", "zimage.safetensors"],
    "Overlapping names across the two folders must be listed once",
  );
}
