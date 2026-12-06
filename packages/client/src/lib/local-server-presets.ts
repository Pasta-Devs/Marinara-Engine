// The servers people run themselves that the Add account list names (Connections › New connection).

/**
 * A server you run, as its own tile: one tap fills its usual address. All speak the OpenAI chat API, so each is an
 * OpenAI-compatible address; the context size and sampler names come from the server itself, not from the preset.
 * `aliases`: other words people search for. `keyHelp`: the server asks for a key out of the box, so the key field
 * comes up front with this line (an en.json key) on where to find it. Brand names are not translated.
 */
export type LocalPreset = { label: string; url: string; aliases?: string; keyHelp?: string };
export const LOCAL_PRESETS: LocalPreset[] = [
  { label: "Ollama", url: "http://localhost:11434/v1" },
  { label: "LM Studio", url: "http://localhost:1234/v1", aliases: "lmstudio" },
  { label: "KoboldCpp", url: "http://localhost:5001/v1", aliases: "kobold" },
  { label: "llama.cpp", url: "http://localhost:8080/v1", aliases: "llamacpp llama-server llama server" },
  // TabbyAPI makes a key on first start (api_tokens.yml) and refuses requests without it.
  {
    label: "TabbyAPI",
    url: "http://localhost:5000/v1",
    aliases: "tabby exllama exl2 exl3",
    keyHelp: "connections.add.tabbyKeyHelp",
  },
  { label: "vLLM", url: "http://localhost:8000/v1", aliases: "vllm" },
  // Started with --api, its OpenAI-compatible API answers at /v1 on port 5000.
  {
    label: "text-generation-webui",
    url: "http://localhost:5000/v1",
    aliases: "oobabooga ooba textgen text generation webui",
  },
];
/** What a self-hosted tile answers to in a search: its name, its other names and the words every one answers to. */
export const localPresetSearchText = (preset: LocalPreset) =>
  `${preset.label} ${preset.aliases ?? ""} local self-hosted self hosted`;
/** The groups the first-run Add account list shows on the Text tab: Recommended, then Self-hosted (p4). */
export const FIRST_RUN_GROUPS = ["popular", "local"];
export const localPresetOf = (label: string | null | undefined) =>
  LOCAL_PRESETS.find((preset) => preset.label === label) ?? null;
