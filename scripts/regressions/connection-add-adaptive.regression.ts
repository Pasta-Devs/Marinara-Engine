// regression-layout: source-path the Add window's service table and type filter are compiled and run, not matched as
// text: ProviderIcon's Vite import.meta.glob keeps shared.tsx from importing in Node.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as sharedPackage from "../../packages/shared/src/index.js";
import { buildOfflineModelIndex } from "../../packages/client/src/lib/add-model-search.js";
import { JOB } from "../../packages/client/src/lib/connection-jobs.js";
import {
  isAddService,
  jobsForAddedKinds,
  missingAddJobs,
  musicRowFields,
} from "../../packages/client/src/lib/connection-add-adaptive.js";

assert.deepEqual(jobsForAddedKinds(["image"]), ["images"]);
assert.deepEqual(jobsForAddedKinds(["voice"]), ["voice"]);
assert.deepEqual(jobsForAddedKinds(["decision"]), ["decision"]);
assert.deepEqual(jobsForAddedKinds([]), []);
assert(jobsForAddedKinds(["chat", "image"]).includes("main"));
assert(jobsForAddedKinds(["chat", "image"]).includes("images"));
assert(!jobsForAddedKinds(["chat"]).includes("voice"));
assert(!jobsForAddedKinds(["chat"]).includes("images"));

for (const container of ["audio", "decision", "image_generation", "video_generation"]) assert(!isAddService(container));
for (const service of ["audio:elevenlabs", "audio:pockettts", "openai", "xai", "nanogpt", "media:comfyui"])
  assert(isAddService(service));

const missing = missingAddJobs(
  [
    { provider: "openai", isDefault: "true", defaultForAgents: true },
    { provider: "image_generation", defaultForAgents: true },
  ],
  { mariConnectionId: "mari", visionConnectionId: "vision" },
  "embedding",
);
assert(!missing.includes("main"));
assert(!missing.includes("agents"));
assert(!missing.includes("images"));
assert(!missing.includes("mari"));
assert(!missing.includes("vision"));
assert(!missing.includes("embeddings"));
assert(missing.includes("voice"), "a chat Agents flag does not fill Voice");
assert(missing.includes("video"), "an image flag does not fill Video");
assert(missing.includes("decision"));
assert(missingAddJobs([], undefined).includes("embeddings"));
assert.deepEqual(missingAddJobs([{ provider: "image_generation" }], undefined), [
  "main",
  "agents",
  "mari",
  "images",
  "video",
  "voice",
  "decision",
  "embeddings",
  "vision",
]);

const { GENERATIVE_AUDIO_DEFAULTS, GENERATIVE_AUDIO_SOURCES } = sharedPackage;
// Add account's Music services (#10194), from the real service table with its React parts stubbed.
const addWindow = (file: string) =>
  readFileSync(
    new URL(`../../packages/client/src/components/modals/create-connection/${file}`, import.meta.url),
    "utf8",
  );
const table = { exports: {} as Record<string, any> };
const realModules: Record<string, unknown> = {
  "@marinara-engine/shared": sharedPackage,
  "../../../lib/connection-jobs": { JOB },
  "../../../lib/add-model-search": { buildOfflineModelIndex },
};
new Function(
  "require",
  "module",
  "exports",
  ts.transpileModule(addWindow("shared.tsx"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText,
)((id: string) => realModules[id] ?? new Proxy({}, { get: () => () => null }), table, table.exports);
const { kindsOf, mediaBackendOf, JOB_PROVIDER, NATIVE_DECISION_SOURCE, SEARCH_ALIASES, SERVICE_GROUPS } = table.exports;
const list = addWindow("ServiceListStep.tsx");
const typesOf = new Function(
  "kindsOf",
  "NATIVE_DECISION_SOURCE",
  "mediaBackendOf",
  ts.transpile(`${list.slice(list.indexOf("const TYPES ="), list.indexOf("const TILE =")).replace("export ", "")}
return typesOf;`),
)(kindsOf, NATIVE_DECISION_SOURCE, mediaBackendOf);
const musicTiles = ["music:elevenlabs", "music:sunoapi", "music:custom"];
assert.deepEqual(
  musicTiles.map((id) => mediaBackendOf(id)?.source),
  [...GENERATIVE_AUDIO_SOURCES],
);
for (const id of musicTiles) {
  assert.deepEqual(kindsOf(id), ["music"], `${id} is a Music service`);
  assert.deepEqual(typesOf(id), ["music"], `the Music filter lists ${id}`);
  assert.equal(JOB_PROVIDER[mediaBackendOf(id).job], "audio_generation");
  for (const word of ["music", "sound effects", "sfx"]) assert(SEARCH_ALIASES[id].includes(word), `${id}: ${word}`);
}
assert.deepEqual(
  [mediaBackendOf("music:elevenlabs").name, mediaBackendOf("music:sunoapi").name],
  ["ElevenLabs", "SunoAPI"],
);
const groupOf = (id: string) => SERVICE_GROUPS.find((group: { services: string[] }) => group.services.includes(id))?.id;
assert.deepEqual(musicTiles.map(groupOf), ["all", "all", "local"], "a compatible server sits with self-hosted ones");
// The created Model: music and sound effects on (SunoAPI music waits for its callback URL), the first the default.
assert.deepEqual(musicRowFields("sunoapi", []), {
  provider: "audio_generation",
  audioGenerationSource: "sunoapi",
  model: GENERATIVE_AUDIO_DEFAULTS.sunoapi.model,
  audioSoundEffectsModel: GENERATIVE_AUDIO_DEFAULTS.sunoapi.soundEffectsModel,
  audioMusic: false,
  audioSoundEffects: true,
  defaultForAgents: true,
});
const eleven = musicRowFields("elevenlabs", [{ provider: "audio_generation", defaultForAgents: "true" }]);
assert.equal(eleven.audioGenerationSource, "elevenlabs");
assert.equal(eleven.audioMusic && eleven.audioSoundEffects, true);
assert(!("defaultForAgents" in eleven), "a later account leaves the default alone");
assert(!("defaultForAgents" in musicRowFields("custom", [{ provider: "audio_generation", fallbackForAgents: true }])));
assert.equal(musicRowFields("custom", []).audioSoundEffectsModel, null);
// Only a usable Music & Sound Effects default counts: a speech default or one waiting for import review does not.
for (const other of [
  { provider: "audio", defaultForAgents: true },
  { provider: "audio_generation", defaultForAgents: true, profileImportReviewRequired: true },
])
  assert.equal(musicRowFields("elevenlabs", [other]).defaultForAgents, true, JSON.stringify(other));

console.log("connection-add-adaptive regression passed");
