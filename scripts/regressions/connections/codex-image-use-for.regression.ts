// Feature discoverability panel (Dec 2026, m-06): "OpenAI (ChatGPT)" picked from New connection's Image tab left the
// Images row's model ID empty and offered the account's text models for it. The Codex login draws with gpt-image-2,
// so the row starts on it, a typed Images ID is offered image models only, and each row's checkbox is named.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

await import("../fixtures/vite-module-shim.js");
const storedItems = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage ??= {
  getItem: (key: string) => storedItems.get(key) ?? null,
  setItem: (key: string, value: string) => void storedItems.set(key, String(value)),
  removeItem: (key: string) => void storedItems.delete(key),
};
const { usesOf } = await import("../../../packages/client/src/components/modals/create-connection/UseForStep.js");
const { CODEX_IMAGE_MODEL, IMAGE_GENERATION_SOURCES } =
  await import("../../../packages/shared/src/constants/model-lists.js");

const codexTextModels = [
  { id: "gpt-5.5", name: "GPT-5.5" },
  { id: "gpt-5.5-mini", name: "GPT-5.5 mini" },
];
const [chat, images] = usesOf(["chat", "image"], "openai_chatgpt", [], codexTextModels);
assert.equal(chat.kind, "chat");
assert.equal(images.kind, "image");
assert.equal(images.model, CODEX_IMAGE_MODEL, "the Images row starts on gpt-image-2, as the docs say");
assert.equal(images.typed, undefined, "nothing to type");
// Another service with no image model in its list still asks for the ID.
assert.deepEqual(usesOf(["image"], "custom", [], codexTextModels), []);

// One name for the one service: the image source is called what its New connection tile is called.
assert.equal(
  IMAGE_GENERATION_SOURCES.find((source: { id: string }) => source.id === "codex_chatgpt")?.name,
  "OpenAI (ChatGPT)",
);

const source = readFileSync(
  new URL("../../../packages/client/src/components/modals/create-connection/UseForStep.tsx", import.meta.url),
  "utf8",
);
assert.match(
  source,
  /<Checkbox[\s\S]{0,400}aria-label=\{t\(jobLabelKey\(JOB\[use\.job\]\)\)\}/u,
  "each row's box is named for its job",
);
assert.match(source, /use\.kind === "image" \? imageIds/u, "a typed Images ID is offered image models only");

console.log("codex-image-use-for: ok");
