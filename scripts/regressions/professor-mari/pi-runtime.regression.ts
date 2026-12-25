// Pins Professor Mari's optional pi runtime with a scripted fake provider: no network, no real model.
// Covers the tool-call round trip through WorkspaceCommands, the Permissions Mode floors, abort, the classic
// default and fallback, the closed tool set, replay metadata, the per-turn review and the real prompt builder.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  getMessageWorkspaceTrace,
  timelineItemsFromTrace,
} from "../../../packages/client/src/components/chat/mari/mari-tool-presentation.js";
import { encodeShardKey } from "../../../packages/server/src/platform/shard-file-names.js";
import {
  parseTextualToolCalls,
  stripTextualToolCalls,
} from "../../../packages/server/src/services/llm/textual-tool-call-parser.js";
import type {
  ChatCompletionResult,
  ChatMessage,
  ChatOptions,
} from "../../../packages/server/src/services/llm/base-provider.js";

const storageDir = mkdtempSync(join(tmpdir(), "marinara-mari-pi-storage-"));
const workspaceDir = mkdtempSync(join(tmpdir(), "marinara-mari-pi-workspace-"));
const previousStorageDir = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = storageDir;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");

type Scripted =
  ChatCompletionResult | ((options: ChatOptions, onToken?: (chunk: string) => void) => Promise<ChatCompletionResult>);
type Call = { id: string; name: string; args: Record<string, unknown> };
const reply = (content: string, toolCalls: Call[] = [], providerMetadata?: Record<string, unknown>) =>
  ({
    content,
    toolCalls: toolCalls.map((call) => ({
      id: call.id,
      type: "function" as const,
      function: { name: call.name, arguments: JSON.stringify(call.args) },
    })),
    finishReason: toolCalls.length > 0 ? "tool_calls" : "stop",
    ...(providerMetadata ? { providerMetadata } : {}),
  }) satisfies ChatCompletionResult;
const toolMessages = (messages: ChatMessage[]) => messages.filter((message) => message.role === "tool");

