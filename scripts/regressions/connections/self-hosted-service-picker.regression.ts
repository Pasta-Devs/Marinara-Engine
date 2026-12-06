// Feature discoverability panel (Dec 2026, p4 suggestions): servers people run themselves were hidden behind
// "Show all services" on the first-run Add account list, and TabbyAPI, vLLM and text-generation-webui had no tile.
// - the first-run Text list shows Self-hosted (on your computer or network) under Recommended, as compact chips;
// - TabbyAPI (5000, key up front), vLLM (8000) and text-generation-webui (5000, /v1) prefill their address;
// - "tabby", "vllm", "ooba", "oobabooga" and "text-generation-webui" find them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const dir = "packages/client/src/components/modals/create-connection";
const shared = read(`${dir}/shared.tsx`);
const list = read(`${dir}/ServiceListStep.tsx`);
const access = read(`${dir}/AccessStep.tsx`);
const en = JSON.parse(read("packages/client/src/localization/locales/en.json")) as Record<string, string>;

// The preset table, evaluated as written (shared.tsx itself pulls in Vite-only icon code).
const start = shared.indexOf("export const LOCAL_PRESETS: LocalPreset[] = ");
assert.ok(start >= 0, "LOCAL_PRESETS is typed LocalPreset[]");
const literal = shared.slice(shared.indexOf("[", start), shared.indexOf("\n];", start) + 2);
type Preset = { label: string; url: string; aliases?: string; keyHelp?: string };
const presets = new Function(`return ${literal}`)() as Preset[];
const search = /export const LOCAL_PRESET_SEARCH = "([^"]+)";/u.exec(shared)?.[1];
assert.ok(search, "every self-hosted tile answers to shared search words");
const byLabel = new Map(presets.map((preset) => [preset.label, preset]));
for (const [label, url] of [
  ["Ollama", "http://localhost:11434/v1"],
  ["LM Studio", "http://localhost:1234/v1"],
  ["KoboldCpp", "http://localhost:5001/v1"],
  ["llama.cpp", "http://localhost:8080/v1"],
  ["TabbyAPI", "http://localhost:5000/v1"],
  ["vLLM", "http://localhost:8000/v1"],
  ["text-generation-webui", "http://localhost:5000/v1"],
] as const)
  assert.equal(byLabel.get(label)?.url, url, `${label} fills ${url}`);

// The list's own match: the preset's label, its aliases and the shared words.
assert.match(list, /matches\(`\$\{preset\.label\} \$\{preset\.aliases \?\? ""\} \$\{LOCAL_PRESET_SEARCH\}`\)/u);
const found = (needle: string) =>
  presets
    .filter((preset) => `${preset.label} ${preset.aliases ?? ""} ${search}`.toLowerCase().includes(needle))
    .map((preset) => preset.label);
assert.deepEqual(found("tabby"), ["TabbyAPI"]);
assert.deepEqual(found("vllm"), ["vLLM"]);
assert.deepEqual(found("ooba"), ["text-generation-webui"]);
assert.deepEqual(found("oobabooga"), ["text-generation-webui"]);
assert.deepEqual(found("text-generation-webui"), ["text-generation-webui"]);
assert.equal(found("self-hosted").length, presets.length);

// TabbyAPI needs a key by default: its key field comes under the address with a line on where to find it.
const tabby = byLabel.get("TabbyAPI")!;
assert.ok(tabby.keyHelp && en[tabby.keyHelp]?.includes("api_tokens.yml"));
for (const label of ["Ollama", "LM Studio", "KoboldCpp", "llama.cpp", "vLLM", "text-generation-webui"])
  assert.equal(byLabel.get(label)!.keyHelp, undefined, `${label} keeps the optional key in the back`);
assert.match(access, /const presetNeedsKey = !!preset\?\.keyHelp;/u);
assert.match(access, /\{props\.isLocal && \(failure === "key" \|\| presetNeedsKey\) && keyField\(true\)\}/u);
assert.match(access, /\{props\.isLocal && failure !== "key" && !presetNeedsKey && keyField\(true\)\}/u);
assert.match(access, /optional && !presetNeedsKey \? "connections\.add\.apiKeyOptional" : "connections\.add\.apiKey"/u);

// The first-run short list keeps Self-hosted beside Recommended; "Show all" counts only the rest.
assert.match(list, /const SHORT_GROUPS = \["popular", "local"\];/u);
assert.match(list, /!shortList \|\| SHORT_GROUPS\.includes\(group\.id\)/u);
assert.match(list, /visible\.filter\(\(tile\) => !SHORT_GROUPS\.includes\(tile\.group \?\? ""\)\)\.length/u);
assert.match(list, /shortList && group\.id === "local" \?/u, "the short list shows them as chips");
assert.match(list, /local: "Self-hosted"/u);
assert.equal(en["connections.add.selfHostedNote"], "On your computer or network");

// Touch: the chips are full-size targets on phones and tablets.
const mobile = read("packages/client/src/styles/overhaul-mobile.css");
assert.match(mobile, /\.ov-add-sheet \.ov-add-list__chip \{\s*height: 2\.75rem;/u);

const doc = read("docs/connections/local-self-hosted.md");
for (const name of ["**TabbyAPI**", "**vLLM**", "**text-generation-webui**", "`oobabooga`", "api_tokens.yml"])
  assert.ok(doc.includes(name), `local-self-hosted.md names ${name}`);
assert.ok(!doc.includes("Show all services"), "the walkthrough no longer sends people to Show all services");

console.log("self-hosted-service-picker: ok");
