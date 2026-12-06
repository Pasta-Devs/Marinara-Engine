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

// The New connection window's Use for step for a server whose list has text models only: the Images row asks for a
// typed ID and is offered no model from that list, and each row's checkbox is named for its job alone.
{
  const { createRequire } = await import("node:module");
  const clientRequire = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
  const React = clientRequire("react");
  (globalThis as { React?: unknown }).React = React;
  const { renderToStaticMarkup } = clientRequire("react-dom/server");
  const { I18nextProvider } = await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
  const { QueryClient, QueryClientProvider } =
    await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
  const { UseForStep } = await import("../../../packages/client/src/components/modals/create-connection/UseForStep.js");
  const { connectionKeys } = await import("../../../packages/client/src/hooks/use-connections.js");
  const en = JSON.parse(
    readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
  ) as Record<string, string>;
  const i18n = clientRequire("i18next").createInstance();
  await i18n.init({ lng: "en", keySeparator: false, nsSeparator: false, resources: { en: { translation: en } } });
  const client = new QueryClient();
  client.setQueryData(connectionKeys.list(), []);
  client.setQueryData(connectionKeys.models("conn"), {
    models: [
      { id: "llama-3.3-70b", name: "Llama 3.3 70B" },
      { id: "qwen3-32b", name: "Qwen3 32B" },
    ],
  });
  const html: string = renderToStaticMarkup(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(
        QueryClientProvider,
        { client },
        React.createElement(UseForStep, {
          target: { accountId: "acc", connectionId: "conn", fresh: true },
          service: "custom",
          accounts: [{ id: "acc", provider: "custom", name: "Home server" }],
          accountName: "Home server",
          serviceName: (service: string) => service,
          onFinish() {},
        }),
      ),
    ),
  );
  const row = (job: string) => {
    const start = html.indexOf(`data-add-connection-use="${job}"`);
    assert.ok(start >= 0, `a ${job} row is drawn`);
    return html.slice(start, html.indexOf("</label>", start));
  };
  const images = row("images");
  assert.match(images, /<input type="checkbox"[^>]*aria-label="Images"/u, "the Images box is named for its job");
  assert.match(row("main"), /<input type="checkbox"[^>]*aria-label="Main"/u, "the Main box is named for its job");
  assert.match(images, new RegExp(`aria-label="${en["connections.add.modelIdLabel"]}"`, "u"), "the ID is typed");
  assert.doesNotMatch(images, /llama-3\.3-70b|qwen3-32b|<datalist/u, "a typed Images ID is offered no text model");
}

console.log("codex-image-use-for: ok");
