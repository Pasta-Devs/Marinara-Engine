// The chats list applies a settings profile to many chats at once (#10603), to calm them down or reset them with the
// Default profile. Its settings (autonomous messages, cross-chat awareness, …) always change, but unless the user asks to
// switch them too, each chat keeps its own Model (with its catalog pick and the settings tied to that Model), its
// prompt preset (with its variable choices) and its persona. An apply without the keep flags still switches them.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-chat-profile-bulk-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { chatPresetsRoutes } = await import("../../../packages/server/src/routes/chat-presets.routes.js");
const { chats } = await import("../../../packages/server/src/db/schema/chats.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.register(chatPresetsRoutes, { prefix: "/api/chat-presets" });

type Row = {
  id: string;
  connectionId: string | null;
  promptPresetId: string | null;
  personaId: string | null;
  metadata: string;
};
const readRow = async (id: string) => ((await db.select().from(chats).where(eq(chats.id, id))) as Row[])[0]!;
const readMeta = async (id: string) => JSON.parse((await readRow(id)).metadata) as Record<string, unknown>;
const inject = async (method: "GET" | "POST" | "PATCH", url: string, payload?: unknown) => {
  const response = await app.inject({ method, url, ...(payload !== undefined && { payload }) });
  assert.ok(response.statusCode < 300, `${method} ${url}: ${response.statusCode} ${response.body}`);
  return response.json();
};
const createChat = async (name: string, own: Partial<Row>, metadata: Record<string, unknown>) => {
  const { id } = await inject("POST", "/api/chats", { name, mode: "conversation", characterIds: [] });
  const current = await readMeta(id);
  await db
    .update(chats)
    .set({ ...own, metadata: JSON.stringify({ ...current, ...metadata }) })
    .where(eq(chats.id, id));
  return id as string;
};

const busy = { autonomousMessages: true, crossChatAwareness: true };
const ownModel = {
  modelOverride: { connectionId: "conn-own", model: "own-catalog-pick" },
  recentModels: [{ connectionId: "conn-own", model: "own-catalog-pick" }],
  chatParameters: { temperature: 0.3 },
  presetChoices: { promptPresetId: "prompt-own", choices: { tone: "dry" } },
};

try {
  const defaultProfile = await inject("GET", "/api/chat-presets/active/conversation");
  assert.equal(defaultProfile.isDefault, true);
  const keep = { keepModel: true, keepPromptPreset: true, keepPersona: true };

  // Reset to Default, keeping each chat's own picks.
  const own = await createChat(
    "Own Model",
    { connectionId: "conn-own", promptPresetId: "prompt-own" },
    {
      ...busy,
      ...ownModel,
      followsMainModel: false,
    },
  );
  const onMain = await createChat(
    "On Main",
    { connectionId: null, promptPresetId: null },
    {
      ...busy,
      followsMainModel: true,
    },
  );
  for (const id of [own, onMain]) await inject("POST", `/api/chat-presets/${defaultProfile.id}/apply/${id}`, keep);

  for (const id of [own, onMain]) {
    const meta = await readMeta(id);
    assert.ok(!meta.autonomousMessages, `${id}: autonomous messages are off`);
    // Cross-chat awareness is on unless set to false (ConnectedChatsSection, generate.routes), so Default leaves it on.
    assert.notEqual(meta.crossChatAwareness, false, `${id}: Default puts cross-chat awareness back to its default, on`);
    assert.equal(meta.appliedChatPresetId, defaultProfile.id, `${id}: the chat follows Default`);
  }
  const ownRow = await readRow(own);
  const ownMeta = await readMeta(own);
  assert.equal(ownRow.connectionId, "conn-own", "the chat keeps its Model");
  assert.equal(ownRow.promptPresetId, "prompt-own", "the chat keeps its prompt preset");
  assert.deepEqual(ownMeta.modelOverride, ownModel.modelOverride, "the chat keeps its catalog pick");
  assert.deepEqual(ownMeta.recentModels, ownModel.recentModels, "the chat keeps its recent picks");
  assert.equal(ownMeta.followsMainModel, false);
  assert.deepEqual(ownMeta.chatParameters, ownModel.chatParameters, "Advanced Parameters stay with another Model");
  assert.deepEqual(ownMeta.presetChoices, ownModel.presetChoices, "the prompt preset keeps its variable choices");
  const mainRow = await readRow(onMain);
  assert.equal(mainRow.connectionId, null, "a chat on Main stays on Main");
  assert.equal((await readMeta(onMain)).followsMainModel, true, "by choice, so no deleted-Model notice");

  // A profile with its own Model, prompt preset and persona: kept unless the user asks to switch them.
  const persona = async (name: string) =>
    (await createCharactersStorage(db).createPersona({ persona: { name, description: "" } }))!.id;
  const ownPersona = await persona("Own persona");
  const profilePersona = await persona("Profile persona");
  const profile = await inject("POST", "/api/chat-presets", {
    name: "Quiet",
    mode: "conversation",
    settings: {
      connectionId: "conn-profile",
      promptPresetId: "prompt-profile",
      personaId: profilePersona,
      metadata: { autonomousMessages: false, crossChatAwareness: false, chatParameters: { temperature: 1.1 } },
    },
  });
  const kept = await createChat(
    "Kept",
    { connectionId: "conn-own", promptPresetId: "prompt-own" },
    {
      ...busy,
      ...ownModel,
    },
  );
  const switched = await createChat(
    "Switched",
    { connectionId: "conn-own", promptPresetId: "prompt-own" },
    {
      ...busy,
      ...ownModel,
    },
  );
  for (const id of [kept, switched]) await inject("PATCH", `/api/chats/${id}`, { personaId: ownPersona });
  await inject("POST", `/api/chat-presets/${profile.id}/apply/${kept}`, keep);
  await inject("POST", `/api/chat-presets/${profile.id}/apply/${switched}`, {});

  const keptRow = await readRow(kept);
  assert.equal(keptRow.connectionId, "conn-own");
  assert.equal(keptRow.promptPresetId, "prompt-own");
  assert.equal(keptRow.personaId, ownPersona, "the chat keeps its persona");
  assert.equal((await readMeta(kept)).autonomousMessages, false, "the profile's settings still apply");
  assert.equal((await readMeta(kept)).crossChatAwareness, false, "a profile with awareness off turns it off");
  assert.deepEqual((await readMeta(kept)).chatParameters, ownModel.chatParameters);

  const switchedRow = await readRow(switched);
  const switchedMeta = await readMeta(switched);
  assert.equal(switchedRow.connectionId, "conn-profile", "without keepModel the profile's Model applies");
  assert.equal(switchedRow.promptPresetId, "prompt-profile", "without keepPromptPreset the profile's preset applies");
  assert.equal(switchedRow.personaId, profilePersona, "without keepPersona the profile's persona applies");
  assert.equal(switchedMeta.modelOverride, undefined, "the old catalog pick goes with the old Model");
  assert.deepEqual(switchedMeta.chatParameters, { temperature: 1.1 });
  assert.equal(switchedMeta.followsMainModel, false);

  // Keeping the Model of a chat already on the profile's Model takes the profile's Advanced Parameters.
  const sameModel = await createChat(
    "Same Model",
    { connectionId: "conn-profile", promptPresetId: null },
    {
      chatParameters: { temperature: 0.3 },
    },
  );
  await inject("POST", `/api/chat-presets/${profile.id}/apply/${sameModel}`, keep);
  assert.deepEqual((await readMeta(sameModel)).chatParameters, { temperature: 1.1 });

  console.log("chat-profile-bulk-apply: ok");
} finally {
  await app.close();
  closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
