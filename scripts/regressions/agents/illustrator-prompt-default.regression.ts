import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// #10800: an empty Prompt Model writes Illustrator prompts with the Illustrator's own Model, then the agents default,
// then the chat's, on every path: Illustrator runs and selfies, videos, composer pictures and gallery rewrites.
const dir = mkdtempSync(join(tmpdir(), "marinara-illustrator-prompt-default-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { resolveAgentConnectionRequest, resolveIllustratorPromptDefaultConnectionId } =
  await import("../../../packages/server/src/services/generation/agent-resolution.js");

try {
  const db = await getDB();
  const connections = createConnectionsStorage(db);
  const create = async (name: string) => {
    const row = await connections.create({
      name,
      provider: "custom",
      baseUrl: "http://127.0.0.1:1/v1",
      apiKey: "k",
      model: name,
    });
    assert.ok(row);
    return row.id;
  };
  const main = await create("main");
  const agentsDefault = await create("agents");
  const chatOwn = await create("chat-own");
  const illustratorOwn = await create("illustrator-own");
  const promptPick = await create("prompt-pick");
  await connections.update(main, { isDefault: "true" });
  await connections.update(agentsDefault, { defaultForAgents: "true" });

  // Illustrator runs: the chat's pick, the agent's own, then the agents default (it used to skip the default).
  const run = (configuredConnectionId: string | null, chatMetadata: Record<string, unknown> = {}) =>
    resolveAgentConnectionRequest({
      agentType: "illustrator",
      configuredConnectionId,
      defaultAgentConnectionId: agentsDefault,
      chatMetadata,
      localSidecarAvailable: false,
    });
  assert.equal(run(null), agentsDefault, "An Illustrator without a Model of its own uses the agents default");
  assert.equal(run(illustratorOwn), illustratorOwn, "The Illustrator's own Model comes before the agents default");
  assert.equal(run(illustratorOwn, { illustratorPromptConnectionId: promptPick }), promptPick, "The chat's pick wins");

  // Selfies, videos, composer pictures, gallery rewrites: the same order, ending at the chat's Model.
  const fallback = (chatConnectionId: string | null) =>
    resolveIllustratorPromptDefaultConnectionId({ db, chatConnectionId });
  assert.equal(await fallback(chatOwn), agentsDefault, "Selfie prompts use the agents default, not the chat's Model");

  const agents = createAgentsStorage(db);
  const illustrator = await agents.create({
    type: "illustrator",
    name: "Illustrator",
    phase: "post_processing",
    connectionId: illustratorOwn,
    settings: { enabledTools: [] },
  });
  assert.ok(illustrator);
  assert.equal(await fallback(chatOwn), illustratorOwn, "Selfie prompts use the Illustrator's own Model first");

  await agents.update(illustrator.id, { connectionId: null });
  await connections.update(agentsDefault, { defaultForAgents: "false" });
  assert.equal(await fallback(chatOwn), chatOwn, "Without an agents default the chat's Model writes");
  assert.equal(await fallback(null), null, "A chat that follows Main leaves Main to the prompt runtime");

  // The Illustrator may run on a local model. Without one set up, its prompts fail here rather than
  // leave the device through the remote Agents fallback (#10801 review).
  const { resolveIllustratorPromptRuntime } =
    await import("../../../packages/server/src/services/generation/illustrator-prompt-runtime.js");
  const { LOCAL_SIDECAR_CONNECTION_ID, UTILITY_SIDECAR_CONNECTION_ID } =
    await import("../../../packages/shared/dist/index.js");
  const remote = await connections.getWithKey(agentsDefault);
  const runtime = (defaultConnectionId: string) =>
    resolveIllustratorPromptRuntime({
      chatMetadata: {},
      defaultConnection: null,
      defaultConnectionId,
      connections: { getWithKey: async () => null, getFallbackForAgents: async () => remote },
      resolveBaseUrl: () => "http://127.0.0.1:1/v1",
    });
  await assert.rejects(runtime(LOCAL_SIDECAR_CONNECTION_ID), /no local model is set up/);
  await assert.rejects(runtime(UTILITY_SIDECAR_CONNECTION_ID), /not set to serve the Illustrator/);
  console.log("Illustrator prompts fall back the same way on every path.");
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
