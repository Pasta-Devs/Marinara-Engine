// QC panel 4, #6: a SillyTavern preset's response length and context size are not part of the preset (presets hold no
// token limits), but the import report now offers them for a Model: pick one (the Main model first) and Apply, which
// sets that Model's Max output override and context size, with Undo. Nothing is applied on its own.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { presetSizesPatch, presetSizesUndoPatch } = await import("../../../packages/client/src/lib/st-import-report.js");

assert.equal(presetSizesPatch(undefined), null);
assert.equal(presetSizesPatch({ repetitionPenalty: 1.1 }), null, "no sizes, no row");
assert.deepEqual(presetSizesPatch({ maxTokens: 400 }), { maxTokensOverride: 400 });
assert.deepEqual(presetSizesPatch({ maxTokens: 400, maxContext: 16384.7 }), {
  maxTokensOverride: 400,
  maxContext: 16384,
});
assert.equal(presetSizesPatch({ maxTokens: 0 }), null, "a zero length is not applied");

// Undo puts back exactly the fields Apply changed.
assert.deepEqual(presetSizesUndoPatch({ maxTokensOverride: 400 }, { maxTokensOverride: null, maxContext: 32768 }), {
  maxTokensOverride: null,
});
assert.deepEqual(
  presetSizesUndoPatch({ maxTokensOverride: 400, maxContext: 8192 }, { maxTokensOverride: 2048, maxContext: 32768 }),
  { maxTokensOverride: 2048, maxContext: 32768 },
);

// The report row: inline in the report (no window of its own), with a Model picker that starts on the Main model,
// and Apply. Only chat Models are offered.
const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react") as typeof import("react");
const { renderToStaticMarkup } = requireClient("react-dom/server") as typeof import("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { QueryClient, QueryClientProvider } =
  (await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js")) as typeof import("@tanstack/react-query");
const { connectionKeys } = await import("../../../packages/client/src/hooks/use-connections.js");
const { PresetSizesApply } = await import("../../../packages/client/src/components/modals/ImportPresetModal.js");
const renderRow = (connections: Array<Record<string, unknown>>) => {
  const queryClient = new QueryClient();
  queryClient.setQueryData(connectionKeys.list(), connections);
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(PresetSizesApply, { patch: { maxTokensOverride: 400 } }),
    ),
  );
};
const row = renderRow([
  { id: "spare", name: "Spare model", provider: "openai", isDefault: "false" },
  { id: "main", name: "Main model", provider: "openai", isDefault: "true" },
]);
assert.match(row, /data-preset-sizes-apply=""/u);
assert.match(row, /ui\.import\.streport\.applySizes\.apply/u);
assert.match(row, /role="combobox"[^>]*data-value="main"/u, "the picker starts on the Main model, not the first one");
assert.doesNotMatch(row, /role="dialog"/u, "not a window of its own");
assert.equal(renderRow([]), "", "no Model, no row");
console.log("preset-sizes-apply regression passed");
