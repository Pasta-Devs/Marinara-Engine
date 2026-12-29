// regression-layout: source-path the Add window's service table and type filter are compiled and run, not matched as
// text: ProviderIcon's Vite import.meta.glob keeps shared.tsx from importing in Node.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import * as sharedPackage from "../../packages/shared/src/index.js";
import { JOB, jobAddKind, rowJobs } from "../../packages/client/src/lib/connection-jobs.js";
import { musicRowFields } from "../../packages/client/src/lib/connection-add-adaptive.js";

// The Add window opens on the kind a job needs, and a Model can take only the jobs of its own kind.
assert.deepEqual((["main", "images", "video", "voice", "decision", "stt"] as const).map(jobAddKind), [
  "chat",
  "image",
  "video",
  "voice",
  "decision",
  undefined,
]);
const jobsOf = (provider: string) => rowJobs({ provider }).map((job) => job.key);
assert.deepEqual(jobsOf("openai"), ["main", "agents"]);
assert.deepEqual(jobsOf("image_generation"), ["images"]);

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
// A picture service that ended isn't offered any more; the Connections that have it keep their service.
for (const id of ["media:stability", "media:togetherai"]) {
  assert.equal(groupOf(id), undefined, `${id} is no longer offered`);
  assert.deepEqual(kindsOf(id), ["image"]);
}
assert.equal(groupOf("media:fal"), "all");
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
