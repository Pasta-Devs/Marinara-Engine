import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BUILT_IN_AGENT_MANIFESTS,
  CHAT_MODEL_DELETED_KEY,
  replaceBuiltInAgentDefinitions,
} from "../../../packages/shared/dist/index.js";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { apiConnections, chats as chatsTable, promptPresets } from "../../../packages/server/src/db/schema/index.js";
import { previewGenerationParameters } from "../../../packages/server/src/services/generation/parameter-preview.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";
import {
  appDataActionLooksReadOnly,
  COMMAND_OUTPUT_LIMIT,
  isMutatingWorkspaceCommand,
  PROFESSOR_MARI_APP_DATA_ACTIONS,
  scrubInternalNames,
  stringifyOutput,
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

    // The chat's own model pick runs with neutral tuning (applyChatModelOverride), as in generation: the saved
    // connection's preset, parameters and Max Tokens do not apply, and chat.diagnose names the same preset.
    await addConnection("effective-picked", {
      promptPresetId: "effective-conn-preset",
      defaultParameters: JSON.stringify({ temperature: 0.3 }),
      maxTokensOverride: 500,
    });
    await db.insert(promptPresets).values({
      id: "effective-conn-preset",
      name: "Connection preset",
      parameters: JSON.stringify({}),
      createdAt: stamp,
      updatedAt: stamp,
    });
    const pickedChat = await chats.create({
      name: "Effective picked",
      mode: "roleplay",
      characterIds: [],
      connectionId: "effective-picked",
      promptPresetId: "effective-preset",
    });
    assert.ok(pickedChat);
    await chats.createMessage({ chatId: pickedChat.id, role: "assistant", content: "Reply" });
    const unpicked = await effective(pickedChat.id);
    assert.equal(unpicked.preset.source, "connection", "without a pick, a roleplay chat uses its connection's preset");
    assert.deepEqual(unpicked.parameters.temperature, { value: 0.3, source: "connection", enabled: true });
    await chats.patchMetadata(pickedChat.id, {
      modelOverride: { connectionId: "effective-picked", model: "picked-model", name: "Picked" },
    });
    const picked = await effective(pickedChat.id);
    assert.deepEqual(picked.connection, {
      id: "effective-picked",
      name: "Picked",
      provider: "custom",
      model: "picked-model",
      source: "chat",
      modelSource: "chat",
    });
    assert.deepEqual(picked.preset, { id: "effective-preset", name: "Effective preset", source: "chat" });
    assert.notEqual(picked.parameters.temperature.source, "connection");
    assert.notEqual(picked.parameters.maxTokens.source, "outputCap");
    const diagnosed = await mari.executeAction({ action: "chat.diagnose", chatId: pickedChat.id });
    assert.equal(diagnosed.ok, true, JSON.stringify(diagnosed));
    assert.equal((diagnosed.output as { preset?: { name?: string } }).preset?.name, picked.preset.name);

    // A chat whose connection is gone or blocked replies through a stand-in, as generation does: the Main default
    // for a deleted one, else Main's "If it fails" model. chat.effective names the one that answers.
    await addConnection("effective-review", { profileImportReviewRequired: "true" });
    const goneChat = await chats.create({
      name: "Effective gone",
      mode: "roleplay",
      characterIds: [],
      connectionId: "effective-gone",
    });
    const reviewChat = await chats.create({
      name: "Effective review",
      mode: "roleplay",
      characterIds: [],
      connectionId: "effective-review",
    });
    assert.ok(goneChat && reviewChat);
    const gone = await effective(goneChat.id);
    assert.deepEqual(
      { id: gone.connection.id, source: gone.connection.source },
      { id: "effective-main", source: "default" },
    );
    assert.match(String(gone.note), /"effective-gone" no longer exists, so replies use this one/u);
    assert.ok(gone.parameters);
    const unanswered = await effective(reviewChat.id);
    assert.equal(unanswered.connection, null);
    assert.match(String(unanswered.note), /"effective-review" is unavailable \(review\), and no default/u);
    await addConnection("effective-main-fallback", { fallbackForMain: "true" });
    const review = await effective(reviewChat.id);
    assert.deepEqual(
      { id: review.connection.id, source: review.connection.source },
      { id: "effective-main-fallback", source: "fallback" },
    );
    assert.match(String(review.note), /is unavailable \(review\), so replies use this one/u);

    // The deleted-model sweep (#9126) clears a chat's connection and records the model it lost. Generation still
    // replies, through the Main default, else Main's "If it fails" model; chat.effective names that one and the loss.
    const sweptChat = await chats.create({ name: "Effective swept", mode: "roleplay", characterIds: [] });
    assert.ok(sweptChat);
    await chats.patchMetadata(sweptChat.id, { [CHAT_MODEL_DELETED_KEY]: "Retired model" });
    const swept = await effective(sweptChat.id);
    assert.deepEqual(
      { id: swept.connection.id, source: swept.connection.source },
      { id: "effective-main", source: "default" },
    );
    assert.match(String(swept.note), /The chat's model "Retired model" no longer exists, so replies use this one/u);
    await db.update(apiConnections).set({ isDefault: "false" }).where(eq(apiConnections.id, "effective-main"));
    try {
      const sweptNoDefault = await effective(sweptChat.id);
      assert.deepEqual(
        { id: sweptNoDefault.connection.id, source: sweptNoDefault.connection.source },
        { id: "effective-main-fallback", source: "fallback" },
      );
      assert.match(String(sweptNoDefault.note), /"Retired model" no longer exists, so replies use this one/u);
      assert.ok(sweptNoDefault.parameters, "the parameters are read with the connection that answers");
      // A chat that never had a model has nothing to fall back from: with no default, no connection answers it.
      assert.equal((await effective(defaultChat.id)).connection, null);
    } finally {
      await db.update(apiConnections).set({ isDefault: "true" }).where(eq(apiConnections.id, "effective-main"));
    }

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
    assert.equal(
      scrubInternalNames("I read `chat.effective`."),
      "I read the chat settings lookup.",
      "her words name no action",
    );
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
        const { items } = result.output as { items: Array<{ name: string; model?: unknown }> };
        return new Map(items.map((row) => [row.name, row.model]));
      };
      const outside = await listModels();
      assert.equal(
        outside.get("Effective critic"),
        "agent: effective-own-model · fallback: effective-backup-model · 2048 max tokens (cap 1000)",
      );
      assert.equal(
        outside.get("Effective follower"),
        "chat: the chat's model · fallback: effective-backup-model · 4096 max tokens",
      );
      assert.equal(outside.get("Effective workflow"), "none (own-workflow)");
      assert.match(String(outside.get("Illustrator")), /^chat: the chat's model · /u);

      const inChat = await listModels(ownChat.id);
      assert.equal(
        inChat.get("Effective follower"),
        "chat: effective-own-model · fallback: effective-backup-model · 4096 max tokens (cap 1000)",
      );
      assert.equal(
        inChat.get("Illustrator"),
        "chat-setting: effective-main-model · fallback: effective-backup-model · 4096 max tokens",
        "the chat's own Illustrator model wins in that chat",
      );

      // agent.get carries the same model as fields, with the connections' names.
      const followerRead = await mari.executeAction({ action: "agent.get", id: follower.id, chatId: ownChat.id });
      assert.equal(followerRead.ok, true, JSON.stringify(followerRead));
      assert.deepEqual((followerRead.output as { effectiveModel?: unknown }).effectiveModel, {
        source: "chat",
        primary: { name: "effective-own name", model: "effective-own-model" },
        fallback: { name: "effective-backup name", model: "effective-backup-model" },
        maxOutputTokens: 4096,
        outputCap: 1000,
        contextMessages: 5,
      });
      assert.equal(
        (followerRead.output as { connectionId?: unknown }).connectionId,
        null,
        "the stored row is unchanged",
      );

      // A built-in agent never configured has no saved row: agent.get reads it as agent.list shows it, with its model,
      // and saves nothing. An agent that is neither saved nor registered is still not found.
      const workflowRead = await mari.executeAction({ action: "agent.get", type: "effective-workflow" });
      assert.equal(workflowRead.ok, true, JSON.stringify(workflowRead));
      assert.deepEqual(
        (({ id, type, name, effectiveModel }) => ({ id, type, name, effectiveModel }))(
          workflowRead.output as Record<string, unknown>,
        ),
        {
          id: null,
          type: "effective-workflow",
          name: "Effective workflow",
          effectiveModel: { notApplicable: "own-workflow" },
        },
      );
      const illustratorRead = await mari.executeAction({ action: "agent.get", id: "illustrator", chatId: ownChat.id });
      assert.equal(illustratorRead.ok, true, JSON.stringify(illustratorRead));
      assert.deepEqual(
        (illustratorRead.output as { effectiveModel?: { source?: unknown; primary?: unknown } }).effectiveModel
          ?.primary,
        { name: "effective-main name", model: "effective-main-model" },
      );
      assert.equal(await agents.getByType("effective-workflow"), null, "reading it saves no config");
      assert.equal(await agents.getByType("illustrator"), null, "reading it saves no config");
      const unknownAgent = await mari.executeAction({ action: "agent.get", type: "no-such-agent" });
      assert.deepEqual({ ok: unknownAgent.ok, output: unknownAgent.output }, { ok: false, output: null });

      const wrongChat = await mari.executeAction({ action: "agent.list", chatId: "no-such-chat" });
      assert.equal(wrongChat.ok, false);
      assert.match(String(wrongChat.error), /No chat has the id "no-such-chat"/u);

      // A model id has no length limit. agent.list shortens each id it names and says so, and a page stops short of the
      // tool output limit with a nextOffset, so every agent can be read in turn; agent.get keeps the ids whole.
      const longModel = `org/${"long-model-id-".repeat(30)}`.slice(0, 400);
      const longFallback = `backup/${"x".repeat(393)}`;
      await addConnection("effective-size", { name: "Long model", model: longModel });
      await db.update(apiConnections).set({ model: longFallback }).where(eq(apiConnections.id, "effective-backup"));
      for (let i = 0; i < 50; i++) {
        await agents.create({
          type: `effective-size-${i}`,
          name: `Effective size agent ${i}`,
          description: "Keeps track of the scene and writes a short note for the next reply, in the story's voice.",
          phase: "post_processing",
          connectionId: "effective-size",
          settings: { maxTokens: 2048, contextSize: 8, runInterval: 2, injectAsSection: true },
        });
      }
      const listed: Array<{ name: string; model?: unknown }> = [];
      let pages = 0;
      let total = 0;
      for (let offset: number | null = 0; offset !== null; pages++) {
        assert.ok(pages < 10, "agent.list pages end");
        const page = await mari.executeAction({ action: "agent.list", offset });
        assert.equal(page.ok, true, JSON.stringify(page));
        const output = page.output as { items: typeof listed; total: number; nextOffset: number | null };
        const pageSize = stringifyOutput(output).length;
        assert.ok(pageSize < COMMAND_OUTPUT_LIMIT - 1_000, `agent.list printed ${pageSize} characters`);
        listed.push(...output.items);
        total = output.total;
        offset = output.nextOffset;
      }
      assert.ok(pages > 1, "a page of long rows stops short and points at the next one");
      assert.equal(listed.length, total, "following nextOffset reads every agent");
      const sizeRows = listed.filter((row) => row.name.startsWith("Effective size agent"));
      assert.equal(sizeRows.length, 50);
      const sizeLine = String(sizeRows[0]!.model);
      assert.ok(!sizeLine.includes(longModel) && !sizeLine.includes(longFallback), sizeLine);
      assert.ok(sizeLine.startsWith(`agent: ${longModel.slice(0, 79)}…`), sizeLine);
      assert.ok(sizeLine.includes(`fallback: ${longFallback.slice(0, 79)}…`), sizeLine);
      assert.match(sizeLine, / · model ids shortened, agent\.get has them in full$/u);
      const sizeRead = await mari.executeAction({ action: "agent.get", type: "effective-size-0" });
      assert.deepEqual(
        (({ primary, fallback }) => ({ primary, fallback }))(
          (sizeRead.output as { effectiveModel: Record<string, unknown> }).effectiveModel,
        ),
        {
          primary: { name: "Long model", model: longModel },
          fallback: { name: "effective-backup name", model: longFallback },
        },
      );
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
