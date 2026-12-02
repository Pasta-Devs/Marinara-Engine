/**
 * A connection whose catalog and server report no context size gets an assumed 32K, not 128K: a self-hosted server
 * often runs with far less, and a too-large guess lets the server cut the prompt itself. A 128000 already saved (or
 * typed, or exported) is kept as it is; both values read as "possibly assumed" on a server of your own.
 */
import assert from "node:assert/strict";
import {
  DEFAULT_CONNECTION_MAX_CONTEXT,
  DEFAULT_GENERATION_PARAMS,
  LEGACY_DEFAULT_CONNECTION_MAX_CONTEXT,
  createConnectionSchema,
  isAssumedConnectionMaxContext,
} from "../../../packages/shared/src/index.js";

const { applyChatModelOverride } =
  await import("../../../packages/server/src/services/generation/connection-resolution.js");
const { normalizeImportedConnectionEntry } = await import("../../../packages/client/src/lib/connection-transfer.js");

assert.equal(DEFAULT_CONNECTION_MAX_CONTEXT, 32768);
assert.equal(LEGACY_DEFAULT_CONNECTION_MAX_CONTEXT, 128000);

// A new connection that names no context gets 32K.
const created = createConnectionSchema.parse({ name: "Local", provider: "custom", model: "m" });
assert.equal(created.maxContext, 32768);
// A deliberate 128000 is kept.
assert.equal(
  createConnectionSchema.parse({ name: "Local", provider: "custom", model: "m", maxContext: 128000 }).maxContext,
  128000,
);

// Both the new and the old fallback read as possibly assumed; any other size is the server's or the user's.
assert.equal(isAssumedConnectionMaxContext(32768), true);
assert.equal(isAssumedConnectionMaxContext(128000), true);
assert.equal(isAssumedConnectionMaxContext(8192), false);
assert.equal(isAssumedConnectionMaxContext(undefined), false);

// A per-chat catalog pick with no catalog context runs at 32K; one with a context keeps it.
const conn = { id: "c1", name: "Local", model: "a", maxContext: 128000 };
assert.equal(applyChatModelOverride(conn, { connectionId: "c1", model: "b" } as never).maxContext, 32768);
assert.equal(
  applyChatModelOverride(conn, { connectionId: "c1", model: "b", maxContext: 128000 } as never).maxContext,
  128000,
);

// An imported Model without a context gets 32K; an exported 128000 comes back as 128000.
assert.equal(
  normalizeImportedConnectionEntry({ name: "X", provider: "custom", model: "m" })?.connection.maxContext,
  32768,
);
assert.equal(
  normalizeImportedConnectionEntry({ name: "X", provider: "custom", model: "m", maxContext: 128000 })?.connection
    .maxContext,
  128000,
);

// Presets keep their own 128K cap: lowering it would cut cloud models to 32K.
assert.equal(DEFAULT_GENERATION_PARAMS.maxContext, 128000);

console.log("default context size: ok");
