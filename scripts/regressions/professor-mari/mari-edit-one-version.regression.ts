// One card Version per Professor Mari edit. A Mari reply that saves a card in several steps keeps ONE
// Version (the card before her edit), not one per step; the finished card is the current card. Saves made
// outside a Mari run (the mari CLI on its own) keep one Version each, as before.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const storageDir = mkdtempSync(join(tmpdir(), "marinara-mari-one-version-"));
const previousStorageDir = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = storageDir;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
try {
  const db = await getDB();
  const { createAppSettingsStorage } =
    await import("../../../packages/server/src/services/storage/app-settings.storage.js");
  await createAppSettingsStorage(db).set("mari-runtime", "classic");
  const { ProfessorMariWorkspaceService } =
    await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
  const { MariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");
  const { beginMariEditRun, endMariEditRun } =
    await import("../../../packages/server/src/services/mari-db/mari-edit-runs.js");
  const { setSkillGateEnabled } =
    await import("../../../packages/server/src/services/professor-mari/workspace-commands.js");
  setSkillGateEnabled(false);
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  const { mariWorkspaceSessionId } = await import("../../../packages/shared/src/index.js");
  const mariDb = new MariDbService(db);
  const characters = createCharactersStorage(db);

  async function makeCard(name: string) {
    const created = await mariDb.executeAction({
      action: "character.create",
      data: { name, description: "Original" },
      apply: true,
    });
    assert.equal(created.ok, true, JSON.stringify(created));
    return String((created.summary?.preview?.[0] as { id?: string })?.id);
  }
  const update = (characterId: string, patch: Record<string, string>, sessionId?: string) =>
    mariDb.executeAction({ action: "character.update", characterId, patch, apply: true, sessionId });
  const mariVersions = async (characterId: string) =>
    (await characters.listVersions(characterId)).filter(
      (version: { source?: string | null }) => version.source === "professor-mari-workspace",
    );
  const versionData = (version: { data: unknown }) =>
    (typeof version.data === "string" ? JSON.parse(version.data) : version.data) as Record<string, unknown>;

  // 1. Several saves inside one open run keep one Version: the card before the run.
  {
    const id = await makeCard("One run");
    const session = "mari-one-version-session";
    const token = beginMariEditRun(session);
    assert.equal((await update(id, { description: "Step one" }, session)).ok, true);
    assert.equal((await update(id, { personality: "Step two" }, session)).ok, true);
    assert.equal((await update(id, { description: "Step three" }, session)).ok, true);
    const versions = await mariVersions(id);
    assert.equal(versions.length, 1, "one Mari edit keeps one Version, not one per save");
    assert.equal(versionData(versions[0]!).description, "Original", "the Version is the card before her edit");
    endMariEditRun(session, token);

    // A new run (her next reply) keeps its own Version: the card as the last run left it.
    const next = beginMariEditRun(session);
    await update(id, { description: "Next run one" }, session);
    await update(id, { description: "Next run two" }, session);
    endMariEditRun(session, next);
    const after = await mariVersions(id);
    assert.equal(after.length, 2);
    assert.ok(
      after.some((version) => versionData(version).description === "Step three"),
      "the second run's Version is the first run's finished card",
    );
  }

  // 2. A run only groups its own session's saves, and an older run's end does not close a newer one.
  {
    const id = await makeCard("Two sessions");
    const first = beginMariEditRun("session-a");
    const replaced = beginMariEditRun("session-a");
    endMariEditRun("session-a", first);
    await update(id, { description: "A1" }, "session-a");
    await update(id, { description: "A2" }, "session-a");
    await update(id, { description: "B1" }, "session-b");
    endMariEditRun("session-a", replaced);
    assert.equal((await mariVersions(id)).length, 2, "session-a once (still open), session-b (no run) once");
  }

  // 3. Outside a run every save still keeps its Version.
  {
    const id = await makeCard("No run");
    await update(id, { description: "One" });
    await update(id, { description: "Two" });
    assert.equal((await mariVersions(id)).length, 2);
  }

  // 4. End to end: one Mari reply that edits a card twice leaves one Version, and the run closes after.
  {
    const id = await makeCard("Whole reply");
    const chats = createChatsStorage(db);
    const chat = (await chats.create({ name: "One version", mode: "conversation", characterIds: [] }))!;
    let round = 0;
    const service = new ProfessorMariWorkspaceService({ db } as never);
    Object.assign(service, {
      ensureMariCliShim: async () => {},
      resolveConnection: async () => ({
        id: "regression",
        name: "Regression",
        provider: "custom",
        model: "test",
        baseUrl: "http://127.0.0.1:1/v1",
        apiKey: "",
        maxContext: 8192,
      }),
      resolvePermissionsMode: async () => ({ mode: "auto", defaultMode: "auto", source: "chat" }),
      buildPromptMessages: async () => ({
        messages: [{ role: "user", content: "Rewrite the card." }],
        manualApprovalArmed: false,
      }),
      baseChatOptions: () => ({ model: "test" }),
      chatCompleteWorkspace: async () => {
        round += 1;
        const frame =
          round === 1
            ? {
                say: "Description first.",
                commands: [
                  {
                    name: "app_data",
                    arguments: {
                      action: "character.update",
                      characterId: id,
                      patch: { description: "R1" },
                      apply: true,
                    },
                  },
                ],
                stop: false,
              }
            : round === 2
              ? {
                  say: "Now the personality.",
                  commands: [
                    {
                      name: "app_data",
                      arguments: {
                        action: "character.update",
                        characterId: id,
                        patch: { personality: "R2" },
                        apply: true,
                      },
                    },
                  ],
                  stop: false,
                }
              : { say: "Done.", commands: [], stop: true };
        return { content: JSON.stringify(frame), toolCalls: [], finishReason: "stop" };
      },
    });
    await service.prompt({ chatId: chat.id, text: "Rewrite the card.", onEvent: () => {} });
    const card = await characters.getById(id);
    const data = (typeof card!.data === "string" ? JSON.parse(card!.data) : card!.data) as Record<string, unknown>;
    assert.equal(data.description, "R1", "both steps saved");
    assert.equal(data.personality, "R2", "both steps saved");
    const versions = await mariVersions(id);
    assert.equal(versions.length, 1, "one Mari reply = one Version");
    assert.equal(versionData(versions[0]!).description, "Original");

    // After the reply the run is closed: a later save in that chat's session keeps its own Version.
    await update(id, { description: "Later" }, mariWorkspaceSessionId(chat.id));
    assert.equal((await mariVersions(id)).length, 2, "the run closed when her reply finished");
  }
  console.log("mari-edit-one-version: ok");
} finally {
  await closeDB();
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  rmSync(storageDir, { recursive: true, force: true });
}
