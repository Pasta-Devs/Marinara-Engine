// "OpenAI (ChatGPT)" picked from New connection's Image tab left the Images row's model ID empty: the Codex login's
// model list names only text models. It draws with gpt-image-2, so the Images row starts on it.
import assert from "node:assert/strict";

await import("../fixtures/vite-module-shim.js");
const storedItems = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage ??= {
  getItem: (key: string) => storedItems.get(key) ?? null,
  setItem: (key: string, value: string) => void storedItems.set(key, String(value)),
  removeItem: (key: string) => void storedItems.delete(key),
};
const { usesOf } = await import("../../../packages/client/src/components/modals/create-connection/UseForStep.js");
const { CODEX_IMAGE_MODEL } = await import("../../../packages/shared/src/constants/model-lists.js");

const codexTextModels = [
  { id: "gpt-5.5", name: "GPT-5.5" },
  { id: "gpt-5.5-mini", name: "GPT-5.5 mini" },
];
const [chat, images] = usesOf(["chat", "image"], "openai_chatgpt", [], codexTextModels);
assert.equal(chat?.kind, "chat");
assert.equal(images?.kind, "image");
assert.equal(images?.model, CODEX_IMAGE_MODEL, "the Images row starts on gpt-image-2");
assert.equal(images?.typed, undefined, "nothing to type");
// Another service with no image model in its list still offers no Images row of its own.
assert.deepEqual(usesOf(["image"], "custom", [], codexTextModels), []);

console.log("codex-image-use-for: ok");
