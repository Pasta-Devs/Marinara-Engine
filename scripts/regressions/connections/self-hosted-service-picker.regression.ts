// Feature discoverability panel (Dec 2026, p4 suggestions): servers people run themselves were hidden behind
// "Show all services" on the first-run Add account list, and TabbyAPI, vLLM and text-generation-webui had no tile.
// - the first-run Text list shows Self-hosted under Recommended;
// - TabbyAPI (5000, key up front), vLLM (8000) and text-generation-webui (5000, /v1) prefill their address;
// - "tabby", "vllm", "ooba", "oobabooga" and "text-generation-webui" find them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FIRST_RUN_GROUPS,
  LOCAL_PRESETS,
  localPresetOf,
  localPresetSearchText,
} from "../../../packages/client/src/lib/local-server-presets.js";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const en = JSON.parse(read("packages/client/src/localization/locales/en.json")) as Record<string, string>;

for (const [label, url] of [
  ["Ollama", "http://localhost:11434/v1"],
  ["LM Studio", "http://localhost:1234/v1"],
  ["KoboldCpp", "http://localhost:5001/v1"],
  ["llama.cpp", "http://localhost:8080/v1"],
  ["TabbyAPI", "http://localhost:5000/v1"],
  ["vLLM", "http://localhost:8000/v1"],
  ["text-generation-webui", "http://localhost:5000/v1"],
] as const)
  assert.equal(localPresetOf(label)?.url, url, `${label} fills ${url}`);

// The list matches what people type against each tile's search text, as ServiceListStep does.
const found = (needle: string) =>
  LOCAL_PRESETS.filter((preset) => localPresetSearchText(preset).toLowerCase().includes(needle)).map(
    (preset) => preset.label,
  );
assert.deepEqual(found("tabby"), ["TabbyAPI"]);
assert.deepEqual(found("vllm"), ["vLLM"]);
assert.deepEqual(found("ooba"), ["text-generation-webui"]);
assert.deepEqual(found("oobabooga"), ["text-generation-webui"]);
assert.deepEqual(found("text-generation-webui"), ["text-generation-webui"]);
assert.equal(found("self-hosted").length, LOCAL_PRESETS.length);

// TabbyAPI needs a key by default: its key field comes under the address, with a line on where to find it.
const tabby = localPresetOf("TabbyAPI")!;
assert.ok(tabby.keyHelp && en[tabby.keyHelp]?.includes("api_tokens.yml"));
for (const preset of LOCAL_PRESETS.filter((entry) => entry !== tabby))
  assert.equal(preset.keyHelp, undefined, `${preset.label} keeps the optional key in the back`);

// The first-run list keeps Self-hosted beside Recommended; "Show all services" counts only the rest.
assert.deepEqual(FIRST_RUN_GROUPS, ["popular", "local"]);
assert.equal(en["connections.add.selfHostedNote"], "On your computer or network");

const doc = read("docs/connections/local-self-hosted.md");
for (const name of ["**TabbyAPI**", "**vLLM**", "**text-generation-webui**", "`oobabooga`", "api_tokens.yml"])
  assert.ok(doc.includes(name), `local-self-hosted.md names ${name}`);
assert.ok(!doc.includes("Show all services"), "the walkthrough no longer sends people to Show all services");

console.log("self-hosted-service-picker: ok");
