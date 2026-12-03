// QC panel 4, #5: AIO > Inspect's "Settings sent" lists what the request carries.
// - The samplers set on the Model (DRY, repetition penalty…) and the stop strings are in the dry run's parameters.
// - Thinking is not reported while the reasoning level's Send switch is off.
// - Inspect's line names each sampler with its value and the stop strings; Peek shows its settings line on phones.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-inspect-sent-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { registerDryRunRoute } = await import("../../../packages/server/src/routes/generate/dry-run-route.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(async (scoped) => registerDryRunRoute(scoped), { prefix: "/api/generate" });
try {
  const connections = createConnectionsStorage(db);
  const connection = await connections.create({
    name: "Kobold",
    provider: "custom",
    baseUrl: "http://127.0.0.1:5001/v1",
    model: "mock-rp-70b",
    apiKey: "",
    maxContext: 32768,
  });
  await connections.updateDefaultParameters(connection.id, {
    minP: 0.05,
    reasoningEffort: "high",
    stopSequences: ["\nUser:"],
    managedCustomParameters: { "builtin:dry_multiplier": { enabled: true, value: 0.8 } },
    enabledParameters: { minP: true, maxTokens: true, reasoningEffort: false },
  });
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Inspect", mode: "roleplay", characterIds: [], connectionId: connection.id });
  const response = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: chat.id, returnPrompt: true, skipPreset: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  const { parameters } = JSON.parse(response.body) as { parameters: Record<string, unknown> };
  assert.equal(parameters.minP, 0.05);
  assert.deepEqual(parameters.customParameters, { dry_multiplier: 0.8 }, "the Model's samplers are listed");
  assert.deepEqual(parameters.stop, ["\nUser:"], "and its stop strings");
  assert.equal(parameters.enableThinking, undefined, "no Thinking while the reasoning level is not sent");
  assert.equal(parameters.reasoningEffort, undefined);
} finally {
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}

// Inspect names each sampler with its value, and the stop strings.
const consoleSource = readFileSync(
  new URL("../../../packages/client/src/components/overhaul/prompt-viewer/prompt-viewer-console.ts", import.meta.url),
  "utf8",
);
const start = consoleSource.indexOf("function describeSentSettings(p) {");
const end = consoleSource.indexOf("\n}\n", start) + 2;
const describeSentSettings = new Function(`${consoleSource.slice(start, end)}; return describeSentSettings;`)() as (
  p: Record<string, unknown>,
) => string;
assert.equal(
  describeSentSettings({
    topP: 1,
    topK: 0,
    minP: 0.05,
    customParameters: { dry_multiplier: 0.8 },
    stop: ["\nUser:"],
  }),
  'Settings sent: Min P 0.05 · dry_multiplier 0.8 · Stop 1 ("\\nUser:")',
);

// Peek on phones and tablets shows the settings line under its header, not only inside the "All parts" sheet.
const peek = readFileSync(
  new URL("../../../packages/client/src/components/chat/PeekPromptModal.tsx", import.meta.url),
  "utf8",
);
assert.match(peek, /ovMobile && paramPills\.length > 0 \? \(\s*<p className="ov-peek__params"/);
assert.match(peek, /!ovMobile && paramPills\.length > 0/);
const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");
assert.match(css, /\.ov-peek__model \{\s*min-width: 6rem;/, "a long finish reason no longer squeezes the model away");
console.log("inspect-sent-settings regression passed");