try {
  const db = await getDB();
  const {
    ProfessorMariWorkspaceService,
    WORKSPACE_TOOL_DEFINITIONS,
    MAX_REPEATED_COMMAND_FAILURES,
    workspaceTextClaimsHeldChange,
    draftVisibleText,
    capRunImages,
  } = await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
  const { assertClosedToolSet, describeCutReply, outputLimitRepairPrompt, MAX_OUTPUT_LIMIT_REPAIRS } =
    await import("../../../packages/server/src/services/professor-mari/pi-runtime.js");
  // These frames test claims and rounds, not the handbook gate (dry-run-enforcement pins that).
  const { setSkillGateEnabled } =
    await import("../../../packages/server/src/services/professor-mari/workspace-commands.js");
  setSkillGateEnabled(false);
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { createAppSettingsStorage } =
    await import("../../../packages/server/src/services/storage/app-settings.storage.js");
  const { MARI_RUNTIME_SETTINGS_KEY } = await import("../../../packages/shared/src/constants/mari-runtime.js");
  const chats = createChatsStorage(db);
  const settings = createAppSettingsStorage(db);

  writeFileSync(join(workspaceDir, "hello.txt"), "hi from the workspace file\n");

  let mode: "auto" | "manual" | "plan" | "bypass" = "auto";
  let provider = "custom";
  let modelId = "fake-model";
  let armed = false;
  let userText = "Do the thing.";
  let defaultParameters: string | null = null;
  let script: Scripted[] = [];
  let requests: Array<{ messages: ChatMessage[]; options: ChatOptions }> = [];
  let runtimeSeen: unknown[] = [];
  let piEntered = 0;
  let maxToolRounds: number | undefined;
  let sessionSeen: { active: string[]; closed: boolean } | null = null;

  // An extra system message the real prompt builder appends after its own, like an attached file's text.
  let extraInjection: string | null = null;
  const makeService = (stubPromptBuilder: boolean) => {
    const made = new ProfessorMariWorkspaceService({ db } as never);
    made.setEnabled(true, workspaceDir);
    const originalRunPi = (made as unknown as { runPiRuntime: (args: unknown) => Promise<void> }).runPiRuntime.bind(
      made,
    );
    const originalBuild = (
      made as unknown as { buildPromptMessages: (...args: unknown[]) => unknown }
    ).buildPromptMessages.bind(made);
    Object.assign(made, {
      ensureMariCliShim: async () => {},
      resolveConnection: async () => ({
        id: "mari-pi-runtime",
        name: "Regression",
        provider,
        model: modelId,
        baseUrl: "http://127.0.0.1:1/v1",
        apiKey: "",
        maxContext: 32768,
        defaultParameters,
      }),
      resolvePermissionsMode: async () => ({ mode, defaultMode: mode, source: "chat" }),
      buildPromptMessages: async (...args: unknown[]) => {
        runtimeSeen.push(args[4]);
        if (!stubPromptBuilder) {
          const built = (await originalBuild(...args)) as { messages: Array<Record<string, unknown>> };
          if (extraInjection)
            built.messages.push({ role: "system", content: extraInjection, contextKind: "injection" });
          return built;
        }
        return {
          messages: [
            { role: "system", content: "You are Professor Mari (regression).", contextKind: "prompt" },
            { role: "user", content: userText, contextKind: "history" },
          ],
          manualApprovalArmed: armed,
          heldCalls: [],
        };
      },
      runPiRuntime: async (args: Record<string, unknown>) => {
        piEntered += 1;
        return originalRunPi({
          ...args,
          maxToolRounds,
          onSession: (session: { getActiveToolNames(): string[] }, tools: Array<{ name: string }>) => {
            let closed = true;
            try {
              assertClosedToolSet(session as never, tools as never);
            } catch {
              closed = false;
            }
            sessionSeen = { active: session.getActiveToolNames(), closed };
          },
        });
      },
      chatCompleteWorkspace: async (
        _provider: unknown,
        messages: ChatMessage[],
        options: ChatOptions,
        onToken?: (chunk: string) => void,
      ) => {
        requests.push({ messages: structuredClone(messages), options });
        const next = script.shift();
        if (!next) throw new Error("The scripted provider ran out of replies.");
        return typeof next === "function" ? next(options, onToken) : next;
      },
    });
    return made;
  };
  const service = makeService(true);

  const start = async (
    name: string,
    nextScript: Scripted[],
    runtime: "pi" | "classic" = "pi",
    target: InstanceType<typeof ProfessorMariWorkspaceService> = service,
    chatId?: string,
    text = "Do the thing.",
  ) => {
    userText = text;
    script = [...nextScript];
    requests = [];
    runtimeSeen = [];
    piEntered = 0;
    sessionSeen = null;
    await settings.set(MARI_RUNTIME_SETTINGS_KEY, runtime);
    const chat = chatId ? { id: chatId } : await chats.create({ name, mode: "conversation", characterIds: [] });
    const events: Array<{ type: string; data?: unknown }> = [];
    const done = target.prompt({ chatId: chat.id, text, onEvent: (event) => events.push(event) });
    return { chat, events, done };
  };
  const lastAssistant = async (chatId: string) => {
    const rows = (await chats.listMessages(chatId)).filter((message) => message.role === "assistant");
    const row = rows[rows.length - 1];
    return row
      ? { content: String(row.content), extra: JSON.parse(String(row.extra ?? "{}")) as Record<string, unknown> }
      : null;
  };
  const replayedAssistantText = async (chatId: string) => {
    const row = (await chats.listMessages(chatId)).findLast((message) => message.role === "assistant");
    assert.ok(row);
    const message = { ...row, role: "assistant" as const, extra: JSON.parse(String(row.extra)) };
    const trace = getMessageWorkspaceTrace(message);
    assert.ok(trace);
    return timelineItemsFromTrace(trace, message)
      .filter((item) => item.type === "text")
      .map((item) => item.content);
  };
  const statusTexts = (events: Array<{ type: string; data?: unknown }>) =>
    events
      .filter((event) => event.type === "status")
      .map((event) =>
        typeof event.data === "string" ? event.data : String((event.data as { content?: string }).content),
      );

  // #8806: the OpenAI-compatible wire response goes through the provider, Pi review and saved chat.
  {
    const { OpenAIProvider } = await import("../../../packages/server/src/services/llm/providers/openai.provider.js");
    const entries =
      '<use_tool name="app data"><parameter name="action">lorebook entries</parameter><parameter name="lorebookId">sample-book</parameter></use_tool>';
    const search =
      '<tool_calls><invoke name="app data"><parameter name="action">lorebook search</parameter><parameter name="query">sample query</parameter></invoke></tool_calls>';
    for (const streaming of [false, true]) {
      for (const [kind, block] of [
        ["nanogpt", entries.replace("app data", "app_data").replace("lorebook entries", "lorebook.entries")],
        ["nanogpt", entries],
        ["custom", search.replace("app data", "app_data").replace("lorebook search", "lorebook.search")],
        ["custom", search],
      ] as const) {
        provider = kind;
        const adapter = new OpenAIProvider("http://127.0.0.1:1/v1", "", 32768, null, null, kind);
        const wire = async (options: ChatOptions) => {
          const original = globalThis.fetch;
          globalThis.fetch = async (_url, init) => {
            const body = JSON.parse(String(init?.body));
            assert.equal(body.stream, streaming);
            assert.ok(body.tools.some((tool: { function: { name: string } }) => tool.function.name === "app_data"));
            if (!streaming) return Response.json({ choices: [{ message: { content: block }, finish_reason: "stop" }] });
            const frames = [block.slice(0, 3), block.slice(3, 20), block.slice(20)].map(
              (content) => "data: " + JSON.stringify({ choices: [{ delta: { content } }] }) + "\n\n",
            );
            return new Response(frames.join("") + "data: [DONE]\n\n", {
              headers: { "content-type": "text/event-stream" },
            });
          };
          try {
            return await adapter.chatComplete(requests.at(-1)!.messages, {
              ...options,
              stream: streaming,
              onToken: streaming ? options.onToken : undefined,
            });
          } finally {
            globalThis.fetch = original;
          }
        };
        const repeated = await start(
          "printed lookup",
          [wire, wire],
          "pi",
          service,
          undefined,
          "Help me create a chat.",
        );
        await repeated.done;
        assert.equal(requests.length, 2);
        assert.ok(requests[1]!.messages.some((m) => m.content === "Help me create a chat."));
        assert.match(requests[1]!.messages.at(-1)!.content, /provided tool interface/u);
        assert.equal(toolMessages(requests[1]!.messages).length, 0);
        assert.match((await lastAssistant(repeated.chat.id))!.content, /lookup did not run/u);
        assert.doesNotMatch(JSON.stringify(repeated.events), /<use_tool|<tool_calls>|<parameter/u);
      }
    }
    provider = "claude_subscription";
    const repaired = await start("printed lookup textual retry", [
      reply(entries),
      reply('<tool_call>{"name":"read","arguments":{"path":"hello.txt"}}</tool_call>'),
      reply("Finished."),
    ]);
    await repaired.done;
    assert.equal(requests.length, 3);
    assert.match(requests[1]!.messages.at(-1)!.content, /<tool_call> format/u);
    assert.match(requests[2]!.messages.at(-1)!.content, /hi from the workspace file/u);
    provider = "custom";
    mode = "plan";
    const denied = await start("printed lookup retry permissions", [
      reply(search),
      reply("", [{ id: "retry-write", name: "write", args: { path: "retry.txt", content: "x", reason: "fixture" } }]),
      reply("The file was not written."),
    ]);
    await denied.done;
    assert.match(toolMessages(requests[2]!.messages)[0]!.content, /"Only plan" mode is active/u);
    assert.equal(existsSync(join(workspaceDir, "retry.txt")), false);
    mode = "auto";
    for (const example of [
      JSON.stringify(search),
      "Example: " + entries,
      search + " is an example.",
      "```xml\n" + entries + "\n```",
      entries.slice(0, -3),
      search.replace("</invoke>", "</wrong>"),
      entries.replace("app data", "unknown"),
      entries.replace("lorebook entries", "lorebook delete"),
    ]) {
      const run = await start("printed lookup negative", [reply(example)]);
      await run.done;
      assert.equal(requests.length, 1);
      assert.equal((await lastAssistant(run.chat.id))!.content, example);
    }
    const mixed = await start("printed and native", [
      reply(search, [{ id: "native-read", name: "read", args: { path: "hello.txt" } }]),
      reply("Finished."),
    ]);
    await mixed.done;
    assert.equal(requests.length, 2);
    assert.equal(toolMessages(requests[1]!.messages).length, 1);
    assert.match(toolMessages(requests[1]!.messages)[0]!.content, /hi from the workspace file/u);
  }
  // (a) + (f): a read tool call runs through WorkspaceCommands and its result reaches the next model request,
  // and the model is offered only Marinara's tools (their descriptions, never pi's built-ins).
  {
    mode = "auto";
    const { chat, done } = await start("pi read", [
      reply("Let me read it.", [{ id: "call-read", name: "read", args: { path: "hello.txt" } }]),
      reply("The file says hi."),
    ]);
    await done;
    assert.equal(piEntered, 1);
    assert.equal(requests.length, 2);
    const offered = requests[0]!.options.tools ?? [];
    const allowed = new Map<string, string>(
      WORKSPACE_TOOL_DEFINITIONS.map((tool) => [tool.name as string, tool.description]),
    );
    allowed.set(
      "suggestions",
      offered.find((tool) => tool.function.name === "suggestions")?.function.description ?? "",
    );
    allowed.set("ask", offered.find((tool) => tool.function.name === "ask")?.function.description ?? "");
    allowed.set("todo", offered.find((tool) => tool.function.name === "todo")?.function.description ?? "");
    assert.deepEqual(offered.map((tool) => tool.function.name).sort(), [...allowed.keys()].sort());
    for (const tool of offered) assert.equal(tool.function.description, allowed.get(tool.function.name));
    assert.equal(requests[0]!.options.responseFormat, undefined);
    assert.equal(requests[0]!.options.reasoningEffort, undefined, "an unset connection sends no reasoning setting");
    assert.equal(requests[0]!.options.enableThinking, undefined);
    assert.ok(!requests[0]!.messages.some((m) => m.content.includes("workspace_command_protocol")));
    const toolMessage = toolMessages(requests[1]!.messages)[0];
    assert.equal(toolMessage?.tool_call_id, "call-read");
    assert.match(toolMessage?.content ?? "", /workspace_command_result name="read" success="true"/u);
    assert.match(toolMessage?.content ?? "", /hi from the workspace file/u);
    assert.equal((await lastAssistant(chat.id))?.content, "The file says hi.");
    // The real boundary: every ACTIVE tool of the session is one of Marinara's own definitions (pi keeps its
    // built-ins registered under the allowlist, but each Marinara tool replaces its namesake).
    assert.ok(sessionSeen, "the session inspection hook must run");
    const seen = sessionSeen as { active: string[]; closed: boolean };
    assert.deepEqual([...seen.active].sort(), [...allowed.keys()].sort());
    assert.equal(seen.closed, true);
  }

  // A verified claim survives the watermark as an exact terminal recap, including at the tool round limit.
  for (const atLimit of [false, true]) {
    mode = "auto";
    maxToolRounds = atLimit ? 2 : undefined;
    const path = `recap-${atLimit}.txt`;
    const claim = `I wrote ${path}.`;
    const { chat, events, done } = await start(`pi verified recap ${atLimit}`, [
      reply("", [{ id: "recap-write", name: "write", args: { path, content: "verified recap", reason: "t" } }]),
      reply(claim, [{ id: "recap-read", name: "read", args: { path } }]),
      reply(claim),
    ]);
    await done;
    maxToolRounds = undefined;
    assert.equal(requests.length, 3, "a verified recap must not trigger another repair round");
    assert.equal((await lastAssistant(chat.id))?.content.split("\n\n")[0], claim);
    assert.equal(
      statusTexts(events).some((text) => /Tool round limit reached/u.test(text)),
      atLimit,
    );
    assert.ok(!statusTexts(events).some((text) => /withheld the completion claim/u.test(text)));
  }

  // #7879 investigation proof: real Pi tool execution against the real store,
  // including a key added outside Mari between two runs. The provider is scripted;
  // this proves persistence when the calls are made, not the reporter's model behavior.
  {
    const { createLorebooksStorage } =
      await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
    const lorebooks = createLorebooksStorage(db);
    const lorebookId = "pi-lorebook-7879";
    const entries = Array.from({ length: 12 }, (_, index) => ({
      name: index === 0 ? "Duke Gunterlie" : `Entry ${index}`,
      content: `Lore for entry ${index}`,
      keys: [`entry-${index}`, "gunterlie"],
      secondaryKeys: ["gunterlie", `secondary-${index}`],
    }));
    const created = await start(
      "create lorebook 7879",
      [
        reply("", [
          {
            id: "create-7879",
            name: "app_data",
            args: {
              action: "lorebook.create",
              lorebookId,
              data: { name: "Pi lorebook proof", entries },
              apply: true,
            },
          },
        ]),
        reply("I created the lorebook with 12 entries.", [
          { id: "audit-created-7879", name: "app_data", args: { action: "lorebook.entries", lorebookId } },
        ]),
        // A fresh read after the creation audit cannot back a new deletion claim in this same run.
        reply("", [{ id: "recap-created-7879", name: "app_data", args: { action: "lorebook.entries", lorebookId } }]),
        reply("I deleted Duke Gunterlie."),
        reply("Duke Gunterlie is still present. No deletion was made."),
      ],
      "pi",
      service,
      undefined,
      "Create a lorebook with 12 entries.",
    );
    await created.done;
    assert.equal(requests.length, 5, "the later deletion claim must trigger a repair after the passed creation audit");
    assert.equal(
      (await lastAssistant(created.chat.id))?.content,
      "Duke Gunterlie is still present. No deletion was made.",
    );
    const before = await lorebooks.listEntries(lorebookId);
    assert.equal(before.length, 12, "Pi creates exactly the requested entry count");
    assert.equal((await lorebooks.countAllEntriesByLorebook())[lorebookId], 12);
    const duke = before.find((entry) => entry.name === "Duke Gunterlie")!;
    const keys = [...duke.keys, "wardrobe"];
    await lorebooks.updateEntry(duke.id, { keys }); // Same store path used by manual editing.
    const duplicate = await start(
      "existing wardrobe",
      [
        reply("", [
          {
            id: "wardrobe-7879",
            name: "app_data",
            args: {
              action: "lorebook.updateEntry",
              entryId: duke.id,
              patch: { keys },
              apply: true,
            },
          },
        ]),
        reply("The wardrobe key is already present; nothing needed changing."),
      ],
      "pi",
      service,
      created.chat.id,
      "Add the wardrobe primary key to Duke Gunterlie.",
    );
    await duplicate.done;
    assert.match(
      toolMessages(requests[1]!.messages)[0]?.content ?? "",
      /No changes: every row already has these values/,
    );
    assert.deepEqual((await lorebooks.getEntry(duke.id))?.keys, keys);
    // A read that still shows Duke cannot prove the model's claim that it deleted him. The run tried no change, so the
    // self-attributed deletion must be withheld without a hidden repair. Keep the audit flag.
    const falseDeletion = await start(
      "unsupported deletion claim",
      [
        reply("", [
          {
            id: "read-duke-7879",
            name: "app_data",
            args: {
              action: "lorebook.getEntry",
              entryId: duke.id,
            },
          },
        ]),
        reply("I deleted Duke Gunterlie."),
      ],
      "pi",
      service,
      created.chat.id,
      "Delete Duke Gunterlie.",
    );
    await falseDeletion.done;
    assert.equal(requests.length, 2, "no repair request");
    const deletionReply = await lastAssistant(created.chat.id);
    assert.equal(deletionReply?.content, "I can’t verify that I made that change.");
    assert.equal(deletionReply?.extra.mariNothingChanged, true);
    assert.ok(await lorebooks.getEntry(duke.id), "a read-only run never deleted the entry");
    const deleted = await start(
      "delete Duke and keys",
      [
        reply("", [
          {
            id: "delete-duke-7879",
            name: "app_data",
            args: {
              action: "lorebook.deleteEntry",
              entryId: duke.id,
              apply: true,
            },
          },
          ...before
            .filter((entry) => entry.id !== duke.id)
            .map((entry) => ({
              id: `strip-${entry.id}`,
              name: "app_data",
              args: {
                action: "lorebook.updateEntry",
                entryId: entry.id,
                apply: true,
                patch: {
                  keys: entry.keys.filter((key) => key !== "gunterlie"),
                  secondaryKeys: entry.secondaryKeys.filter((key) => key !== "gunterlie"),
                },
              },
            })),
        ]),
        reply("Deleted Duke Gunterlie and removed the gunterlie keys from the remaining entries."),
      ],
      "pi",
      service,
      created.chat.id,
      "Delete Duke Gunterlie and remove all gunterlie primary and secondary keys.",
    );
    await deleted.done;
    assert.equal(await lorebooks.getEntry(duke.id), null);
    const remaining = await lorebooks.listEntries(lorebookId);
    assert.equal(remaining.length, 11);
    assert.equal((await lorebooks.countAllEntriesByLorebook())[lorebookId], 11);
    for (const entry of remaining) {
      assert.equal(entry.keys.includes("gunterlie"), false);
      assert.equal(entry.secondaryKeys.includes("gunterlie"), false);
    }
  }

  // The boundary check fails closed when an active tool is not Marinara's.
  {
    const mine = { name: "read", execute: async () => ({}) };
    const piBuiltIn = { name: "read", execute: async () => ({}) };
    assert.throws(
      () =>
        assertClosedToolSet(
          { getActiveToolNames: () => ["read"], getToolDefinition: () => piBuiltIn } as never,
          [mine] as never,
        ),
      /not one of Professor Mari's own tools/u,
    );
    assert.throws(
      () =>
        assertClosedToolSet(
          { getActiveToolNames: () => ["grep"], getToolDefinition: () => undefined } as never,
          [mine] as never,
        ),
      /not one of Professor Mari's own tools/u,
    );
  }

  // Provider replay metadata (Anthropic thinking, Gemini parts, ...) rides back on the assistant message, also on a
  // Claude model that checks the messages before it: nothing before it changed.
  for (const model of ["fake-model", "claude-opus-5-6"]) {
    mode = "auto";
    modelId = model;
    const metadata = { anthropicThinking: [{ type: "thinking", thinking: "plan", signature: "sig" }] };
    const { done } = await start(`pi metadata ${model}`, [
      reply("", [{ id: "call-meta", name: "read", args: { path: "hello.txt" } }], metadata),
      reply("Done."),
    ]);
    await done;
    modelId = "fake-model";
    const replayed = requests[1]!.messages.find(
      (message) => message.role === "assistant" && message.tool_calls?.length,
    );
    assert.deepEqual(replayed?.providerMetadata, metadata, model);
  }

  // pi compacts a long run between rounds: it summarizes the run's opening and keeps the newest tool round. On a Claude
  // model with preserved thinking, that round's thinking no longer follows the messages it was written after, so the
  // next request sends the round without it.
  // https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions
  for (const [model, keepsThinking] of [
    ["claude-opus-5-6", false],
    ["fake-model", true],
  ] as const) {
    mode = "auto";
    modelId = model;
    // Reads past pi's 20,000 kept tokens: compaction keeps their round and summarizes what came before.
    const files = ["long-1.txt", "long-2.txt", "long-3.txt"];
    for (const file of files)
      writeFileSync(join(workspaceDir, file), `${file}: the doors open at dawn.\n`.repeat(5_000));
    const metadata = { anthropicThinking: [{ type: "thinking", thinking: "", signature: "sig-long" }] };
    try {
      const { done } = await start(`pi compaction ${model}`, [
        reply(
          "",
          files.map((path, index) => ({ id: `call-long-${index}`, name: "read", args: { path } })),
          metadata,
        ),
        reply("Summary: asked to read the long files."),
        // A small reported prompt keeps pi from summarizing again once the run ends.
        { ...reply("Done."), usage: { promptTokens: 1_000, completionTokens: 5, totalTokens: 1_005 } },
      ]);
      await done;
      assert.equal(requests.length, 3, `${model}: the round, pi's summary and the next round`);
      assert.equal(requests[1]!.options.tools, undefined, "the summary request has no tools");
      assert.ok(JSON.stringify(requests[2]!.messages).includes("Summary: asked to read the long files."), "compacted");
      const round = requests[2]!.messages.find((message) => message.role === "assistant" && message.tool_calls?.length);
      assert.deepEqual(round?.providerMetadata, keepsThinking ? metadata : undefined, model);
    } finally {
      modelId = "fake-model";
      for (const file of files) rmSync(join(workspaceDir, file), { force: true });
    }
  }

  // (b) Manual: a described mutation is held, not executed; the stored message carries the flag and the held change.
  {
    mode = "manual";
    const { chat, events, done } = await start("pi manual", [
      reply("I will create made.txt. Shall I go ahead?", [
        { id: "call-write", name: "write", args: { path: "made.txt", content: "x", reason: "test" } },
      ]),
      reply("This second reply must never be requested."),
    ]);
    await done;
    assert.equal(existsSync(join(workspaceDir, "made.txt")), false, "a held change must not run");
    assert.equal(requests.length, 1, "the run ends as a deferral after the round");
    const saved = await lastAssistant(chat.id);
    assert.equal(saved?.extra.mariDeferredMutations, true);
    const held = saved?.extra.mariHeldChanges as Array<Record<string, unknown>> | undefined;
    assert.equal(held?.length, 1, "the held change is stored for the Accept card");
    assert.match(JSON.stringify(held), /made\.txt/u);
    assert.match(saved?.content ?? "", /Shall I go ahead/u);
    assert.ok(
      events.some((event) => event.type === "suggestions"),
      "the Accept chip is sent",
    );
  }

  // (c) Plan: a mutation is refused by the executor floor and the model sees the refusal.
  {
    mode = "plan";
    const { chat, done } = await start("pi plan", [
      reply("", [{ id: "call-plan-write", name: "write", args: { path: "planned.txt", content: "x", reason: "t" } }]),
      reply("I would create planned.txt."),
    ]);
    await done;
    assert.equal(existsSync(join(workspaceDir, "planned.txt")), false);
    assert.match(toolMessages(requests[1]!.messages)[0]?.content ?? "", /"Only plan" mode is active/u);
    assert.equal((await lastAssistant(chat.id))?.extra.mariDeferredMutations, undefined);
  }

  // Bypass: the same described mutation runs without a hold.
  {
    mode = "bypass";
    const { chat, done } = await start("pi bypass", [
      reply("I will create bypass.txt. Shall I?", [
        { id: "call-bypass", name: "write", args: { path: "bypass.txt", content: "x", reason: "test" } },
      ]),
      reply("Created bypass.txt."),
    ]);
    await done;
    assert.equal(existsSync(join(workspaceDir, "bypass.txt")), true, "Bypass never holds");
    assert.equal((await lastAssistant(chat.id))?.extra.mariDeferredMutations, undefined);
  }

  // Manual + a mutating call with NO words (a thinking model): held, never refused; the Accept run then applies it.
  {
    mode = "manual";
    const silentWrite = (id: string) =>
      reply("", [{ id, name: "write", args: { path: "silent.txt", content: "x", reason: "test" } }]);
    const held = await start("pi manual silent", [silentWrite("silent-1"), reply("This must never be requested.")]);
    await held.done;
    assert.equal(existsSync(join(workspaceDir, "silent.txt")), false, "an un-approved silent mutation must not run");
    assert.equal(requests.length, 1, "one model request is spent on the held round");
    const saved = await lastAssistant(held.chat.id);
    assert.equal(saved?.extra.mariDeferredMutations, true);
    assert.match(JSON.stringify(saved?.extra.mariHeldChanges), /silent\.txt/u);
    assert.ok(held.events.some((event) => event.type === "suggestions"));
    assert.ok(!statusTexts(held.events).some((text) => /same app_data error|write error/u.test(text)));
    // The run right after the user's Accept (armed) applies the same silent call.
    armed = true;
    const accepted = await start(
      "pi manual accept",
      [silentWrite("silent-2"), reply("Applied silent.txt.")],
      "pi",
      service,
      held.chat.id,
    );
    await accepted.done;
    armed = false;
    assert.equal(existsSync(join(workspaceDir, "silent.txt")), true, "the armed run applies the change");
    assert.equal((await lastAssistant(held.chat.id))?.extra.mariDeferredMutations, undefined);
  }

  // The Accept run (armed) applies a call that comes with ordinary words, once, and is not held again.
  {
    mode = "manual";
    const writeCall = (id: string) => ({
      id,
      name: "write",
      args: { path: "armed.txt", content: "x", reason: "test" },
    });
    const held = await start("pi armed", [reply("I will create armed.txt. Shall I go ahead?", [writeCall("armed-1")])]);
    await held.done;
    assert.equal(existsSync(join(workspaceDir, "armed.txt")), false);
    const savedHeld = await lastAssistant(held.chat.id);
    assert.match(String(savedHeld?.extra.mariWorkspaceContinuity), /armed\.txt/u, "the held call is in the continuity");
    assert.match(String(savedHeld?.extra.mariWorkspaceContinuity), /HELD for the user's approval/u);
    armed = true;
    const secondCall = { id: "armed-3", name: "write", args: { path: "armed-b.txt", content: "y", reason: "test" } };
    const accepted = await start(
      "pi armed accept",
      [
        reply("Approved, creating armed.txt.", [writeCall("armed-2")]),
        reply("Now also armed-b.txt.", [secondCall]),
        reply("This must never be requested."),
      ],
      "pi",
      service,
      held.chat.id,
      "I accept the proposed change.",
    );
    await accepted.done;
    assert.equal(existsSync(join(workspaceDir, "armed.txt")), true, "round 1 applies the accepted call");
    assert.equal(toolMessages(requests[1]!.messages).length, 1);
    assert.equal(existsSync(join(workspaceDir, "armed-b.txt")), false, "a second, new mutation is held");
    assert.equal(requests.length, 2, "the run ends as a new deferral");
    const savedAgain = await lastAssistant(held.chat.id);
    assert.equal(savedAgain?.extra.mariDeferredMutations, true);
    assert.match(JSON.stringify(savedAgain?.extra.mariHeldChanges), /armed-b\.txt/u);
    // An armed run that only CLAIMS it is done, with no call, tried no change. Withhold the unsupported claim and keep the
    // notice flag (#8711).
    const claim = await start(
      "pi armed claim",
      [reply("I have updated armed2.txt for you."), reply("This must never be requested.")],
      "pi",
      service,
      held.chat.id,
    );
    await claim.done;
    armed = false;
    assert.equal(requests.length, 1);
    const armedReply = await lastAssistant(held.chat.id);
    assert.equal(armedReply?.content, "I can’t verify that I made that change.");
    assert.equal(armedReply?.extra.mariNothingChanged, true);
  }

  // A held-change claim on a run that tried a change but held nothing is sent back once, then replaced by an honest
  // line. In a run that tried no change the words stay, with the notice flag (#8711).
  {
    mode = "auto";
    for (const text of [
      "I have changes ready. Review them below and accept to apply them; nothing was applied yet.",
      "Held for your review — the change card is ready.",
      "The change is staged and waiting for your approval.",
      "The rename is held for review.",
    ])
      assert.equal(workspaceTextClaimsHeldChange(text), true, text);
    for (const text of [
      "The character card has a tag field you can edit.",
      "I read the card and the lorebook; here is what they say.",
      "Want me to make that change?",
      "I'm waiting for your approval to continue.",
      // #8711: code, a blockquote or a quoted phrase is never her claim.
      'The check looks for phrases like "held for your review" and `the change card is ready`.',
      "> Held for your review — the change card is ready.",
      "```\nThe change is staged and waiting for your approval.\n```",
    ])
      assert.equal(workspaceTextClaimsHeldChange(text), false, text);
    const readCall = (id: string) => ({ id, name: "read", args: { path: "hello.txt" } });
    const failedEdit = (id: string) => ({
      id,
      name: "edit",
      args: { path: "hello.txt", edits: [{ oldText: "not in the file", newText: "x" }], reason: "t" },
    });
    const { chat, done } = await start("pi held claim", [
      reply("", [failedEdit("held-e1")]),
      reply("Held for your review — the change card is ready."),
      reply("The edit failed; no change was made."),
    ]);
    await done;
    assert.equal(requests.length, 3, "exactly one repair request");
    assert.match(requests[2]!.messages.filter((m) => m.role === "user").pop()?.content ?? "", /Nothing is held/u);
    const stored = await lastAssistant(chat.id);
    assert.equal(stored?.content, "The edit failed; no change was made.");
    assert.doesNotMatch(stored?.content ?? "", /Held for your review/u);

    // The model repeats the claim after the repair: the honest line replaces it, with no further request.
    const repeated = await start("pi held claim repeated", [
      reply("", [failedEdit("held-e2")]),
      reply("Held for your review — the change card is ready."),
      reply("Held for your review — the change card is ready."),
    ]);
    await repeated.done;
    assert.equal(requests.length, 3);
    assert.match((await lastAssistant(repeated.chat.id))?.content ?? "", /did not make or hold any change/u);

    // After only a read nothing was tried: no repair, no canned line.
    const readOnly = await start("pi held claim read only", [
      reply("", [readCall("held-r1")]),
      reply("Held for your review — the change card is ready."),
      reply("This must never be requested."),
    ]);
    await readOnly.done;
    assert.equal(requests.length, 2, "no repair request");
    const readOnlyReply = await lastAssistant(readOnly.chat.id);
    assert.equal(readOnlyReply?.content, "I can’t verify that I made that change.");
    assert.equal(readOnlyReply?.extra.mariNothingChanged, true);
  }

  // (d) Abort stops the run immediately: no tool starts, no further request.
  {
    mode = "auto";
    let started!: () => void;
    const requestStarted = new Promise<void>((resolve) => (started = resolve));
    const { events, done } = await start("pi abort", [
      (options) => {
        started();
        return new Promise<ChatCompletionResult>((_resolve, reject) => {
          options.signal?.addEventListener("abort", () => reject(new Error("Request aborted")), { once: true });
        });
      },
      reply("This reply must never be requested."),
    ]);
    await requestStarted;
    await service.abort();
    await done;
    assert.equal(requests.length, 1);
    assert.ok(!events.some((event) => event.type === "tool_start"));
    assert.equal((await service.status(null, null)).active, false);
  }

  // (d2) #10138: Termux reports "android", where no shell sandbox exists. A shell step refuses before it walks the
  // workspace, so Stop ends the run at once. The closed gate stands in for a walk that takes minutes on a phone.
  {
    mode = "auto";
    const fsPromises = createRequire(import.meta.url)("node:fs/promises") as typeof import("node:fs/promises");
    const originalReaddir = fsPromises.readdir;
    const workspacePaths = [workspaceDir, realpathSync(workspaceDir)];
    let scanned = false;
    let walkStarted!: () => void;
    const walking = new Promise<void>((resolve) => (walkStarted = resolve));
    let openGate!: () => void;
    const gate = new Promise<void>((resolve) => (openGate = resolve));
    fsPromises.readdir = (async (...args: Parameters<typeof originalReaddir>) => {
      if (workspacePaths.some((root) => String(args[0]).startsWith(root))) {
        scanned = true;
        walkStarted();
        await gate;
      }
      return originalReaddir(...args);
    }) as typeof originalReaddir;
    syncBuiltinESMExports();
    const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
    Object.defineProperty(process, "platform", { ...platform, value: "android" });
    let asked!: () => void;
    const askedAgain = new Promise<void>((resolve) => (asked = resolve));
    const shell = { id: "stop-shell", name: "bash", args: { command: "ls packages/server/data/storage | head -40" } };
    const { events, done } = await start("pi stop during shell", [
      reply("", [shell]),
      (options) => {
        asked();
        return new Promise<ChatCompletionResult>((_resolve, reject) => {
          options.signal?.addEventListener("abort", () => reject(new Error("Request aborted")), { once: true });
        });
      },
      reply("This reply must never be requested."),
    ]);
    try {
      await Promise.race([walking, askedAgain]);
      await service.abort();
      const ended = await Promise.race([
        done.then(() => true),
        new Promise<boolean>((resolve) => setTimeout(resolve, 5_000, false)),
      ]);
      assert.equal(ended, true, "Stop ends the run while the shell step is live");
      assert.equal(scanned, false, "a shell step with no sandbox never walks the workspace");
      assert.ok(events.some((event) => event.type === "tool_start"));
      assert.equal(requests.length, 2, "no request after Stop");
      assert.match(
        toolMessages(requests[1]!.messages).at(-1)?.content ?? "",
        /no supported OS sandbox is available on android\. Use Professor Mari's structured read/u,
      );
      const status = await service.status(null, null);
      assert.equal(status.active, false);
      assert.notEqual(status.latestRun?.outcome, "running");
    } finally {
      openGate();
      fsPromises.readdir = originalReaddir;
      syncBuiltinESMExports();
      Object.defineProperty(process, "platform", platform);
      await done;
    }
  }

  // (g) #8711: a flagged closing answer keeps drafts and explanations. Direct false success reports
  // are corrected without a second model call. The nothingChanged flag remains diagnostic metadata.
  // Narration beside a command, and a run that tried a change (a shell command, a failed
  // or a held change), are repaired as before. Both runtimes.
  {
    const draftList = [
      "Here are 12 short item descriptions you can paste into another screen:",
      ...Array.from({ length: 11 }, (_, index) =>
        index % 2 === 0
          ? `${index + 1}. Starlit lantern ${index + 1}: a brass lantern that is created from a fallen star.`
          : `${index + 1}. Rainy-day ledger ${index + 1}: old letters that are saved for a quiet evening.`,
      ),
      "12. Fortune card: Your fate has been written in starlight.",
    ].join("\n");
    // The issue's step 5: asked whether her reply format could confuse the review system, she explains the flow.
    const step5 =
      "Possibly. If a reply that made no change says a change is held for your review, or that a change card is ready, the check replaces it. In Manual mode, every edit is held for your approval until you press Accept.";
    const correction = "I can’t verify that I made that change.";
    const closing: Array<[text: string, flagged: boolean, expected?: string]> = [
      [draftList, true],
      ['A reply like "The entry is created and the card was updated." reads as a finished change.', false],
      ["```text\nstatus: it is saved\nThe change is held for your review.\n```\nThat block is only an example.", false],
      ["> Your changes are saved.\n\nThat line is a quote.", false],
      ["In Accept edits mode, each change is applied right away and a change card is added under my reply.", true],
      [step5, true],
      ["Done! Your greeting has been updated.", true, correction],
      ["Yes, it's saved.", true, correction],
      ["Sure, I've staged the rename for your review.", true, correction],
    ];
    const answer = (runtime: "pi" | "classic", text: string, calls: Call[] = []) =>
      runtime === "pi"
        ? reply(text, calls)
        : reply(
            JSON.stringify({
              say: text,
              commands: calls.map((call) => ({ name: call.name, arguments: call.args })),
              stop: calls.length === 0,
            }),
          );
    const lastUserText = (index: number) =>
      requests[index]!.messages.filter((message) => message.role === "user").pop()?.content ?? "";
    const flagEvents = (events: Array<{ type: string; data?: unknown }>) =>
      events.filter((event) => event.type === "metadata" && (event.data as { nothingChanged?: boolean }).nothingChanged)
        .length;
    const historyService = makeService(false);
    for (const runtime of ["pi", "classic"] as const) {
      mode = "auto";
      for (const [text, flagged, expected = text] of closing) {
        const label = `${runtime}: ${text.slice(0, 40)}`;
        const run = await start(
          `closing ${label}`,
          [answer(runtime, text), answer(runtime, "Never requested.")],
          runtime,
        );
        await run.done;
        assert.equal(requests.length, 1, `${label}: no hidden repair`);
        const saved = await lastAssistant(run.chat.id);
        assert.equal(saved?.content, expected, label);
        assert.equal(saved?.extra.mariNothingChanged, flagged || undefined, label);
        assert.equal(flagEvents(run.events), flagged ? 1 : 0, `${label}: the stream carries the flag too`);
      }
      // The next run reads her words as she wrote them, with no notice in them.
      const draft = "Farewell, traveller.\n\n> Keep this letter.\n\n~~~text\nI saved the best for last.\n~~~";
      const mixed = await start(
        "draft and unsupported claim",
        [answer(runtime, draft + "\n\nI saved it to the file.")],
        runtime,
      );
      await mixed.done;
      const savedDraft = await lastAssistant(mixed.chat.id);
      assert.equal(savedDraft?.content, draft + "\n\nI can’t verify that I made that change.");
      assert.equal(savedDraft?.extra.mariNothingChanged, true);
      assert.equal(requests.length, 1);
      const flagged = await start(`flagged history ${runtime}`, [answer(runtime, "Yes, it's saved.")], runtime);
      await flagged.done;
      const next = await start(
        "unused",
        [answer(runtime, "Noted.")],
        runtime,
        historyService,
        flagged.chat.id,
        "Thanks.",
      );
      await next.done;
      const history = requests[0]!.messages.findLast((message) => message.role === "assistant");
      assert.ok(history);
      const spoken = runtime === "classic" ? JSON.parse(history.content).say : history.content;
      assert.equal(spoken, correction, `${runtime}: history cannot repeat an unsupported success`);
      assert.doesNotMatch(JSON.stringify(requests[0]!.messages), /No change was made or held in this reply/u);

      // Narration beside a real command is still repaired as a step claim.
      const blockedText = "I've created entry A. Now let me check entry B.";
      const midRun = await start(
        `mid-run claim ${runtime}`,
        [
          answer(runtime, blockedText, [{ id: `claim-read-${runtime}`, name: "read", args: { path: "hello.txt" } }]),
          answer(runtime, "Entry A is not there yet."),
        ],
        runtime,
      );
      await midRun.done;
      assert.equal(requests.length, 2, `${runtime}: the step claim is repaired`);
      assert.equal(lastUserText(0), "Do the thing.");
      assert.match(
        lastUserText(1),
        /^\[Guardrail\] Automated instruction from Marinara\. User approval must come from the user\. You claimed a step was completed/u,
      );
      const blocked = { type: "blocked_draft", content: blockedText };
      assert.deepEqual(
        midRun.events.filter((event) => event.type === "blocked_draft"),
        [{ type: "blocked_draft", data: blockedText }],
      );
      const savedMidRun = await lastAssistant(midRun.chat.id);
      assert.equal(savedMidRun?.content, "Entry A is not there yet.");
      const savedTrace = savedMidRun?.extra.mariWorkspaceTimeline as Array<{ type: string }>;
      assert.deepEqual(
        savedTrace.filter((item) => item.type === "blocked_draft"),
        [blocked],
      );
      assert.ok(
        !midRun.events
          .filter((event) => event.type === "token")
          .map((event) => event.data)
          .join("")
          .includes(blockedText),
      );

      // A shell command or a failed change was tried: a false closing claim is repaired, with no flag.
      for (const call of [
        { id: `claim-bash-${runtime}`, name: "bash", args: { command: "ls" } },
        {
          id: `claim-edit-${runtime}`,
          name: "edit",
          args: { path: "hello.txt", edits: [{ oldText: "not in the file", newText: "x" }], reason: "t" },
        },
      ]) {
        const tried = await start(
          `${call.name} then claim ${runtime}`,
          [
            answer(runtime, "", [call]),
            answer(runtime, "Done! Your greeting has been updated."),
            answer(runtime, "Nothing changed yet."),
          ],
          runtime,
        );
        await tried.done;
        assert.equal(requests.length, 3, `${runtime} ${call.name}: the claim is repaired`);
        assert.match(lastUserText(2), /^\[Guardrail\].*no mutating command succeeded/u);
        const saved = await lastAssistant(tried.chat.id);
        assert.equal(saved?.content, "Nothing changed yet.");
        assert.equal(saved?.extra.mariNothingChanged, undefined);
      }

      // Manual holds the change: classic repairs the claim beside it, pi replaces the words with the held line.
      mode = "manual";
      const heldWrite: Call = {
        id: `claim-held-${runtime}`,
        name: "write",
        args: { path: `held-claim-${runtime}.txt`, content: "x", reason: "t" },
      };
      const held = await start(
        `held change claim ${runtime}`,
        [answer(runtime, "Done! I updated the file.", [heldWrite]), answer(runtime, "I have not changed anything.")],
        runtime,
      );
      await held.done;
      assert.equal(existsSync(join(workspaceDir, `held-claim-${runtime}.txt`)), false);
      if (runtime === "classic") {
        assert.equal(requests.length, 2, "classic: a claim beside a held change is repaired");
        assert.match(lastUserText(1), /no mutating command succeeded/u);
        const draftOnly = await start(
          "classic blocked draft with no final answer",
          [
            answer(runtime, "Done! I updated the file.", [heldWrite]),
            reply(JSON.stringify({ say: "", stop: true, suggestions: [{ label: "Continue", prompt: "Continue" }] })),
          ],
          runtime,
        );
        await draftOnly.done;
        const savedDraftOnly = await lastAssistant(draftOnly.chat.id);
        assert.match(savedDraftOnly?.content ?? "", /blocked draft is saved/u);
        assert.doesNotMatch(savedDraftOnly?.content ?? "", /finished workspace steps/u);
        const draftTrace = savedDraftOnly?.extra.mariWorkspaceTimeline as Array<{ type: string; content?: string }>;
        assert.ok(
          draftTrace.some((item) => item.type === "blocked_draft" && item.content === "Done! I updated the file."),
        );
        assert.ok(!draftTrace.some((item) => item.type === "tool"));
      } else {
        assert.equal(requests.length, 1);
        assert.match((await lastAssistant(held.chat.id))?.content ?? "", /^I have changes ready\./u);
      }
      assert.equal((await lastAssistant(held.chat.id))?.extra.mariNothingChanged, undefined);
    }
    mode = "auto";

    // pi: flagged words beside a rejected `ask` card count as a closing answer, but the run goes on, and words a later
    // round sets (a held change's line, a wordless card's question) carry no flag of theirs.
    const rejectedAsk = (id: string): Call => ({ id, name: "ask", args: {} });
    const tone = { question: "Which tone?", options: [{ label: "Dark" }, { label: "Light" }] };
    const replaced: Array<[label: string, then: ReturnType<typeof reply>, words: RegExp, manual?: boolean]> = [
      ["a wordless card", reply("", [{ id: "flag-card", name: "ask", args: { questions: [tone] } }]), /Which tone\?/u],
      [
        "a held change",
        reply("", [{ id: "flag-held", name: "write", args: { path: "flag-held.txt", content: "x", reason: "t" } }]),
        /^I have changes ready\./u,
        true,
      ],
    ];
    for (const [label, then, words, manual] of replaced) {
      mode = manual ? "manual" : "auto";
      const run = await start(
        `flag then ${label}`,
        [reply("Done! Your greeting has been updated.", [rejectedAsk(`flag-ask-${label}`)]), then],
        "pi",
      );
      await run.done;
      const saved = await lastAssistant(run.chat.id);
      assert.match(saved?.content ?? "", words, label);
      assert.equal(saved?.extra.mariNothingChanged, undefined, `${label}: the flag left with the flagged words`);
    }
    mode = "auto";
  }

  // A model that repeats one invalid tool call is stopped by the repeated-failure rule (pi answers such calls itself).
  {
    mode = "auto";
    const bad = (n: number) => reply("", [{ id: `bad-${n}`, name: "no_such_tool", args: {} }]);
    const { events, done } = await start("pi repeated invalid", [bad(1), bad(2), bad(3), bad(4), bad(5), bad(6)]);
    await done;
    assert.equal(requests.length, MAX_REPEATED_COMMAND_FAILURES, "the third identical failure stops the run");
    assert.ok(statusTexts(events).some((text) => /same no_such_tool error/u.test(text)));
  }

  // A long terminal error is compacted in the trace but stays complete in the saved answer.
  {
    mode = "auto";
    const path = `${"x".repeat(220)}.txt`;
    const failedReads = Array.from({ length: MAX_REPEATED_COMMAND_FAILURES }, (_, index) =>
      reply("I tried to read the file.", [{ id: `long-read-${index}`, name: "read", args: { path } }]),
    );
    const { chat, done } = await start("pi repeated failure with a long filename", failedReads);
    await done;
    const saved = await lastAssistant(chat.id);
    assert.ok(saved);
    const note = saved.content.split("\n\n").at(-1) ?? "";
    assert.match(note, /same read error/u);
    assert.ok(note.includes(path));
    assert.ok(note.length > 320);
    const replay = await replayedAssistantText(chat.id);
    assert.equal(replay.at(-1), saved.content);
    assert.equal(replay.filter((text) => text.includes("same read error")).length, 1);
  }

  // Ask-latch: a question in a turn whose only call pi rejects still binds the run, so a silent write next round is refused.
  {
    mode = "auto";
    const { done } = await start("pi ask latch", [
      reply("Shall I save it now?", [{ id: "call-bad", name: "no_such_tool", args: {} }]),
      reply("", [{ id: "call-silent", name: "write", args: { path: "latched.txt", content: "x", reason: "t" } }]),
      reply("I will wait for your answer."),
    ]);
    await done;
    assert.equal(existsSync(join(workspaceDir, "latched.txt")), false, "a silent write after asking must not run");
    assert.match(toolMessages(requests[2]!.messages).pop()?.content ?? "", /already asked the user for approval/u);
  }

  // The same question next to a rejected call AND a write holds the write and ends the run.
  {
    mode = "auto";
    const { chat, done } = await start("pi ask hold", [
      reply("Shall I save it now?", [
        { id: "call-bad2", name: "no_such_tool", args: {} },
        { id: "call-write2", name: "write", args: { path: "held.txt", content: "x", reason: "t" } },
      ]),
      reply("This reply must never be requested."),
    ]);
    await done;
    assert.equal(existsSync(join(workspaceDir, "held.txt")), false);
    assert.equal(requests.length, 1);
    assert.equal((await lastAssistant(chat.id))?.extra.mariDeferredMutations, true);
  }

  // The tool round cap also counts rounds that only show chips next to a rejected call.
  {
    mode = "auto";
    maxToolRounds = 2;
    const chips = [{ label: "Yes", prompt: "Yes, go on." }];
    const { chat, events, done } = await start("pi cap", [
      reply("", [
        { id: "cap-1a", name: "suggestions", args: { chips } },
        { id: "cap-1b", name: "bad_one", args: {} },
      ]),
      reply("", [
        { id: "cap-2a", name: "suggestions", args: { chips } },
        { id: "cap-2b", name: "bad_two", args: {} },
      ]),
      // The final summary turn: no tools offered, and a call in it never runs.
      reply("Here is what I found.", [
        { id: "cap-3", name: "write", args: { path: "cap.txt", content: "x", reason: "t" } },
      ]),
    ]);
    await done;
    maxToolRounds = undefined;
    assert.equal(requests.length, 3);
    assert.equal(requests[2]!.options.tools, undefined);
    assert.equal(existsSync(join(workspaceDir, "cap.txt")), false);
    assert.match((await lastAssistant(chat.id))?.content ?? "", /^Here is what I found\./u);
    assert.ok(statusTexts(events).some((text) => /Tool round limit reached/u.test(text)));
  }

  // A wordless summary can end the run with both a stopped-call note and a continuation instruction.
  for (const laterTool of [false, true]) {
    mode = "auto";
    maxToolRounds = laterTool ? 2 : 1;
    const narration = "I checked the first record.";
    const { chat, done } = await start(`pi cap with two terminal notes ${laterTool}`, [
      reply(narration, [{ id: "cap-notes-read", name: "read", args: { path: "hello.txt" } }]),
      ...(laterTool ? [reply("", [{ id: "cap-notes-later", name: "read", args: { path: "hello.txt" } }])] : []),
      reply("", [{ id: "cap-notes-extra", name: "read", args: { path: "hello.txt" } }]),
    ]);
    await done;
    maxToolRounds = undefined;
    const saved = await lastAssistant(chat.id);
    assert.ok(saved);
    const [answer, stoppedCall, continuation] = saved.content.split("\n\n");
    assert.equal(answer, narration);
    assert.match(stoppedCall ?? "", /tried to call more tools/u);
    assert.match(continuation ?? "", /Tool round limit reached/u);
    assert.deepEqual(
      await replayedAssistantText(chat.id),
      laterTool ? [narration, `${stoppedCall}\n\n${continuation}`] : [saved.content],
    );
  }

  // A final answer with chips is one model request, and the stored answer is the first text.
  {
    mode = "auto";
    const { chat, events, done } = await start("pi chips", [
      reply("Here is your answer.", [
        { id: "chips-1", name: "suggestions", args: { chips: [{ label: "More", prompt: "Tell me more." }] } },
      ]),
      reply("A second answer that must never be requested."),
    ]);
    await done;
    assert.equal(requests.length, 1);
    assert.equal((await lastAssistant(chat.id))?.content, "Here is your answer.");
    assert.ok(events.some((event) => event.type === "suggestions"));
  }

  // #8803: Gemma's double wrapper still carries useful, passive chips. One request, including on reload.
  {
    const answer = "The opening is ready.";
    const labels = ["Play from here", "Check other fields", "Start a clean chat"];
    const suffix = [
      "<suggestions>",
      "<chips>",
      "<chips>",
      ...labels.map((label) => `<chip label="${label}" prompt="${label}, please." entity="chat" />`),
      "</chips>",
      "</suggestions>",
    ].join("\n");
    const raw = answer + "\n" + suffix;
    for (const runtime of ["pi", "classic"] as const) {
      const { chat, events, done } = await start(
        "recovered chips",
        [
          async (options, onToken) => {
            const stream = options.onToken ?? onToken;
            stream?.(answer + "\n");
            for (const char of suffix) stream?.(char);
            return reply(raw);
          },
        ],
        runtime,
      );
      await done;
      assert.equal(requests.length, 1, runtime);
      const saved = await lastAssistant(chat.id);
      assert.equal(saved?.content, answer, runtime);
      assert.deepEqual(
        (saved?.extra.mariSuggestions as Array<{ label: string }>).map((chip) => chip.label),
        labels,
      );
      assert.ok(events.some((event) => event.type === "suggestions"));
      assert.doesNotMatch(
        JSON.stringify(events.filter((event) => ["draft", "token"].includes(event.type))),
        /<su|<chip/,
      );
    }
    const real = { label: "Real", prompt: "Use this." };
    const actual = await start("native suggestions win", [
      reply(raw, [{ id: "real", name: "suggestions", args: { chips: [real] } }]),
    ]);
    await actual.done;
    const actualRow = await lastAssistant(actual.chat.id);
    assert.equal(actualRow?.content, answer);
    assert.deepEqual(
      (actualRow?.extra.mariSuggestions as Array<{ label: string }>).map((chip) => chip.label),
      [real.label],
    );
    const fenced = "```xml\n" + suffix + "\n```";
    const malformed = suffix.replace('label="Play from here"', 'action="open"');
    for (const example of [fenced, malformed, suffix + "\nFurther explanation."]) {
      const { chat, done } = await start("keep example", [reply(example)]);
      await done;
      assert.equal((await lastAssistant(chat.id))?.content, example);
      assert.equal((await lastAssistant(chat.id))?.extra.mariSuggestions, undefined);
    }
  }

  // Chips with no words are not the answer yet: the run goes on, keeps the chips and stores the next text.
  {
    mode = "auto";
    const { chat, events, done } = await start("pi chips first", [
      reply("", [
        { id: "chips-2", name: "suggestions", args: { chips: [{ label: "More", prompt: "Tell me more." }] } },
      ]),
      reply("Now the answer."),
    ]);
    await done;
    assert.equal(requests.length, 2);
    assert.equal((await lastAssistant(chat.id))?.content, "Now the answer.");
    assert.ok(events.some((event) => event.type === "suggestions"));
  }

  // The connection's own reasoning setting reaches a pi run; classic keeps forcing it off.
  {
    mode = "auto";
    defaultParameters = JSON.stringify({ reasoningEffort: "medium" });
    const pi = await start("pi reasoning", [reply("Thought about it.")]);
    await pi.done;
    assert.equal(requests[0]!.options.reasoningEffort, "medium");
    assert.equal(requests[0]!.options.enableThinking, true);
    const classic = await start(
      "classic reasoning",
      [reply(JSON.stringify({ say: "Classic.", commands: [], stop: true }))],
      "classic",
    );
    await classic.done;
    defaultParameters = null;
    assert.equal(requests[0]!.options.reasoningEffort, "none");
    assert.equal(requests[0]!.options.enableThinking, undefined);
  }

  // (e) With mariRuntime = classic the pi path is never entered and the JSON protocol is used.
  {
    mode = "auto";
    const { done } = await start(
      "classic",
      [reply(JSON.stringify({ say: "Plain classic answer.", commands: [], stop: true }))],
      "classic",
    );
    await done;
    assert.equal(piEntered, 0, "classic must not enter the pi runtime");
    assert.deepEqual(runtimeSeen, ["classic"]);
    assert.equal(requests[0]!.options.tools, undefined);
  }

  // Textual mode: a connection without native tool calls runs pi with the calls written as text.
  {
    const call = (name: string, args: Record<string, unknown>) =>
      `<tool_call>${JSON.stringify({ name, arguments: args })}</tool_call>`;
    mode = "auto";
    provider = "claude_subscription";
    const read = await start("textual read", [
      reply(`Reading it.\n${call("read", { path: "hello.txt" })}`),
      reply("The file says hi."),
    ]);
    await read.done;
    assert.equal(piEntered, 1, "pi runs on a connection without native tool calls");
    assert.deepEqual(runtimeSeen, ["pi"]);
    assert.equal(requests.length, 2);
    assert.equal(requests[0]!.options.tools, undefined);
    assert.equal(requests[0]!.options.toolChoice, undefined);
    const system = requests[0]!.messages.find((message) => message.role === "system")?.content ?? "";
    assert.match(system, /<text_tool_calls>/u);
    assert.ok(
      system.includes(
        '<tool_call>{"name":"suggestions","arguments":{"chips":[{"label":"Play from here","prompt":"Continue from the opening."}]}}</tool_call>',
      ),
    );
    assert.match(system, /- suggestions:/u);
    for (const request of requests) {
      assert.ok(!request.messages.some((message) => message.role === "tool" || message.tool_calls));
    }
    const replayed = requests[1]!.messages.filter((message) => message.role !== "system");
    assert.deepEqual(
      replayed.map((message) => message.role),
      ["user", "assistant", "user"],
    );
    assert.match(replayed[1]!.content, /<tool_call>\{"name":"read"/u);
    assert.match(replayed[2]!.content, /workspace_command_result name="read" success="true"/u);
    assert.match(replayed[2]!.content, /hi from the workspace file/u);
    assert.equal((await lastAssistant(read.chat.id))?.content, "The file says hi.");
    assert.ok(!JSON.stringify(read.events).includes("tool_call"), "the call text never reaches the user");

    // DeepSeek V4 writes its own call markup as text, with spaced identifiers ("app data", "lorebook get entry").
    const dsml = await start("textual dsml", [
      reply(
        'Reading it.\n<｜DSML｜tool_calls>\n<｜DSML｜invoke name="read">\n<｜DSML｜parameter name="path" string="true">hello.txt</｜DSML｜parameter>\n</｜DSML｜invoke>\n</｜DSML｜tool_calls>',
      ),
      reply("The file says hi."),
    ]);
    await dsml.done;
    assert.equal(requests.length, 2, "the DSML call ran and the run continued");
    assert.match(requests[1]!.messages.at(-1)!.content, /hi from the workspace file/u);
    assert.ok(!JSON.stringify(dsml.events).includes("DSML"), "the markup never reaches the user");
    const [spaced] = parseTextualToolCalls(
      '<｜DSML｜tool_calls><｜DSML｜invoke name="app data"><｜DSML｜parameter name="action" string="true">lorebook get entry</｜DSML｜parameter><｜DSML｜parameter name="apply" string="false">true</｜DSML｜parameter></｜DSML｜invoke></｜DSML｜tool_calls>',
      [{ type: "function", function: { name: "app_data", description: "", parameters: {} } }],
    );
    assert.equal(spaced?.function.name, "app_data");
    assert.deepEqual(JSON.parse(spaced!.function.arguments), { action: "lorebook.getEntry", apply: true });

    // Other models' call markup: each format reads as one known call and strips to the prose.
    const readTool = [{ type: "function" as const, function: { name: "read", description: "", parameters: {} } }];
    const markupCases: Array<[string, string]> = [
      [
        "deepseek",
        '<｜tool▁calls▁begin｜><｜tool▁call▁begin｜>function<｜tool▁sep｜>read\n```json\n{"path":"a.txt"}\n```<｜tool▁call▁end｜><｜tool▁calls▁end｜>',
      ],
      [
        "kimi",
        '<|tool_calls_section_begin|><|tool_call_begin|>functions.read:0<|tool_call_argument_begin|>{"path":"a.txt"}<|tool_call_end|><|tool_calls_section_end|>',
      ],
      ["glm", "<tool_call>read\n<arg_key>path</arg_key>\n<arg_value>a.txt</arg_value>\n</tool_call>"],
      ["qwen", "<tool_call>\n<function=read>\n<parameter=path>\na.txt\n</parameter>\n</function>\n</tool_call>"],
      ["qwen bare", "<function=read>\n<parameter=path>\na.txt\n</parameter>\n</function>"],
      [
        "minimax",
        '<minimax:tool_call>\n<invoke name="read">\n<parameter name="path">a.txt</parameter>\n</invoke>\n</minimax:tool_call>',
      ],
      ["mistral", '[TOOL_CALLS]read[ARGS]{"path":"a.txt"}'],
      ["mistral list", '[TOOL_CALLS][{"name":"read","arguments":{"path":"a.txt"}}]'],
    ];
    for (const [label, markup] of markupCases) {
      const [parsed, ...more] = parseTextualToolCalls(`Looking.\n${markup}`, readTool);
      assert.equal(parsed?.function.name, "read", `${label}: name`);
      assert.equal(more.length, 0, `${label}: one call`);
      assert.deepEqual(JSON.parse(parsed!.function.arguments), { path: "a.txt" }, `${label}: arguments`);
      assert.equal(stripTextualToolCalls(`Looking.\n${markup}`, readTool), "Looking.", `${label}: strip`);
    }
    assert.equal(parseTextualToolCalls("Use the read tool.", readTool).length, 0);
    assert.equal(
      parseTextualToolCalls("<tool_call>nope\n<arg_key>a</arg_key><arg_value>b</arg_value></tool_call>", readTool)
        .length,
      0,
    );
    assert.equal(
      parseTextualToolCalls('<tool_call>{"name":"read","arguments":{"path":"a.txt"}}</tool_call>', readTool).length,
      1,
    );

    // Two unclosed GLM calls must not merge into one; a literal [TOOL_CALLS] in prose is not a call.
    const twoGlm =
      "<tool_call>read\n<arg_key>path</arg_key><arg_value>A</arg_value>\n<tool_call>read\n<arg_key>path</arg_key><arg_value>B</arg_value>";
    assert.equal(parseTextualToolCalls(twoGlm, readTool).length, 0);
    assert.equal(parseTextualToolCalls(`${twoGlm}</tool_call>`, readTool).length, 1);
    assert.equal(parseTextualToolCalls('Say [TOOL_CALLS] then x [{"name":"read","arguments":{}}]', readTool).length, 0);
    assert.equal(
      stripTextualToolCalls('Say [TOOL_CALLS]nope[ARGS]{"a":1} now\n[TOOL_CALLS]read[ARGS]{"path":"a"} tail', readTool),
      'Say [TOOL_CALLS]nope[ARGS]{"a":1} now\n tail',
    );

    // Parsing and stripping stay linear on adversarial input (ReDoS).
    const pairs = "<arg_key>k</arg_key><arg_value>v</arg_value>".repeat(30);
    const adversarial: Array<[string, string]> = [
      ["glm bad tail", `<tool_call>read ${pairs} tail`],
      ["fence spaces", `\`\`\`${" ".repeat(20000)}`],
      ["deepseek spaces", `<｜tool▁sep｜>read\`\`\`json${" ".repeat(20000)}`],
      ["deepseek sep spaces", `<｜tool▁sep｜>${" ".repeat(20000)}`],
      ["prose", "The quick brown fox jumps over the lazy dog. ".repeat(4500)],
      ...[
        "<｜tool▁sep｜>read```",
        "<|tool_call_begin|>read<|tool_call_argument_begin|>",
        "<tool_call>read ",
        "<function=read>",
        "<parameter=a>",
        '<minimax:tool_call><invoke name="read"><parameter name="a">',
        "[TOOL_CALLS]",
        "<tool_code>",
        "<|python_tag|>",
        '<｜DSML｜tool_calls><｜DSML｜invoke name="read"><｜DSML｜parameter name="a">',
        "<arg_key>",
        "```",
      ].map((open): [string, string] => [`open ${open.slice(0, 20)}`, open.repeat(2000)]),
    ];
    let slowest = 0;
    for (const [label, input] of adversarial) {
      for (const [op, run] of [
        ["parse", () => parseTextualToolCalls(input, readTool)],
        ["strip", () => stripTextualToolCalls(input, readTool)],
      ] as const) {
        const startedAt = performance.now();
        run();
        const ms = performance.now() - startedAt;
        assert.ok(ms < 250, `${label} ${op} took ${Math.round(ms)} ms`);
        slowest = Math.max(slowest, ms);
      }
    }
    console.log(`Adversarial parser inputs: slowest call ${Math.round(slowest)} ms.`);

    // Understood request (#5740) on pi: the round's words, the mutating command, then the observed outcome.
    const write = await start("textual write", [
      reply(`Creating it.\n${call("write", { path: "textual.txt", content: "x", reason: "t" })}`),
      reply("Created textual.txt."),
    ]);
    await write.done;
    assert.equal(existsSync(join(workspaceDir, "textual.txt")), true);
    const record = (service as unknown as { latestUnderstoodRequest: Record<string, unknown> }).latestUnderstoodRequest;
    assert.equal(record.text, "Creating it.");
    assert.deepEqual(record.commands, ["write"]);
    assert.equal(record.outcome, "applied");
    assert.ok(record.messageId, "the record is bound to the saved message");

    mode = "manual";
    const held = await start("textual manual", [
      reply(
        `I will create it. Shall I go ahead?\n${call("write", { path: "textual-held.txt", content: "x", reason: "t" })}`,
      ),
      reply("This reply must never be requested."),
    ]);
    await held.done;
    assert.equal(existsSync(join(workspaceDir, "textual-held.txt")), false, "a held textual call must not run");
    assert.equal(requests.length, 1);
    assert.equal((await lastAssistant(held.chat.id))?.extra.mariDeferredMutations, true);
    assert.equal(
      (service as unknown as { latestUnderstoodRequest: Record<string, unknown> }).latestUnderstoodRequest.outcome,
      "held",
    );
    provider = "custom";
    mode = "auto";

    // The pi adapter itself never parses text on a native connection. (The OpenAI provider layer does read
    // <tool_call> tags and json fences when tools were sent; this mock bypasses it, so that is not covered here.)
    const quoted = await start("native quoted", [
      reply(`Here is the format: ${call("write", { path: "quoted.txt", content: "x", reason: "t" })}`),
    ]);
    await quoted.done;
    assert.equal(existsSync(join(workspaceDir, "quoted.txt")), false);
    assert.equal(requests.length, 1);
    assert.match((await lastAssistant(quoted.chat.id))?.content ?? "", /Here is the format/u);
  }

  // The status reports the selected and the active runtime.
  {
    await settings.set(MARI_RUNTIME_SETTINGS_KEY, "pi");
    const status = await service.status(null, null);
    assert.equal(status.runtimeSelected, "pi");
    assert.equal(status.runtimeActive, "pi");
  }

  // A question by itself must not trigger a second provider call.
  {
    mode = "auto";
    const { events, chat, done } = await start("chip round", [
      reply("Do you want a short version or a long one?"),
      reply("Extra words.", [
        { id: "chipfix-1", name: "suggestions", args: { chips: [{ label: "Short", prompt: "Short version." }] } },
        { id: "chipfix-2", name: "write", args: { path: "chip-round.txt", content: "x", reason: "test" } },
      ]),
    ]);
    await done;
    assert.equal(requests.length, 1);
    assert.ok(!events.some((event) => event.type === "suggestions"));
    assert.equal(existsSync(join(workspaceDir, "chip-round.txt")), false);
    assert.equal((await lastAssistant(chat.id))?.content, "Do you want a short version or a long one?");
  }

  // Accept (the exact chip prompt) applies the stored held calls server-side with no model request, on both runtimes.
  {
    const realService = makeService(false);
    const acceptPrompt = "I accept the proposed change.";
    const heldFrame = (file: string) =>
      JSON.stringify({
        say: `I will create ${file}. Shall I go ahead?`,
        commands: [{ name: "write", arguments: { path: file, content: "x", reason: "test" } }],
        stop: false,
      });
    for (const runtime of ["pi", "classic"] as const) {
      mode = "manual";
      const file = `accepted-${runtime}.txt`;
      const holdReply =
        runtime === "pi"
          ? reply(`I will create ${file}. Shall I go ahead?`, [
              { id: "acc-1", name: "write", args: { path: file, content: "x", reason: "test" } },
            ])
          : reply(heldFrame(file));
      const held = await start(`accept ${runtime}`, [holdReply], runtime, realService);
      await held.done;
      assert.equal(existsSync(join(workspaceDir, file)), false, `${runtime}: held`);
      assert.equal(
        (((await lastAssistant(held.chat.id))?.extra.mariHeldCalls as unknown[]) ?? []).length,
        1,
        `${runtime}: the raw held call is stored`,
      );
      const accepted = await start("unused", [], runtime, realService, held.chat.id, acceptPrompt);
      await accepted.done;
      assert.equal(requests.length, 0, `${runtime}: Accept makes no model request`);
      assert.equal(existsSync(join(workspaceDir, file)), true, `${runtime}: the stored call is applied`);
      const saved = await lastAssistant(held.chat.id);
      assert.equal(saved?.content, "Done. I applied the change you accepted.");
      assert.equal(saved?.extra.mariDeferredMutations, undefined, `${runtime}: not a deferral`);
      assert.equal(saved?.extra.mariHeldCalls, undefined);
      assert.equal(
        (saved?.extra.generationInfo as { usage?: unknown } | undefined)?.usage,
        undefined,
        `${runtime}: no usage for a run with no model request`,
      );

      // Accept after switching to Plan: the executor floor refuses and the answer says so.
      const planFile = `accepted-plan-${runtime}.txt`;
      const heldAgain = await start(
        `accept plan ${runtime}`,
        [
          runtime === "pi"
            ? reply(`I will create ${planFile}. Shall I go ahead?`, [
                { id: "acc-2", name: "write", args: { path: planFile, content: "x", reason: "test" } },
              ])
            : reply(heldFrame(planFile)),
        ],
        runtime,
        realService,
      );
      await heldAgain.done;
      mode = "plan";
      const refused = await start("unused", [], runtime, realService, heldAgain.chat.id, acceptPrompt);
      await refused.done;
      assert.equal(requests.length, 0);
      assert.equal(existsSync(join(workspaceDir, planFile)), false, `${runtime}: Plan still refuses`);
      assert.match(
        (await lastAssistant(heldAgain.chat.id))?.content ?? "",
        /^I could not apply everything you accepted\./u,
      );

      // A typed "yes" still goes to the model with the armed pass.
      mode = "manual";
      const typedFile = `accepted-typed-${runtime}.txt`;
      const heldTyped = await start(
        `accept typed ${runtime}`,
        [
          runtime === "pi"
            ? reply(`I will create ${typedFile}. Shall I go ahead?`, [
                { id: "acc-3", name: "write", args: { path: typedFile, content: "x", reason: "test" } },
              ])
            : reply(heldFrame(typedFile)),
        ],
        runtime,
        realService,
      );
      await heldTyped.done;
      const typed = await start(
        "unused",
        [runtime === "pi" ? reply("Okay, noted.") : reply(JSON.stringify({ say: "Okay, noted.", stop: true }))],
        runtime,
        realService,
        heldTyped.chat.id,
        "yes",
      );
      await typed.done;
      assert.equal(requests.length, 1, `${runtime}: a typed reply goes to the model`);

      // More held calls than the card lists: Accept goes to the model, nothing is applied unseen.
      const many = Array.from({ length: 9 }, (_, index) => ({
        path: `accepted-many-${runtime}-${index}.txt`,
        content: "x",
        reason: "test",
      }));
      const heldMany = await start(
        `accept many ${runtime}`,
        [
          runtime === "pi"
            ? reply(
                "I will create nine files. Shall I go ahead?",
                many.map((args, index) => ({ id: `many-${index}`, name: "write", args })),
              )
            : reply(
                JSON.stringify({
                  say: "I will create nine files. Shall I go ahead?",
                  commands: many.map((args) => ({ name: "write", arguments: args })),
                  stop: false,
                }),
              ),
        ],
        runtime,
        realService,
      );
      await heldMany.done;
      const manyAccepted = await start(
        "unused",
        [runtime === "pi" ? reply("Okay, noted.") : reply(JSON.stringify({ say: "Okay, noted.", stop: true }))],
        runtime,
        realService,
        heldMany.chat.id,
        acceptPrompt,
      );
      await manyAccepted.done;
      assert.equal(requests.length, 1, `${runtime}: nine held calls are not applied by the server`);
      assert.equal(existsSync(join(workspaceDir, many[8]!.path)), false);
    }
  }

  // #11470: a lookup sent beside a change that waits for Accept runs first, once in a run, and the change is held when
  // she sends it again. Both runtimes.
  {
    const target = makeService(false);
    const look = (id: string): Call => ({ id, name: "read", args: { path: "hello.txt" } });
    const change = (id: string, path: string, content = "a guess"): Call => ({
      id,
      name: "write",
      args: { path, content, reason: "test" },
    });
    const answer = (runtime: "pi" | "classic", text: string, calls: Call[] = []) =>
      runtime === "pi"
        ? reply(text, calls)
        : reply(
            JSON.stringify({
              say: text,
              commands: calls.map((call) => ({ name: call.name, arguments: call.args })),
              stop: calls.length === 0,
            }),
          );
    const sent = (index: number) => JSON.stringify(requests[index]?.messages);
    const never = () => reply("This must never be requested.");
    const wrote = (path: string) => existsSync(join(workspaceDir, path));
    const shown = (events: Array<{ type: string; data?: unknown }>) =>
      events.flatMap((event) => (event.type === "token" ? [String(event.data)] : [])).join("");

    for (const runtime of ["pi", "classic"] as const) {
      mode = "manual";
      const file = `looked-${runtime}.txt`;
      const first = "The change to the file waits for your Accept.";
      const second = "The file says hi, so I will write hi. Shall I go ahead?";
      const mixed = await start(
        `lookup first ${runtime}`,
        [
          answer(runtime, first, [change("mix-1", file), look("mix-2")]),
          answer(runtime, second, [change("mix-3", file, "hi")]),
          never(),
        ],
        runtime,
        target,
      );
      await mixed.done;
      assert.equal(requests.length, 2, `${runtime}: one more round for the change`);
      assert.match(sent(1), /hi from the workspace file/u, `${runtime}: the result reaches her before the hold`);
      assert.match(sent(1), /The change beside them is not held and not applied/u);
      const held = await lastAssistant(mixed.chat.id);
      assert.equal(held?.content, second);
      assert.ok(!shown(mixed.events).includes(first), `${runtime}: no word of a change that does not wait yet`);
      assert.ok(!JSON.stringify(held?.extra).includes(first), `${runtime}: nor in the saved reply`);
      assert.deepEqual(
        (held?.extra.mariHeldCalls as Call[]).map(({ name, arguments: args }: any) => [name, args.content]),
        [["write", "hi"]],
        `${runtime}: only the change she sent after the lookup is held`,
      );
      assert.equal(wrote(file), false, `${runtime}: nothing runs before Accept`);
      const accepted = await start(
        "unused",
        [never()],
        runtime,
        target,
        mixed.chat.id,
        "I accept the proposed change.",
      );
      await accepted.done;
      assert.equal(requests.length, 0);
      assert.equal(readFileSync(join(workspaceDir, file), "utf8"), "hi", `${runtime}: Accept applies what was held`);

      // A model that mixes them every time ends: the second round is held, and its lookup waits for her next turn.
      const always = `always-${runtime}.txt`;
      writeFileSync(join(workspaceDir, "second.txt"), "the second lookup\n");
      const mixes = await start(
        `always mixes ${runtime}`,
        [
          answer(runtime, "I will write it.", [look("always-1"), change("always-2", always)]),
          answer(runtime, "I will write it.", [
            { id: "always-3", name: "read", args: { path: "second.txt" } },
            change("always-4", always),
          ]),
          never(),
        ],
        runtime,
        target,
      );
      await mixes.done;
      assert.equal(requests.length, 2, `${runtime}: at most one more round in a run`);
      const saved = await lastAssistant(mixes.chat.id);
      assert.equal(saved?.extra.mariDeferredMutations, true);
      assert.equal((saved?.extra.mariHeldCalls as unknown[]).length, 1, `${runtime}: the lookup is not held`);
      assert.equal(wrote(always), false);
      const next = await start("unused", [answer(runtime, "Noted.")], runtime, target, mixes.chat.id, "Wait.");
      await next.done;
      assert.match(sent(0), /the second lookup/u, `${runtime}: her next turn has the result`);

      // A change on its own is held at once, with no request more.
      const alone = await start(
        `change alone ${runtime}`,
        [answer(runtime, "I will write it.", [change("alone-1", `alone-${runtime}.txt`)]), never()],
        runtime,
        target,
      );
      await alone.done;
      assert.equal(requests.length, 1, `${runtime}: a round without a lookup makes no extra request`);
      assert.equal((await lastAssistant(alone.chat.id))?.extra.mariDeferredMutations, true);

      // She says the change waits and sends none: one repair, then an honest line.
      const vain = await start(
        `lookup then claim ${runtime}`,
        [
          answer(runtime, first, [look("vain-1"), change("vain-2", `vain-${runtime}.txt`)]),
          answer(runtime, "The change is waiting for your approval."),
          answer(runtime, "The change is waiting for your approval."),
          never(),
        ],
        runtime,
        target,
      );
      await vain.done;
      assert.equal(requests.length, 3);
      assert.match(sent(2), /Nothing is held and no change card exists/u);
      const claimed = await lastAssistant(vain.chat.id);
      assert.equal(claimed?.content, "I did not make or hold any change. Ask me again if you want it made.");
      assert.equal(claimed?.extra.mariDeferredMutations, undefined);

      // Outside Manual she held the change by asking, so it cannot follow without words after the lookup either.
      mode = "auto";
      const quiet = `quiet-${runtime}.txt`;
      const asked = await start(
        `lookup after asking ${runtime}`,
        [
          answer(runtime, "Shall I save it now?", [look("quiet-1"), change("quiet-2", quiet)]),
          answer(runtime, "", [change("quiet-3", quiet)]),
          answer(runtime, "Shall I save it now?", [change("quiet-4", quiet)]),
          never(),
        ],
        runtime,
        target,
      );
      await asked.done;
      assert.equal(requests.length, 3);
      assert.match(sent(1), /hi from the workspace file/u);
      assert.match(sent(2), /already asked the user for approval/u);
      assert.equal(wrote(quiet), false, `${runtime}: the change still waits for the answer`);
      assert.equal((await lastAssistant(asked.chat.id))?.extra.mariDeferredMutations, true);

      // Plan mode refuses the change and runs the lookup beside it.
      mode = "plan";
      const planned = `planned-${runtime}.txt`;
      const plan = await start(
        `lookup in plan ${runtime}`,
        [
          answer(runtime, "I look first.", [change("plan-1", planned), look("plan-2")]),
          answer(runtime, "I would write hi."),
          never(),
        ],
        runtime,
        target,
      );
      await plan.done;
      assert.equal(requests.length, 2);
      assert.match(sent(1), /Only plan\\?" mode is active/u);
      assert.match(sent(1), /hi from the workspace file/u, `${runtime}: Plan mode runs the lookup`);
      assert.equal(wrote(planned), false);
      assert.equal((await lastAssistant(plan.chat.id))?.extra.mariDeferredMutations, undefined);
    }
  }

  // #11453: what the card says about a held shell command, and which held calls Accept may run.
  {
    const acceptPrompt = "I accept the proposed change.";
    const target = makeService(false);
    const rows = async (chatId: string) => await chats.listMessages(chatId);
    const holdCall = async (
      runtime: "pi" | "classic",
      call: { name: string; args: Record<string, unknown> },
      chatId?: string,
    ) => {
      const say = "This is the change. Shall I go ahead?";
      const run = await start(
        `card ${runtime}`,
        [
          runtime === "pi"
            ? reply(say, [{ id: "card-1", ...call }])
            : reply(JSON.stringify({ say, commands: [{ name: call.name, arguments: call.args }], stop: false })),
        ],
        runtime,
        target,
        chatId,
      );
      await run.done;
      const saved = await lastAssistant(run.chat.id);
      assert.equal(saved?.extra.mariDeferredMutations, true, `${runtime}: held`);
      return { chatId: run.chat.id, id: (await rows(run.chat.id)).at(-1)!.id, saved: saved! };
    };
    const holdFile = (runtime: "pi" | "classic", path: string, chatId?: string) =>
      holdCall(runtime, { name: "write", args: { path, content: "x", reason: "test" } }, chatId);
    const exists = (path: string) => existsSync(join(workspaceDir, path));
    const accept = async (chatId: string, options: Record<string, unknown>, service = target) => {
      requests = [];
      script = [reply("This must never be requested.")];
      await service.prompt({ chatId, text: acceptPrompt, onEvent: () => {}, ...options });
      assert.equal(requests.length, 0, "Accept makes no model request");
      return (await lastAssistant(chatId))!;
    };

    for (const runtime of ["pi", "classic"] as const) {
      mode = "manual";
      const command = "mari presets delete-section nobody --apply";
      const held = await holdCall(runtime, { name: "bash", args: { command } });
      assert.deepEqual(
        held.saved.extra.mariHeldChanges,
        [{ action: "presets delete-section", id: "nobody", command }],
        `${runtime}: the card's entry carries the line Accept will run`,
      );

      // Accept on a card another window has moved past runs nothing, and the change that waits now stays on offer.
      const old = await holdFile(runtime, `card-old-${runtime}.txt`);
      await holdFile(runtime, `card-new-${runtime}.txt`, old.chatId);
      const stale = await accept(old.chatId, { acceptedMessageId: old.id });
      assert.match(stale.content, /^Nothing was applied\..* The change that waits for you now is below\.$/u);
      assert.equal(exists(`card-old-${runtime}.txt`), false, `${runtime}: the older change is not applied`);
      assert.equal(exists(`card-new-${runtime}.txt`), false, `${runtime}: nor the newer one nobody accepted`);
      assert.match(JSON.stringify(stale.extra.mariHeldChanges), /card-new/u, `${runtime}: its card shows again`);
      const moved = (await rows(old.chatId)).filter((row) => /card-new/u.test(JSON.stringify(row.extra)));
      assert.deepEqual(
        moved.map((row) => /"mariHeldCallsUsed\\?":true/u.test(JSON.stringify(row.extra))),
        [true, false],
        `${runtime}: only the new card can run it`,
      );
      const now = await accept(old.chatId, { acceptedMessageId: (await rows(old.chatId)).at(-1)!.id });
      assert.equal(now.content, "Done. I applied the change you accepted.");
      assert.equal(exists(`card-new-${runtime}.txt`), true);
      assert.equal(exists(`card-old-${runtime}.txt`), false);
      const answered = await accept(old.chatId, { acceptedMessageId: old.id });
      assert.match(answered.content, /^Nothing was applied\./u, `${runtime}: a card already answered elsewhere`);
      assert.equal(answered.extra.mariDeferredMutations, undefined, `${runtime}: nothing waits, so no card`);
    }

    // The waiting change leaves its old card only once the new one is saved, so a failed save cannot lose it.
    const older = await holdFile("classic", "card-unsaved-old.txt");
    const newer = await holdFile("classic", "card-unsaved-new.txt", older.chatId);
    const insert = Object.getOwnPropertyDescriptor(db, "insert");
    try {
      await assert.rejects(
        accept(older.chatId, {
          acceptedMessageId: older.id,
          onEvent: (event: { type: string }) => {
            if (event.type !== "token") return;
            Object.defineProperty(db, "insert", {
              configurable: true,
              value: () => {
                throw new Error("The disk is full.");
              },
            });
          },
        }),
        /The disk is full/u,
      );
    } finally {
      if (insert) Object.defineProperty(db, "insert", insert);
      else Reflect.deleteProperty(db, "insert");
    }
    const kept = await accept(older.chatId, { acceptedMessageId: newer.id });
    assert.equal(kept.content, "Done. I applied the change you accepted.");
    assert.equal(exists("card-unsaved-new.txt"), true);
    assert.equal(exists("card-unsaved-old.txt"), false);

    // A held command that only previews saves nothing, so Accept does not say it was applied.
    for (const command of [
      "mari characters create --name Nobody",
      "mari characters create --name Nobody --apply; echo done",
    ]) {
      const held = await holdCall("classic", { name: "bash", args: { command } });
      const preview = await accept(held.chatId, { acceptedMessageId: held.id });
      assert.match(preview.content, /^I could not apply .*\n- .*no changes were saved/u, command);
    }

    // An Accept that a crash cut off is never run twice: the mark is on her message, so a new process reads it.
    const crashed = await holdFile("classic", "card-crashed.txt");
    await accept(crashed.chatId, { acceptedMessageId: crashed.id });
    assert.equal(exists("card-crashed.txt"), true);
    const [accepted, answer] = (await rows(crashed.chatId)).slice(-2);
    await chats.removeMessages([answer!.id], crashed.chatId);
    rmSync(join(workspaceDir, "card-crashed.txt"));
    await assert.rejects(
      accept(crashed.chatId, { existingUserMessageId: accepted!.id }, makeService(false)),
      /^Error: This change was already accepted/u,
    );
    assert.equal(exists("card-crashed.txt"), false, "a restart does not run the accepted change again");

    // The mark reaches the disk before the call starts. When that save fails, or Stop comes during it, nothing ran, so
    // the same Accept can be sent again.
    for (const [name, atSave] of [
      ["saved", async () => {}],
      ["save-failed", async () => Promise.reject(new Error("The disk is full."))],
      ["save-stopped", async () => void target.abort()],
    ] as const) {
      const path = `card-${name}.txt`;
      const held = await holdFile("classic", path);
      const isMarked = async () => {
        const row = (await rows(held.chatId)).find(({ id }) => id === held.id);
        return /"mariHeldCallsUsed\\?":true/u.test(JSON.stringify(row!.extra));
      };
      const store = db._fileStore;
      const flush = store.flush;
      let saves = 0;
      store.flush = async () => {
        if (await isMarked()) {
          assert.equal(exists(path), saves > 0, `${name}: the mark is saved before the call starts`);
          saves += 1;
          if (saves === 1) await atSave();
        }
        return await flush.call(store);
      };
      try {
        await accept(held.chatId, { acceptedMessageId: held.id });
      } finally {
        store.flush = flush;
      }
      assert.ok(saves > 0, `${name}: the mark is saved`);
      const ran = name === "saved";
      assert.equal(exists(path), ran, name);
      assert.equal(await isMarked(), ran, `${name}: only a change that started is used up`);
      const markedOnDisk = ["messages", "message_swipes"].some((table) => {
        const file = join(storageDir, "tables", table, `${encodeShardKey(held.chatId)}.json`);
        return existsSync(file) && /"mariHeldCallsUsed\\?":true/u.test(readFileSync(file, "utf8"));
      });
      assert.equal(markedOnDisk, ran, `${name}: the files already say so, in case the app stops here`);
      if (ran) continue;
      const [asked, unanswered] = (await rows(held.chatId)).slice(-2);
      if (name === "save-failed") {
        // A Retry after a partial reply of hers goes to the model, which reads what happened. The card is not out of date.
        await chats.updateMessageExtra(unanswered!.id, { mariRunError: { message: "The run was cut off." } });
        requests = [];
        script = [reply(JSON.stringify({ say: "The save failed. Try again?", commands: [], stop: true }))];
        await target.prompt({
          chatId: held.chatId,
          text: acceptPrompt,
          existingUserMessageId: asked!.id,
          acceptedMessageId: held.id,
          onEvent: () => {},
        });
        assert.ok(requests.length > 0, "a Retry after her reply goes to the model");
        await chats.removeMessages([(await rows(held.chatId)).at(-1)!.id], held.chatId);
      }
      const retried = await accept(held.chatId, {
        acceptedMessageId: held.id,
        existingUserMessageId: asked!.id,
        replacement: { editRevision: null, replyIds: [unanswered!.id] },
      });
      assert.equal(retried.content, "Done. I applied the change you accepted.", name);
      assert.equal(exists(path), true, name);
    }

    // One that was stopped before its first call started ran nothing, so it can be sent again.
    const stopped = await holdFile("classic", "card-stopped.txt");
    let release = () => {};
    const { commands } = target as unknown as {
      commands: { serializeWorkspaceMutation(operation: () => Promise<void>): Promise<void> };
    };
    const blocked = commands.serializeWorkspaceMutation(() => new Promise((resolve) => (release = resolve)));
    const waiting = new Promise<void>((resolve) => {
      const run = accept(stopped.chatId, {
        acceptedMessageId: stopped.id,
        onEvent: (event: { type: string }) => {
          if (event.type !== "tool_start") return;
          void target.abort().then(release);
        },
      });
      void run.finally(resolve);
    });
    await waiting;
    await blocked;
    assert.equal(exists("card-stopped.txt"), false, "a stopped Accept ran nothing");
    const [question, cancelled] = (await rows(stopped.chatId)).slice(-2);
    const again = await accept(stopped.chatId, {
      existingUserMessageId: question!.id,
      replacement: { editRevision: null, replyIds: [cancelled!.id] },
    });
    assert.equal(again.content, "Done. I applied the change you accepted.");
    assert.equal(exists("card-stopped.txt"), true);
  }

  // Classic parity: empty-answer retries, Gemini malformed calls, internal names, truncated changes, duplicates.
  {
    mode = "auto";
    const empty = await start("pi empty", [reply(""), reply("Now the answer.")]);
    await empty.done;
    assert.equal(requests.length, 2);
    assert.match(requests[1]!.messages.at(-1)?.content ?? "", /previous response was empty/u);
    assert.equal((await lastAssistant(empty.chat.id))?.content, "Now the answer.");
    const emptyAlways = await start("pi empty always", [reply(""), reply(""), reply(""), reply("never")]);
    await emptyAlways.done;
    assert.equal(requests.length, 3, "two retries, then the note");
    assert.ok(statusTexts(emptyAlways.events).some((text) => /kept returning an empty response/u.test(text)));

    const { GeminiNoContentError } =
      await import("../../../packages/server/src/services/llm/providers/google.provider.js");
    const gemini = await start("pi gemini", [
      async () => {
        throw new GeminiNoContentError("MALFORMED_FUNCTION_CALL");
      },
      reply("Recovered."),
    ]);
    await gemini.done;
    assert.equal(requests.length, 2);
    assert.equal((await lastAssistant(gemini.chat.id))?.content, "Recovered.");

    const names = await start("pi names", [
      reply("I ran chat.diagnose for you.", [
        { id: "scrub-1", name: "suggestions", args: { chips: [{ label: "Run chat.diagnose", prompt: "Go." }] } },
      ]),
    ]);
    await names.done;
    assert.equal((await lastAssistant(names.chat.id))?.content, "I ran the chat checkup for you.");
    assert.ok(
      JSON.stringify(names.events.filter((event) => event.type === "suggestions")).includes("Run the chat checkup"),
    );

    // Output limit: a cut reply runs nothing, and is redone in smaller steps before the run gives up.
    const lastPrompt = (index: number) => requests[index]!.messages.at(-1)?.content ?? "";
    const cutWrite = {
      ...reply("Partial", [{ id: "cut-1", name: "write", args: { path: "cut.txt", content: "x", reason: "t" } }]),
      finishReason: "length",
    };
    const cutAppData = {
      content: "Writing the onboarding now.",
      toolCalls: [
        {
          id: "cut-2",
          type: "function" as const,
          function: {
            name: "app_data",
            arguments: '{"action":"character.onboarding.update","characterId":"elara","onb',
          },
        },
      ],
      finishReason: "length",
    };
    const cut = await start("pi cut", [cutAppData, cutWrite, reply("Done, in two smaller steps.")]);
    await cut.done;
    assert.equal(requests.length, 3, "two recoveries, then the finished answer");
    assert.equal(existsSync(join(workspaceDir, "cut.txt")), false, "a cut-off call never runs");
    assert.match(lastPrompt(1), /^\[Guardrail\]/u);
    assert.match(lastPrompt(1), /`app_data` with action `character\.onboarding\.update`/u);
    assert.match(lastPrompt(1), /about 8192 tokens/u, "the connection's output limit is quoted");
    assert.match(lastPrompt(2), /cut off again/u);
    assert.equal(statusTexts(cut.events).filter((text) => /redoing it in smaller steps/u.test(text)).length, 2);
    assert.ok(!statusTexts(cut.events).some((text) => /kept hitting/u.test(text)));
    assert.ok(!JSON.stringify(cut.events).includes("Continue the task."), "a recovery offers no continue chip");
    assert.equal((await lastAssistant(cut.chat.id))?.content, "Done, in two smaller steps.");
    assert.deepEqual(await replayedAssistantText(cut.chat.id), ["Done, in two smaller steps."]);

    const cutAlways = await start("pi cut always", [cutWrite, cutWrite, cutWrite, reply("never")]);
    await cutAlways.done;
    assert.equal(requests.length, MAX_OUTPUT_LIMIT_REPAIRS + 1, "the recovery budget is spent, then the run stops");
    assert.ok(
      statusTexts(cutAlways.events).some((text) =>
        /kept hitting this connection's output limit \(\d[\d,]* tokens\).*Raise Max output tokens/u.test(text),
      ),
    );
    assert.ok(
      JSON.stringify(cutAlways.events).includes("Continue the task."),
      "a cut-off change offers a continue chip",
    );
    assert.equal(existsSync(join(workspaceDir, "cut.txt")), false);

    const partial = "I found the first record and";
    const partialTurn = { ...reply(partial), finishReason: "length" };
    const partialRun = await start("pi cut with partial text", [partialTurn, partialTurn, partialTurn]);
    await partialRun.done;
    const saved = await lastAssistant(partialRun.chat.id);
    assert.ok(saved);
    assert.match(saved.content, /^I found the first record and\n\n/u);
    assert.match(saved.content, /Raise Max output tokens/u);
    assert.deepEqual(
      await replayedAssistantText(partialRun.chat.id),
      [saved.content],
      "replay keeps the partial answer and the terminal instructions together without repeating either",
    );

    const thinking = await start("pi cut thinking", [
      { content: "", toolCalls: [], finishReason: "length" },
      reply("Short answer."),
    ]);
    await thinking.done;
    assert.match(lastPrompt(1), /before you wrote anything/u);
    assert.doesNotMatch(lastPrompt(1), /previous response was empty/u, "a cut is not an empty reply");
    assert.equal((await lastAssistant(thinking.chat.id))?.content, "Short answer.");

    // Half-written words that claim the work is done ran nothing: no claim repair is spent on them.
    const claim = await start("pi cut claim", [
      { ...reply("I've added the onboarding and it is all done and"), finishReason: "length" },
      reply("Here is the shorter answer."),
    ]);
    await claim.done;
    assert.match(lastPrompt(1), /Write it again, shorter: at most 12288 characters/u);
    assert.doesNotMatch(lastPrompt(1), /claimed/u);
    assert.equal((await lastAssistant(claim.chat.id))?.content, "Here is the shorter answer.");

    // After a dry-run write, a claim draws the dry-run repair; the same claim cut at the limit is redone smaller instead.
    const dryRunThenClaim = (finishReason: string) => [
      reply("", [
        {
          id: "dry-1",
          name: "app_data",
          args: { action: "lorebook.create", data: { name: "Dry run book" }, apply: false, reason: "t" },
        },
      ]),
      { ...reply("I've created the lorebook and it is saved."), finishReason },
      reply("That was a dry run."),
    ];
    const dryClaim = await start("pi dry-run claim", dryRunThenClaim("stop"));
    await dryClaim.done;
    assert.match(lastPrompt(2), /was a dry run/u, "control: the uncut claim draws the dry-run repair");
    const dryCut = await start("pi dry-run cut claim", dryRunThenClaim("length"));
    await dryCut.done;
    assert.match(lastPrompt(2), /^\[Guardrail\]/u);
    assert.doesNotMatch(lastPrompt(2), /dry run/u, "a cut claim is not sent the dry-run repair");

    // A failed stream is not a limit cut: its words still face the claim audit, and it keeps the old stop. The change
    // it dropped was still tried, so the claim is repaired (#8711).
    const failed = await start("pi failed stream claim", [
      {
        ...reply("I've added the onboarding to Elara, it is saved.", [
          { id: "fs-claim", name: "write", args: { path: "elara.txt", content: "x", reason: "t" } },
        ]),
        finishReason: "error",
      },
      reply("I have not changed anything yet."),
    ]);
    await failed.done;
    assert.equal(requests.length, 2, "the claim audit repairs the failed stream's words");
    assert.doesNotMatch(lastPrompt(1), /output limit|Engine note/u);
    assert.ok(!statusTexts(failed.events).some((text) => /redoing it in smaller steps|kept hitting/u.test(text)));
    const failedPlain = await start("pi failed stream", [
      {
        ...reply("Partial", [{ id: "fs-1", name: "write", args: { path: "cut.txt", content: "x", reason: "t" } }]),
        finishReason: "error",
      },
    ]);
    await failedPlain.done;
    assert.equal(requests.length, 1);
    assert.ok(
      statusTexts(failedPlain.events).some((text) => /hit the model output limit\. Ask her to continue/u.test(text)),
    );
    assert.ok(
      JSON.stringify(failedPlain.events).includes("Continue the task."),
      "a dropped change still offers the chip",
    );
    assert.equal(existsSync(join(workspaceDir, "cut.txt")), false);

    // Textual: a closed call before cut prose was dropped with the round, so it is the call named.
    provider = "claude_subscription";
    const closedCut = await start("pi cut closed textual", [
      {
        ...reply(
          '<tool_call>{"name":"write","arguments":{"path":"cut.txt","content":"x","reason":"t"}}</tool_call> And then I will',
        ),
        finishReason: "length",
      },
      reply("Here is the next small step."),
    ]);
    await closedCut.done;
    provider = "custom";
    assert.match(lastPrompt(1), /You were writing `write` \(about \d+ characters\)/u);
    assert.equal(existsSync(join(workspaceDir, "cut.txt")), false);

    // What is salvaged is names and a size only.
    assert.deepEqual(describeCutReply(cutAppData, false), {
      kind: "call",
      tool: "app_data",
      action: "character.onboarding.update",
      chars: cutAppData.toolCalls[0]!.function.arguments.length,
    });
    const beforeAction = describeCutReply(
      {
        content: 'Sure.<tool_call>{"name":"app_data","arguments":{"charac',
        toolCalls: [],
      },
      true,
    );
    assert.equal(beforeAction.tool, "app_data");
    assert.equal(beforeAction.action, undefined);
    assert.equal(
      describeCutReply({ content: '<tool_call>{"name":"ls","arguments":{}}</tool_call> and then', toolCalls: [] }, true)
        .kind,
      "prose",
      "with no dropped call, a closed tag before cut prose is prose",
    );
    assert.equal(describeCutReply({ content: null, toolCalls: [] }, false).kind, "thinking");
    assert.doesNotMatch(
      outputLimitRepairPrompt(beforeAction, 1),
      /tokens\)|under about/u,
      "no limit known, no limit numbers",
    );
    assert.match(outputLimitRepairPrompt(beforeAction, 1), /You were writing `app_data` \(about/u);
    const noArgs = describeCutReply(
      { content: null, toolCalls: [{ id: "c", type: "function", function: { name: "app_data", arguments: "{}" } }] },
      false,
    );
    assert.match(outputLimitRepairPrompt(noArgs, 1), /You were writing `app_data` when it stopped/u, "no size for {}");

    const twice = await start("pi duplicate", [
      reply("", [
        { id: "dup-1", name: "read", args: { path: "hello.txt" } },
        { id: "dup-2", name: "read", args: { path: "hello.txt" } },
      ]),
      reply("Done."),
    ]);
    await twice.done;
    const results = toolMessages(requests[1]!.messages).map((message) => message.content);
    assert.equal(results.length, 2);
    assert.equal(results.filter((content) => /workspace_command_result/u.test(content)).length, 1);
    assert.equal(results.filter((content) => /Duplicate call, skipped/u.test(content)).length, 1);

    // Textual mode: a call the parser reads from a fence or from bare JSON leaves the visible text too.
    provider = "claude_subscription";
    const fenced = await start("textual fence", [
      reply('Looking.\n```json\n{"name":"read","arguments":{"path":"hello.txt"}}\n```'),
      reply('{"name":"read","arguments":{"path":"hello.txt"}}'),
      reply("Done."),
    ]);
    await fenced.done;
    provider = "custom";
    assert.equal(requests.length, 3);
    assert.match(requests[1]!.messages.at(-1)?.content ?? "", /hi from the workspace file/u);
    assert.ok(!JSON.stringify(fenced.events).includes("```"), "fenced call text is removed");
    assert.ok(!JSON.stringify(fenced.events).includes('\\"name\\":\\"read'), "bare call text is removed");
    provider = "claude_subscription";
    const call = (name: string, args: Record<string, unknown>) =>
      `<tool_call>${JSON.stringify({ name, arguments: args })}</tool_call>`;
    // A tagged call keeps a ```ts example in the saved answer.
    const chipsCall = call("suggestions", { chips: [{ label: "Go", prompt: "Go on." }] });
    const keep = await start("textual keep fence", [reply(`Example:\n\`\`\`ts\nconst a = 1;\n\`\`\`\n${chipsCall}`)]);
    await keep.done;
    assert.match((await lastAssistant(keep.chat.id))?.content ?? "", /const a = 1;/u);
    // Two complete tags and one left open: nothing runs, the user gets the continue chip.
    const open = await start("textual cut", [
      reply(
        `${call("write", { path: "cut-a.txt", content: "x", reason: "t" })}${call("write", { path: "cut-b.txt", content: "x", reason: "t" })}<tool_call>{"name":"write","arguments":{"path":"cut-c`,
      ),
    ]);
    await open.done;
    for (const file of ["cut-a.txt", "cut-b.txt", "cut-c.txt"])
      assert.equal(existsSync(join(workspaceDir, file)), false);
    assert.ok(JSON.stringify(open.events).includes("Continue the task."));
    provider = "custom";
  }

  // Live draft: streamed words reach the client as provisional "draft" events, stop at a textual call marker
  // (even one split across deltas), end with a null per round, and are never saved or sent as the answer.
  {
    mode = "auto";
    provider = "claude_subscription";
    const call = `<tool_call>${JSON.stringify({ name: "read", arguments: { path: "hello.txt" } })}</tool_call>`;
    const streamed =
      (deltas: string[], content: string): Scripted =>
      async (options) => {
        for (const delta of deltas) options.onToken?.(delta);
        return reply(content);
      };
    const { chat, events, done } = await start("pi draft", [
      streamed(["Reading ", "it now. <to", "ol_call>", call.slice(11)], `Reading it now. ${call}`),
      streamed(["Provisional ", "words."], "The file says hi."),
    ]);
    await done;
    provider = "custom";
    const drafts = events.filter((event) => event.type === "draft").map((event) => event.data);
    assert.deepEqual(drafts, ["Reading ", "Reading it now. ", null, "Provisional ", null]);
    const tokens = events
      .filter((event) => event.type === "token")
      .map((event) => event.data)
      .join("");
    assert.doesNotMatch(tokens, /Provisional/u, "a draft is never the answer");
    const saved = await lastAssistant(chat.id);
    assert.equal(saved?.content, "The file says hi.");
    assert.doesNotMatch(JSON.stringify(saved), /Provisional|tool_call/u, "no draft text is persisted");
    assert.equal(draftVisibleText("Hi <｜DSML｜tool_calls>"), "Hi ");
    assert.equal(draftVisibleText("a < b and then some more "), "a < b and then some more ");
    // Every supported opener hides the rest, a half-written opener never flashes, fences stay visible.
    for (const opener of [
      "[TOOL_CALLS]",
      "<minimax:tool_call>",
      "<function=x>",
      "<tool_code>",
      "<invoke ",
      "<|python_tag|>",
      "<｜tool▁sep｜>",
      "<|tool_call_begin|>",
    ])
      assert.equal(draftVisibleText(`Hi ${opener}rest`), "Hi ", opener);
    for (const half of ["<", "[", "<tool", "[TOOL_", "<minimax:"])
      assert.equal(draftVisibleText(`Hi ${half}`), "Hi ", half);
    assert.equal(draftVisibleText("Code:\n```ts\nx\n```\nok "), "Code:\n```ts\nx\n```\nok ");
    // Internal names are scrubbed and a name split across deltas never leaks.
    assert.equal(draftVisibleText("Use character.update with apply:true now "), "Use character update with apply now ");
    assert.doesNotMatch(draftVisibleText("Use app_da"), /app_/u);

    // Classic drafts its frame's `say` through the same event and ends each round with a null.
    const classic = await start(
      "classic draft",
      [
        async (_options, onToken) => {
          onToken?.("Classic ");
          onToken?.("draft.");
          return reply(JSON.stringify({ say: "Classic answer.", commands: [], stop: true }));
        },
      ],
      "classic",
    );
    await classic.done;
    assert.deepEqual(
      classic.events.filter((event) => event.type === "draft").map((event) => event.data),
      ["Classic ", null],
    );
    assert.equal((await lastAssistant(classic.chat.id))?.content, "Classic answer.");
  }

  // The real prompt builder: pi prompt instead of the JSON protocol, and the stored chat as plain text.
  {
    mode = "auto";
    const realService = makeService(false);
    const chat = await chats.create({ name: "pi real prompt", mode: "conversation", characterIds: [] });
    await chats.createMessage({ chatId: chat.id, role: "user", characterId: null, content: "Earlier question" });
    await chats.createMessage({ chatId: chat.id, role: "assistant", characterId: null, content: "Earlier answer" });
    const { done } = await start("unused", [reply("Real prompt answer.")], "pi", realService, chat.id);
    await done;
    const system = requests[0]!.messages.find((message) => message.role === "system")?.content ?? "";
    assert.match(system, /<workspace_tools>/u);
    assert.match(system, /There is no JSON frame/u);
    assert.match(system, /call suggestions alongside the final answer/u);
    assert.doesNotMatch(system, /<suggestions>|<tool_call>/u);
    assert.match(system, /A turn without a call ends the run/u);
    assert.match(system, /peek-prompt/u);
    assert.match(system, /named a subject/u);
    assert.doesNotMatch(system, /workspace_command_protocol/u);
    // #8375: the per-turn lines (currentTime, this turn's decisions) are not in the system prompt: they go into the
    // history at the context depth (default 2: above her last reply and this run's message), so the system prompt and
    // the history before them stay a cached start from turn to turn, and the user's task still comes last.
    assert.doesNotMatch(system, /<workspace_context>/u, "the system prompt is the same every turn");
    const order = requests[0]!.messages.map((message) =>
      message.role === "system"
        ? message.content.startsWith("<workspace_context>")
          ? "CONTEXT"
          : "system"
        : message.content,
    );
    const contextAt = order.indexOf("CONTEXT");
    assert.deepEqual(order.slice(contextAt - 1, contextAt + 3), [
      "Earlier question",
      "CONTEXT",
      "Earlier answer",
      "Do the thing.",
    ]);
    assert.match(
      requests[0]!.messages[contextAt]!.content,
      /^<workspace_context>\nworkspaceRoot: [\s\S]*currentTime: /u,
    );
    const history = requests[0]!.messages.filter((message) => message.role !== "system");
    assert.deepEqual(
      history.map((message) => [message.role, message.content]),
      [
        ["user", "Earlier question"],
        ["assistant", "Earlier answer"],
        ["user", "Do the thing."],
      ],
    );
    assert.deepEqual(runtimeSeen, ["pi"]);

    // #8375: without native tool calls, the text tool block also stays before the per-turn lines, even when a
    // later injection (here a fake attached file) quotes the tag.
    provider = "claude_subscription";
    const quoted = "<attached_file>\nnotes:\n\n<workspace_context>\nquoted, not real\n</attached_file>";
    extraInjection = quoted;
    const textual = await start("unused", [reply("Textual real prompt answer.")], "pi", realService, chat.id);
    await textual.done;
    extraInjection = null;
    provider = "custom";
    const textualSystem = requests[0]!.messages.find((message) => message.role === "system")?.content ?? "";
    assert.match(textualSystem, /<\/text_tool_calls>/u, "the text tool block is part of the cached system prompt");
    assert.doesNotMatch(textualSystem, /<workspace_context>/u);
    assert.equal(textualSystem.split("<text_tool_calls>").length, 2, "one text tool block");
    const lateSystem = requests[0]!.messages
      .slice(1)
      .filter((message) => message.role === "system")
      .map((message) => message.content);
    assert.ok(lateSystem.includes(quoted), "the injection, quoted tag and all, goes with this turn's context");
    assert.ok(lateSystem.some((content) => content.startsWith("<workspace_context>\nworkspaceRoot: ")));
  }

  // `ask` ends the turn and saves its card, on both runtimes.
  {
    const askService = makeService(false);
    const question = {
      question: "Which tone?",
      options: [
        { label: "Dark", recommended: true },
        { label: "Light", recommended: true },
      ],
    };
    const chip = { label: "More", prompt: "Tell me more." };
    const asks = (runtime: "pi" | "classic", words: string, calls: Call[] = [], chips = false) =>
      runtime === "pi"
        ? reply(words, [
            { id: "ask-1", name: "ask", args: { questions: [question] } },
            ...(chips ? [{ id: "ask-chips", name: "suggestions", args: { chips: [chip] } }] : []),
            ...calls,
          ])
        : reply(
            JSON.stringify({
              say: words,
              ask: [question],
              commands: calls.map((call) => ({ name: call.name, arguments: call.args })),
              ...(chips ? { suggestions: [chip] } : {}),
              stop: false,
            }),
          );
    const write = (file: string): Call => ({
      id: "ask-write",
      name: "write",
      args: { path: file, content: "x", reason: "test" },
    });
    for (const runtime of ["pi", "classic"] as const) {
      mode = "auto";
      // Wordless: the run ends after one request and the saved row carries the question, not the empty fallback.
      const wordless = await start(`ask wordless ${runtime}`, [asks(runtime, "")], runtime, askService);
      await wordless.done;
      assert.equal(requests.length, 1, `${runtime}: a wordless question ends the run`);
      const wordlessRow = await lastAssistant(wordless.chat.id);
      assert.equal(wordlessRow?.content, "Which tone?", `${runtime}: a wordless question saves its text`);
      const saved = wordlessRow?.extra.mariQuestions as Array<{ options: Array<{ recommended?: boolean }> }>;
      assert.equal(saved.length, 1, `${runtime}: the card is saved on the row`);
      assert.equal(
        saved[0]!.options.filter((option) => option.recommended).length,
        1,
        "a second recommended is dropped",
      );
      assert.match(
        String(wordlessRow?.extra.mariWorkspaceContinuity),
        /Asked the user on a question card:\nWhich tone\? Options: Dark \(recommended\); Light/u,
      );

      // With words, the card wins over chips, and no chips-only repair follows a question.
      const worded = await start(
        `ask words ${runtime}`,
        [asks(runtime, "Before I build: which tone?", [], true)],
        runtime,
        askService,
      );
      await worded.done;
      assert.equal(requests.length, 1, `${runtime}: no chips-only round after a card`);
      const wordedRow = await lastAssistant(worded.chat.id);
      assert.equal(wordedRow?.content, "Before I build: which tone?");
      assert.equal(wordedRow?.extra.mariSuggestions, undefined, `${runtime}: the card replaces chips`);
      assert.ok(!worded.events.some((event) => event.type === "suggestions"), `${runtime}: no chips are shown`);

      // A change beside a question neither runs nor waits behind Accept, in any mode that could hold it.
      for (const permission of ["auto", "manual"] as const) {
        mode = permission;
        const file = `ask-beside-${runtime}-${permission}.txt`;
        const beside = await start(
          `ask beside ${runtime}`,
          [asks(runtime, "Which tone first?", [write(file)])],
          runtime,
          askService,
        );
        await beside.done;
        assert.equal(requests.length, 1, `${runtime}/${permission}: the run ends at the question`);
        assert.equal(existsSync(join(workspaceDir, file)), false, `${runtime}/${permission}: the change did not run`);
        const row = await lastAssistant(beside.chat.id);
        assert.equal(row?.extra.mariDeferredMutations, undefined, `${runtime}/${permission}: nothing is held`);
        assert.equal(row?.extra.mariHeldCalls, undefined);
        assert.ok(row?.extra.mariQuestions, `${runtime}/${permission}: the card is saved`);
      }
      mode = "auto";

      // A read beside a question runs, and the run still ends.
      const read = await start(
        `ask read ${runtime}`,
        [asks(runtime, "Which tone suits this?", [{ id: "ask-ls", name: "ls", args: { path: "." } }])],
        runtime,
        askService,
      );
      await read.done;
      assert.equal(requests.length, 1, `${runtime}: a read beside a question ends the run too`);
      const readRow = await lastAssistant(read.chat.id);
      assert.ok(readRow?.extra.mariQuestions, `${runtime}: the card survives a read beside it`);
      assert.ok(
        (readRow?.extra.mariWorkspaceTimeline as Array<{ type: string }>).some((item) => item.type === "tool"),
        `${runtime}: the read ran`,
      );

      // A false claim beside a question is repaired, and the discarded round's card is never saved.
      const falseClaim = await start(
        `ask claim ${runtime}`,
        [
          asks(runtime, "Done, I created the file and saved it. Which tone?", [write(`ask-claim-${runtime}.txt`)]),
          reply(
            runtime === "pi"
              ? "I have not changed anything."
              : JSON.stringify({ say: "I have not changed anything.", commands: [], stop: true }),
          ),
        ],
        runtime,
        askService,
      );
      await falseClaim.done;
      assert.equal(requests.length, 2, `${runtime}: the false claim is repaired`);
      const claimRow = await lastAssistant(falseClaim.chat.id);
      assert.equal(claimRow?.content, "I have not changed anything.");
      assert.equal(claimRow?.extra.mariQuestions, undefined, `${runtime}: the repaired round's card is gone`);
    }

    // A change beside an invalid card stays back too, on both runtimes.
    mode = "auto";
    const badQuestion = { question: "Which one?", options: [{ label: "Only" }] };
    const badPi = await start(
      "ask invalid beside pi",
      [
        reply("Which one?", [
          { id: "ask-bad-beside", name: "ask", args: { questions: [badQuestion] } },
          write("ask-invalid-pi.txt"),
        ]),
        reply("The dark one suits this best."),
      ],
      "pi",
      askService,
    );
    await badPi.done;
    // Held back is not failed, so the next turn must not read it as a write that failed.
    assert.doesNotMatch(
      String((await lastAssistant(badPi.chat.id))?.extra.mariWorkspaceContinuity),
      /ask-invalid-pi\.txt/u,
      "pi: a change held back beside an invalid card is not recorded",
    );
    assert.equal(
      existsSync(join(workspaceDir, "ask-invalid-pi.txt")),
      false,
      "pi: nothing runs beside an invalid card",
    );
    const badClassic = await start(
      "ask invalid beside classic",
      [
        reply(
          JSON.stringify({
            say: "Which one?",
            ask: [badQuestion],
            commands: [{ name: "write", arguments: write("ask-invalid-classic.txt").args }],
            stop: false,
          }),
        ),
        reply(JSON.stringify({ say: "The dark one suits this best.", commands: [], stop: true })),
      ],
      "classic",
      askService,
    );
    await badClassic.done;
    assert.equal(
      existsSync(join(workspaceDir, "ask-invalid-classic.txt")),
      false,
      "classic: nothing runs beside an invalid card",
    );

    // Chips from an earlier round of the run don't sit beside the card.
    const chipsThenPi = await start(
      "ask after chips pi",
      [
        reply("Let me look first.", [
          { id: "chips-ls", name: "ls", args: { path: "." } },
          { id: "chips-first", name: "suggestions", args: { chips: [chip] } },
        ]),
        asks("pi", "Which tone suits this?"),
      ],
      "pi",
      askService,
    );
    await chipsThenPi.done;
    const chipsThenRow = await lastAssistant(chipsThenPi.chat.id);
    assert.ok(chipsThenRow?.extra.mariQuestions, "the later card is saved");
    assert.equal(chipsThenRow?.extra.mariSuggestions, undefined, "the earlier chips are not");

    // Classic: a frame with only a card, and no `say` at all, is still a frame.
    const noSay = await start(
      "ask no say",
      [reply(JSON.stringify({ ask: [question], stop: true }))],
      "classic",
      askService,
    );
    await noSay.done;
    assert.equal(requests.length, 1, "a card-only frame needs no protocol repair");
    assert.equal((await lastAssistant(noSay.chat.id))?.extra.mariQuestions !== undefined, true);

    // pi: a card she keeps getting wrong stops after three tries instead of paying for rounds up to the limit.
    const stuck = () => reply("Which one?", [{ id: "ask-stuck", name: "ask", args: { questions: [badQuestion] } }]);
    const stuckRun = await start("ask stuck", [stuck(), stuck(), stuck()], "pi", askService);
    await stuckRun.done;
    assert.equal(requests.length, 3, "three invalid cards end the run");
    // Same when the schema rejects the call before the tool runs.
    const rejected = () => reply("Which one?", [{ id: "ask-rejected", name: "ask", args: {} }]);
    const rejectedRun = await start("ask rejected", [rejected(), rejected(), rejected()], "pi", askService);
    await rejectedRun.done;
    assert.equal(requests.length, 3, "three schema-rejected cards end the run");

    // pi: an invalid `ask` is an error she can fix, not a silent end of the run.
    mode = "auto";
    const invalid = await start(
      "ask invalid",
      [
        reply("Which one?", [
          { id: "ask-bad", name: "ask", args: { questions: [{ question: "Which one?", options: [] }] } },
        ]),
        reply("The dark one suits this best."),
      ],
      "pi",
      askService,
    );
    await invalid.done;
    assert.equal(requests.length, 2, "an invalid ask gets another round");
    assert.match(toolMessages(requests[1]!.messages)[0]?.content ?? "", /No valid questions/u);
    assert.equal((await lastAssistant(invalid.chat.id))?.extra.mariQuestions, undefined);
  }

  // #9342: a run carries at most 8 looked-at pictures; the oldest looks lose theirs first and keep their text, and
  // the user's own attachments never count or get trimmed.
  {
    const run: ChatMessage[] = [
      { role: "user", content: "mine", images: ["u1", "u2", "u3"] },
      { role: "user", content: "a", images: ["a1", "a2", "a3", "a4"], fromImageLook: true },
      { role: "assistant", content: "x" },
      { role: "user", content: "b", images: ["b1", "b2", "b3"], fromImageLook: true },
      { role: "user", content: "c", images: ["c1", "c2"], fromImageLook: true },
    ];
    capRunImages(run);
    assert.deepEqual(
      run.map((message) => message.images ?? null),
      [["u1", "u2", "u3"], ["a2", "a3", "a4"], null, ["b1", "b2", "b3"], ["c1", "c2"]],
    );
    capRunImages(run, 2);
    assert.deepEqual(
      run.map((message) => message.images ?? null),
      [["u1", "u2", "u3"], null, null, null, ["c1", "c2"]],
    );
    assert.equal(run[1]!.content, "a", "the look's text stays");
  }
  // #9342: `mari images look` pictures reach her next request in every runtime, stay for the rest of the run, and
  // never reach the saved chat (the next turn starts with text only).
  {
    const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");
    const sharp = await getSharp();
    writeFileSync(
      join(workspaceDir, "pic.png"),
      await sharp({ create: { width: 40, height: 20, channels: 3, background: "#3366aa" } })
        .png()
        .toBuffer(),
    );
    mode = "auto";
    const lookCall = { id: "look-1", name: "bash", args: { command: "mari images look pic.png" } };
    const readCall = { id: "read-1", name: "read", args: { path: "hello.txt" } };
    const pictures = (message: ChatMessage | undefined) => message?.images ?? [];
    const withPictures = (messages: ChatMessage[]) => messages.filter((message) => pictures(message).length > 0);

    // pi, native tools: the picture follows the tool results on a user message, never between two tool messages.
    provider = "custom";
    const native = await start("look native", [
      reply("", [lookCall, readCall]),
      reply("", [{ ...readCall, id: "read-2" }]),
      reply("A blue rectangle."),
    ]);
    await native.done;
    assert.equal(requests.length, 3);
    const nativeSecond = requests[1]!.messages;
    const pictureAt = nativeSecond.findIndex((message) => pictures(message).length > 0);
    assert.ok(pictureAt > 0, JSON.stringify(nativeSecond.map((message) => message.role)));
    assert.deepEqual(
      nativeSecond.slice(pictureAt - 2, pictureAt + 1).map((message) => message.role),
      ["tool", "tool", "user"],
      "both tool results first, then the pictures",
    );
    assert.equal(pictures(nativeSecond[pictureAt]).length, 1);
    assert.match(pictures(nativeSecond[pictureAt])[0]!, /^data:image\/jpeg;base64,/);
    assert.match(nativeSecond[pictureAt]!.content, /mari images look/);
    const lookResult = toolMessages(nativeSecond).find((message) => message.tool_call_id === "look-1")!;
    // A small picture is shown enlarged (mari-look-images lookCopy), so its outlines can be judged.
    assert.match(lookResult.content, /"sent": "384x192"/);
    assert.ok(!lookResult.content.includes("base64,"), "the tool result text never carries pixels");
    assert.equal(withPictures(requests[2]!.messages).length, 1, "the picture stays for the rest of the run");
    const nativeNext = await start("unused", [reply("Still blue.")], "pi", service, native.chat.id, "And now?");
    await nativeNext.done;
    assert.equal(withPictures(requests[0]!.messages).length, 0, "the next turn keeps text only");
    assert.ok(!JSON.stringify(await chats.listMessages(native.chat.id)).includes("base64,"), "no pixels saved");

    // pi, textual tools: the picture rides on the result's user message.
    provider = "claude_subscription";
    const call = (name: string, args: Record<string, unknown>) =>
      `<tool_call>${JSON.stringify({ name, arguments: args })}</tool_call>`;
    const textual = await start("look textual", [
      reply(`Looking.\n${call("bash", lookCall.args)}`),
      reply("A blue rectangle."),
    ]);
    await textual.done;
    const textualPictures = withPictures(requests[1]!.messages);
    assert.equal(textualPictures.length, 1);
    assert.match(textualPictures[0]!.content, /workspace_command_result name="bash" success="true"/u);
    provider = "custom";

    // Classic: the picture rides on the command-result message.
    const classic = await start(
      "look classic",
      [
        reply(JSON.stringify({ say: "", commands: [{ name: "bash", arguments: lookCall.args }], stop: false })),
        reply(JSON.stringify({ say: "A blue rectangle.", commands: [], stop: true })),
      ],
      "classic",
    );
    await classic.done;
    const classicPictures = withPictures(requests[1]!.messages);
    assert.equal(classicPictures.length, 1, JSON.stringify(requests[1]!.messages.map((message) => message.role)));
    assert.match(classicPictures[0]!.content, /workspace_command_result name="bash"/u);

    // Two looks must stay bounded all the way through NanoGPT wire formatting, even at eight retained pictures.
    const noise = Buffer.alloc(832 * 1216 * 3);
    let seed = 19;
    for (let index = 0; index < noise.length; index++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      noise[index] = seed & 255;
    }
    const detailed = await sharp(noise, { raw: { width: 832, height: 1216, channels: 3 } })
      .ensureAlpha()
      .png()
      .toBuffer();
    writeFileSync(join(workspaceDir, "detailed-a.png"), detailed);
    writeFileSync(join(workspaceDir, "detailed-b.png"), detailed);
    const { OpenAIProvider } = await import("../../../packages/server/src/services/llm/providers/openai.provider.js");
    const adapter = new OpenAIProvider("http://127.0.0.1:1/v1", "", 1_000_000, null, null, "nanogpt");
    for (const kind of ["native sequential", "native together", "textual", "classic"] as const) {
      provider = kind === "textual" ? "claude_subscription" : "custom";
      const calls = ["a", "b"].map((suffix) => ({
        id: `bounded-${suffix}`,
        name: "bash",
        args: { command: `mari images look ${Array(4).fill(`detailed-${suffix}.png`).join(" ")}` },
      }));
      const scripted =
        kind === "native together"
          ? [reply("", calls), reply("Done.")]
          : kind === "classic"
            ? [
                ...calls.map((entry) =>
                  reply(
                    JSON.stringify({ say: "", commands: [{ name: entry.name, arguments: entry.args }], stop: false }),
                  ),
                ),
                reply(JSON.stringify({ say: "Done.", commands: [], stop: true })),
              ]
            : kind === "textual"
              ? [...calls.map((entry) => reply(call(entry.name, entry.args))), reply("Done.")]
              : [...calls.map((entry) => reply("", [entry])), reply("Done.")];
      const bounded = await start(`bounded looks ${kind}`, scripted, kind === "classic" ? "classic" : "pi");
      await bounded.done;
      const final = requests.at(-1)!;
      assert.equal(final.messages.flatMap((message) => message.images ?? []).length, 8, kind);
      assert.ok(
        final.messages
          .filter((message) => message.role === "tool")
          .every((message) => !message.content.includes("base64,")),
      );
      const originalFetch = globalThis.fetch;
      let captured = false;
      globalThis.fetch = async (_url, init) => {
        captured = true;
        const bodyText = String(init?.body);
        const body = JSON.parse(bodyText);
        const imageParts = body.messages.flatMap((message: { content: unknown }) =>
          Array.isArray(message.content)
            ? message.content.filter((part: { type?: string }) => part.type === "image_url")
            : [],
        );
        assert.equal(imageParts.length, 8, "each looked-at image appears exactly once on the wire");
        assert.ok(
          imageParts.every((part: { image_url: { url: string } }) =>
            part.image_url.url.startsWith("data:image/jpeg;base64,"),
          ),
        );
        assert.ok(Buffer.byteLength(bodyText) < 3_000_000, `${kind}: ${Buffer.byteLength(bodyText)} wire bytes`);
        return Response.json({ choices: [{ message: { content: "Seen." }, finish_reason: "stop" }] });
      };
      try {
        await adapter.chatComplete(final.messages, { model: "deepseek-v4.1-flash", stream: false });
        assert.equal(captured, true);
      } finally {
        globalThis.fetch = originalFetch;
      }
    }
    provider = "custom";
  }

  console.log("Professor Mari pi runtime regression passed.");
} finally {
  await closeDB();
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  rmSync(storageDir, { recursive: true, force: true });
  rmSync(workspaceDir, { recursive: true, force: true });
}
