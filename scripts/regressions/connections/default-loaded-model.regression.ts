/**
 * The Default model: a chat Model with no model id, on a Connection whose server answers with the model it has
 * loaded (a local or self-hosted engine, or the Grok CLI). It is listed and pickable like any Model there, and its
 * required name is not a setting of its own. On any other Connection an empty chat row stays a hidden anchor.
 */
import assert from "node:assert/strict";
import { groupModelsByAccount } from "../../../packages/client/src/lib/connection-groups.js";
import { modelSubtitle } from "../../../packages/client/src/lib/connection-identity.js";

const { accountAllowsLoadedModel } =
  await import("../../../packages/server/src/services/storage/connection-accounts.storage.js");
const { hasOwnModelSettings } = await import("../../../packages/server/src/services/storage/connections.storage.js");

const account = (id: string, loadedModel: boolean) => ({ id, name: id, state: "ok", loadedModel }) as never;

// A local engine lists its empty chat row as the Default model; a cloud Connection keeps it as a hidden anchor.
const { groups } = groupModelsByAccount(
  [
    { id: "local-default", model: "", provider: "custom", accountId: "local" },
    { id: "local-llama", model: "llama-3-8b", provider: "custom", accountId: "local" },
    { id: "cloud-anchor", model: "", provider: "openai", accountId: "cloud" },
    { id: "cloud-gpt", model: "gpt-5.5", provider: "openai", accountId: "cloud" },
  ],
  [account("local", true), account("cloud", false)],
);
assert.deepEqual(
  groups.map((group) => [group.account.id, group.rows.map((row) => row.id)]),
  [
    ["local", ["local-default", "local-llama"]],
    ["cloud", ["cloud-gpt"]],
  ],
);

// The "whatever is loaded" line follows the Connection's flag, never the row alone: an anchor shown before the
// accounts load (or on a cloud Connection) has no line.
assert.equal(modelSubtitle({ provider: "openai", model: "" }, null, false), "");
assert.notEqual(modelSubtitle({ provider: "custom", model: "" }, null, true), "");
const { standalone } = groupModelsByAccount(
  [{ id: "cloud-anchor", model: "", provider: "openai", accountId: "cloud" }],
  [],
);
assert.deepEqual(
  standalone.map((row) => modelSubtitle(row)),
  [""],
);

// Which Connections may hold a Default model: the same rule the server uses to send no model id.
const allows = (provider: string, baseUrl: string, treatAsLocalEndpoint = "false") =>
  accountAllowsLoadedModel({ provider, baseUrl, treatAsLocalEndpoint });
assert.equal(allows("custom", "http://localhost:5001/v1"), true);
// Ollama's OpenAI endpoint needs a model name: its Connection offers no Default (QC panel 4 #30).
assert.equal(allows("custom", "http://192.168.1.50:11434/v1"), false);
assert.equal(allows("custom", "http://ollama.lan:8000/v1"), false);
assert.equal(allows("openai", "http://127.0.0.1:1234/v1"), true);
assert.equal(allows("custom", "https://api.example.com/v1"), false);
assert.equal(allows("custom", "https://api.example.com/v1", "true"), true);
assert.equal(allows("grok_subscription", ""), true);
assert.equal(allows("anthropic", "https://api.anthropic.com"), false);
assert.equal(allows("image_generation", "http://localhost:7860"), false);

// A Default model needs a name, so naming it is no custom setting; a named catalog model still is.
assert.equal(hasOwnModelSettings({ provider: "custom", model: "", name: "Default", maxContext: 128000 }, null), false);
assert.equal(
  hasOwnModelSettings(
    { provider: "custom", model: "", name: "Default", defaultParameters: '{"temperature":0.4}' },
    null,
  ),
  true,
);
assert.equal(hasOwnModelSettings({ provider: "custom", model: "llama-3-8b", name: "My llama" }, null), true);

// Prompt caching is a setting of the Model's own only where it differs from its service's default: on for OpenRouter.
const cachingRow = (provider: string, enableCaching: string) => ({ provider, model: "m", name: "m", enableCaching });
assert.equal(hasOwnModelSettings(cachingRow("openrouter", "true"), null), false);
assert.equal(hasOwnModelSettings(cachingRow("openrouter", "false"), null), true);
assert.equal(hasOwnModelSettings(cachingRow("anthropic", "true"), null), true);
assert.equal(hasOwnModelSettings(cachingRow("anthropic", "false"), null), false);
// The cache lifetime and depth are settings of the Model's own where caching applies, away from their defaults.
assert.equal(hasOwnModelSettings({ ...cachingRow("openrouter", "true"), cachingAtDepth: 5 }, null), false);
assert.equal(hasOwnModelSettings({ ...cachingRow("openrouter", "true"), cachingAtDepth: 8 }, null), true);
assert.equal(hasOwnModelSettings({ ...cachingRow("openrouter", "true"), anthropicExtendedCacheTtl: true }, null), true);
assert.equal(hasOwnModelSettings({ ...cachingRow("openrouter", "false"), cachingAtDepth: 8 }, null), true);
assert.equal(
  hasOwnModelSettings({ ...cachingRow("custom", "false"), cachingAtDepth: 8, anthropicExtendedCacheTtl: true }, null),
  false,
  "where caching does not apply, its lifetime and depth are not settings",
);

console.log("default-loaded-model: ok");
