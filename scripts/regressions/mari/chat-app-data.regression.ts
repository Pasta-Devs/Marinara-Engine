import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUILT_IN_AGENT_MANIFESTS, replaceBuiltInAgentDefinitions } from "../../../packages/shared/dist/index.js";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { apiConnections, chats as chatsTable, promptPresets } from "../../../packages/server/src/db/schema/index.js";
import { previewGenerationParameters } from "../../../packages/server/src/services/generation/parameter-preview.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";
import {
  appDataActionLooksReadOnly,
  isMutatingWorkspaceCommand,
  PROFESSOR_MARI_APP_DATA_ACTIONS,
} from "../../../packages/server/src/services/professor-mari/workspace-agent.service.js";
import { skillGateRefusal } from "../../../packages/server/src/services/professor-mari/workspace-commands.js";
import { createAgentsStorage } from "../../../packages/server/src/services/storage/agents.storage.js";
import { createChatsStorage } from "../../../packages/server/src/services/storage/chats.storage.js";

const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const dir = mkdtempSync(join(tmpdir(), "marinara-mari-chat-app-data-"));
process.env.FILE_STORAGE_DIR = dir;

try {
  const db = await createFileNativeDB();
  try {
    const chats = createChatsStorage(db);
    const chat = await chats.create({
      name: "App data chat regression",
      mode: "roleplay",
      characterIds: ["character-a"],
    });
    assert.ok(chat);
    await chats.createMessage({ chatId: chat.id, role: "user", content: "First" });
    await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Second" });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "Third" });

    const mari = new MariDbService(db);
    assert.ok(PROFESSOR_MARI_APP_DATA_ACTIONS.includes("chat.messages"));

    const fetched = await mari.executeAction({ action: "chat.get", chatId: chat.id });
    assert.equal(fetched.ok, true);
    assert.equal((fetched.output as { messageCount?: number }).messageCount, 3);

    const messages = await mari.executeAction({ action: "chat.messages", chatId: chat.id, last: 2 });
    assert.deepEqual(
      (messages.output as { messages: Array<{ postNumber: number; content: string }> }).messages.map(
        ({ postNumber, content }) => ({ postNumber, content }),
      ),
      [
        { postNumber: 2, content: "Second" },
        { postNumber: 3, content: "Third" },
      ],
    );

    const oversizedContent = "x".repeat(40_000);
    await chats.createMessage({ chatId: chat.id, role: "assistant", content: oversizedContent });
    const bounded = await mari.executeAction({ action: "chat.messages", chatId: chat.id, last: 1 });
    assert.equal(bounded.truncation?.truncated, true);
    assert.ok(JSON.stringify(bounded.output).length < 28_000, "chat message pages must stay under the hard cap");

    const contentWindow = await mari.executeAction({
      action: "chat.messages",
      chatId: chat.id,
      last: 1,
      field: "messages[0].content",
      offset: 20_000,
      limit: 20_000,
    });
    assert.equal(contentWindow.output, oversizedContent.slice(20_000));
    assert.equal(contentWindow.truncation?.field?.offset, 20_000);

    const tailWindow = await mari.executeAction({
      action: "chat.messages",
      chatId: chat.id,
      last: 2,
      tail: true,
      field: "messages[0].content",
      offset: 30_000,
      limit: 10_000,
    });
    assert.equal(tailWindow.output, oversizedContent.slice(30_000));

    const search = await mari.executeAction({ action: "chats.search", query: "App data chat" });
    assert.equal(search.ok, true, "plural chat action aliases should resolve");
    assert.equal((search.output as Array<{ id: string }>)[0]?.id, chat.id);

    // nanoid chat ids start with "--" about 1 in 4096 (CI run 37618203499); they must stay ids, not flags.
    const dashId = "--Ew_dash-chat-id";
    const dashCharacterId = "--dash-character";
    const source = await chats.getById(chat.id);
    assert.ok(source);
    await db.insert(chatsTable).values({ ...source, id: dashId, characterIds: JSON.stringify([dashCharacterId]) });
    await chats.createMessage({ chatId: dashId, role: "user", content: "Dash first" });
    await chats.createMessage({ chatId: dashId, role: "assistant", content: "Dash second" });

    const dashGet = await mari.executeAction({ action: "chat.get", chatId: dashId });
    assert.equal(dashGet.ok, true, JSON.stringify(dashGet));
    assert.equal((dashGet.output as { id?: string; messageCount?: number }).id, dashId);
    assert.equal((dashGet.output as { messageCount?: number }).messageCount, 2);

    const dashMessages = await mari.executeAction({ action: "chat.messages", chatId: dashId, last: 1 });
    assert.equal(dashMessages.ok, true, JSON.stringify(dashMessages));
    assert.deepEqual(
      (dashMessages.output as { messages: Array<{ content: string }> }).messages.map(({ content }) => content),
      ["Dash second"],
    );

    const dashList = await mari.executeAction({ action: "chat.list", characterId: dashCharacterId });
    assert.deepEqual(
      (dashList.output as { items: Array<{ id: string }> }).items.map(({ id }) => id),
      [dashId],
      "a character id starting with -- must still filter the list",
    );

    const dashSearch = await mari.executeAction({ action: "chat.search", query: dashId });
    assert.deepEqual(
      (dashSearch.output as Array<{ id: string }>).map(({ id }) => id),
      [dashId],
    );

    // #10220: Mari reads where a chat's connection, preset and parameters come from (chat.effective), and each agent's
    // model as the Agents list shows it (agent.list/agent.get), instead of tracing the resolvers in the source.
    const stamp = new Date().toISOString();
    const addConnection = (id: string, extra: Record<string, unknown> = {}) =>
      db.insert(apiConnections).values({
        id,
        name: `${id} name`,
        provider: "custom",
        model: `${id}-model`,
        baseUrl: "http://127.0.0.1:9/v1",
        createdAt: stamp,
        updatedAt: stamp,
        ...extra,
      });
    await addConnection("effective-own", {
      defaultParameters: JSON.stringify({ temperature: 0.7 }),
      maxTokensOverride: 1000,
    });
    await addConnection("effective-backup", { fallbackForAgents: "true" });
    await db.insert(promptPresets).values({
      id: "effective-preset",
      name: "Effective preset",
      parameters: JSON.stringify({ topK: 20 }),
      createdAt: stamp,
      updatedAt: stamp,
    });
    const ownChat = await chats.create({
      name: "Effective own",
      mode: "roleplay",
      characterIds: [],
      connectionId: "effective-own",
      promptPresetId: "effective-preset",
    });
    const defaultChat = await chats.create({ name: "Effective default", mode: "conversation", characterIds: [] });
    const shuffleChat = await chats.create({
      name: "Effective shuffle",
      mode: "roleplay",
      characterIds: [],
      connectionId: "random",
    });
    assert.ok(ownChat && defaultChat && shuffleChat);
    await chats.patchMetadata(ownChat.id, {
      chatParameters: { topP: 0.8 },
      illustratorPromptConnectionId: "effective-main",
    });
    const ownChatBefore = await chats.getById(ownChat.id);
    const effective = async (chatId: string) => {
      const result = await mari.executeAction({ action: "chat.effective", chatId });
      assert.equal(result.ok, true, JSON.stringify(result));
      assert.equal(result.mode, "read");
      return result.output as Record<string, any>;
    };

    // A chat without its own connection, before any default exists, says so instead of guessing.
    const noDefault = await effective(defaultChat.id);
    assert.equal(noDefault.connection, null);
    assert.equal(noDefault.parameters, null);
    assert.match(String(noDefault.note), /no default connection/u);
    await addConnection("effective-main", { isDefault: "true" });

    const own = await effective(ownChat.id);
    assert.deepEqual(own.connection, {
      id: "effective-own",
      name: "effective-own name",
      provider: "custom",
      model: "effective-own-model",
      source: "chat",
    });
    assert.deepEqual(own.preset, { id: "effective-preset", name: "Effective preset", source: "chat" });
    assert.deepEqual(own.parameters.temperature, { value: 0.7, source: "connection", enabled: true });
    assert.deepEqual(own.parameters.topP, { value: 0.8, source: "chat", enabled: true });
    assert.equal(own.parameters.topK.source, "preset");
    assert.deepEqual(own.parameters.maxTokens, { value: 1000, source: "outputCap", enabled: true });
    const preview = await previewGenerationParameters(db, { connectionId: "effective-own", chatId: ownChat.id });
    assert.deepEqual(own.parameters, preview.preview?.parameters, "chat.effective reads what the Effective line shows");

    const onDefault = await effective(defaultChat.id);
    assert.equal(onDefault.chatName, "Effective default");
    assert.equal(onDefault.mode, "conversation");
    assert.deepEqual(
      { id: onDefault.connection.id, source: onDefault.connection.source },
      { id: "effective-main", source: "default" },
    );
    assert.equal(onDefault.parameters.temperature.enabled, true);

    const shuffle = await effective(shuffleChat.id);
    assert.deepEqual(shuffle.connection, { source: "shuffle" });
    assert.equal(shuffle.parameters, null);
    assert.match(String(shuffle.note), /Shuffle/u);

    const missingChat = await mari.executeAction({ action: "chats.effective", chatId: "no-such-chat" });
    assert.equal(missingChat.ok, false);
    assert.match(String(missingChat.error), /No chat has the id "no-such-chat"/u);

    // It is a read wherever reads are told apart: Plan mode, the skill gate, and the tool's action list.
    const effectiveCall = {
      id: "call",
      name: "app_data" as const,
      arguments: { action: "chat.effective", chatId: ownChat.id },
    };
    assert.ok(PROFESSOR_MARI_APP_DATA_ACTIONS.includes("chat.effective"));
    assert.ok(appDataActionLooksReadOnly("chat.effective"));
    assert.equal(isMutatingWorkspaceCommand(effectiveCall), false, "Plan mode lets chat.effective run");
    assert.equal(skillGateRefusal("chat.effective", effectiveCall.arguments, new Set()), null);
    assert.deepEqual(await chats.getById(ownChat.id), ownChatBefore, "reading the chat changes nothing in it");

    // agent.list/agent.get carry each agent's resolved model, read in a chat when chatId is given.
    const previousManifests = [...BUILT_IN_AGENT_MANIFESTS];
    replaceBuiltInAgentDefinitions([
      ...previousManifests,
      {
        id: "illustrator",
        name: "Illustrator",
        description: "Draws scenes.",
        phase: "post_processing",
        enabledByDefault: false,
        category: "misc",
      },
      {
        id: "effective-workflow",
        name: "Effective workflow",
        description: "Runs in its own workflow.",
        phase: "post_processing",
        enabledByDefault: false,
        category: "misc",
        execution: "host",
      },
    ]);
    try {
      const agents = createAgentsStorage(db);
      const critic = await agents.create({
        type: "effective-critic",
        name: "Effective critic",
        phase: "post_processing",
        connectionId: "effective-own",
        settings: { maxTokens: 2048, contextSize: 8 },
      });
      const follower = await agents.create({
        type: "effective-follower",
        name: "Effective follower",
        phase: "post_processing",
      });
      assert.ok(critic && follower);
      const listModels = async (chatId?: string) => {
        const result = await mari.executeAction({ action: "agent.list", ...(chatId ? { chatId } : {}) });
        assert.equal(result.ok, true, JSON.stringify(result));
        return new Map((result.output as Array<{ name: string; model?: unknown }>).map((row) => [row.name, row.model]));
      };
      const backup = { name: "effective-backup name", model: "effective-backup-model" };
      const outside = await listModels();
      assert.deepEqual(outside.get("Effective critic"), {
        source: "agent",
        primary: { name: "effective-own name", model: "effective-own-model" },
        fallback: backup,
        maxOutputTokens: 2048,
        outputCap: 1000,
        contextMessages: 8,
      });
      assert.deepEqual(outside.get("Effective follower"), {
        source: "chat",
        primary: null,
        fallback: backup,
        maxOutputTokens: 4096,
        outputCap: null,
        contextMessages: 5,
      });
      assert.deepEqual(outside.get("Effective workflow"), { notApplicable: "own-workflow" });
      assert.equal((outside.get("Illustrator") as { source?: string }).source, "chat");

      const inChat = await listModels(ownChat.id);
      assert.deepEqual((inChat.get("Effective follower") as { primary?: unknown }).primary, {
        name: "effective-own name",
        model: "effective-own-model",
      });
      assert.deepEqual(
        inChat.get("Illustrator"),
        {
          source: "chat-setting",
          primary: { name: "effective-main name", model: "effective-main-model" },
          fallback: backup,
          maxOutputTokens: 4096,
          outputCap: null,
          contextMessages: 5,
        },
        "the chat's own Illustrator model wins in that chat",
      );

      const followerRead = await mari.executeAction({ action: "agent.get", id: follower.id, chatId: ownChat.id });
      assert.equal(followerRead.ok, true, JSON.stringify(followerRead));
      assert.deepEqual(
        (followerRead.output as { effectiveModel?: unknown }).effectiveModel,
        inChat.get("Effective follower"),
      );
      assert.equal(
        (followerRead.output as { connectionId?: unknown }).connectionId,
        null,
        "the stored row is unchanged",
      );

      const wrongChat = await mari.executeAction({ action: "agent.list", chatId: "no-such-chat" });
      assert.equal(wrongChat.ok, false);
      assert.match(String(wrongChat.error), /No chat has the id "no-such-chat"/u);
    } finally {
      replaceBuiltInAgentDefinitions(previousManifests);
    }
  } finally {
    await db._fileStore.close();
  }
} finally {
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  rmSync(dir, { recursive: true, force: true });
}

console.log("Mari chat app_data regressions passed.");
