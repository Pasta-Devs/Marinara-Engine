// Pins Professor Mari's Send now: a message that goes in at her next step. Runs both runtimes with a scripted fake
// provider: no network, no real model. Covers the checkpoint rows, the reset per reply, waiting wins, the round limit,
// what may join a run (words alone, the run's subject and mode, no armed "yes") and the keys.
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { composerKeyAction } from "../../../packages/client/src/lib/composer-triggers.js";
import type { ChatCompletionResult, ChatMessage } from "../../../packages/server/src/services/llm/base-provider.js";
import type { ProfessorMariAskContext } from "../../../packages/shared/src/types/professor-mari-workspace.js";

const storageDir = mkdtempSync(join(tmpdir(), "marinara-mari-send-now-storage-"));
const workspaceDir = mkdtempSync(join(tmpdir(), "marinara-mari-send-now-workspace-"));
const previousStorageDir = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = storageDir;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");

// ── The keys ───────────────────────────────────────────────────────────────────────────────────────
const key = (enterToSend: boolean, mods: { ctrl?: boolean; shift?: boolean; meta?: boolean }) =>
  composerKeyAction({
    key: "Enter",
    shiftKey: mods.shift ?? false,
    metaKey: mods.meta ?? false,
    ctrlKey: mods.ctrl ?? false,
    isComposing: false,
    pickerOpen: false,
    hasGhost: false,
    enterToSend,
  });
assert.equal(key(true, {}), "send");
assert.equal(key(true, { ctrl: true }), "queue");
assert.equal(key(true, { meta: true }), "queue");
assert.equal(key(true, { shift: true }), "none", "Shift+Enter is a new line");
assert.equal(key(false, {}), "none", "Enter is a new line with the toggle off");
assert.equal(key(false, { ctrl: true }), "send");
assert.equal(key(false, { ctrl: true, shift: true }), "queue");
assert.equal(key(false, { shift: true }), "none");

type Call = { name: string; args: Record<string, unknown> };
type Step = { say: string; calls?: Call[]; ask?: boolean; chips?: boolean; onCall?: () => Promise<void> };

try {
  const store = await import("../../../packages/server/src/services/professor-mari/workspace-pending-store.js");

  // ── The store ───────────────────────────────────────────────────────────────────────────────────
  const withFile = await store.addPending("store", {
    text: "with a file",
    steer: true,
    attachments: [{ type: "image/png", data: "data:image/png;base64,AAAA", name: "a.png" }],
  });
  assert.equal(withFile.steer, undefined, "Files never go as Send now");
  const withLink = await store.addPending("store", {
    text: "with a link",
    steer: true,
    references: [{ kind: "character", id: "c1", label: "Ann" }],
  });
  assert.equal(withLink.steer, undefined, "Links never go as Send now");
  assert.equal(await store.promotePendingToSteer("store", withFile.id), false, "A row with a file stays queued");
  const withField = await store.addPending("store", {
    text: "shorten this",
    steer: true,
    context: {
      source: "character-editor",
      capability: "explain",
      resource: { kind: "character", id: "c1" },
      fieldId: "description",
    },
  });
  assert.equal(withField.steer, undefined, "A field needs a full send: the model would never read it");
  assert.equal(await store.promotePendingToSteer("store", withField.id), false);
  await store.removePending("store", withField.id);
  const subjectOnly = await store.addPending("store", {
    text: "about her",
    steer: true,
    context: { source: "character-editor", capability: "explain", resource: { kind: "character", id: "c1" } },
  });
  assert.equal(subjectOnly.steer, true, "The subject the composer keeps between sends is not more than words");
  await store.removePending("store", subjectOnly.id);
  const plain = await store.addPending("store", { text: "plain" });
  assert.equal(await store.promotePendingToSteer("store", plain.id), true);
  assert.equal(await store.promotePendingToSteer("store", "gone"), false);
  await store.addPending("store", { text: "second", steer: true });
  assert.equal(await store.hasPendingSteers("store"), true);
  assert.deepEqual(
    (await store.takePendingSteers("store")).map((message) => message.text),
    ["plain", "second"],
    "Steers come out together, oldest first",
  );
  assert.deepEqual(
    (await store.listPending("store")).map((message) => message.text),
    ["with a file", "with a link"],
    "Queued rows stay",
  );
  await store.addPending("store", { text: "was held", steer: true });
  await store.holdPending("store");
  assert.equal(await store.hasPendingSteers("store"), false, "A held message waits for its own Send");
  assert.deepEqual(await store.takePendingSteers("store"), []);
  const heldRow = (await store.listPending("store")).find((message) => message.text === "was held");
  assert.equal(await store.promotePendingToSteer("store", heldRow!.id), false);

  // Asked at every step, with attachments of up to 20 MB in the file: an unchanged file is not parsed again.
  await store.addPending("cached", { text: "x".repeat(40) });
  const cachedPath = join(store.getMariPendingDir(), "cached.json");
  const sameTime = new Date(1_700_000_000_000);
  utimesSync(cachedPath, sameTime, sameTime);
  assert.equal(await store.hasPendingSteers("cached"), false);
  const unsteered = readFileSync(cachedPath, "utf8");
  const steered = unsteered.replace(`"${"x".repeat(40)}"`, `"${"x".repeat(27)}","steer":true`);
  assert.equal(steered.length, unsteered.length, "The test needs the same size, so only a parse could see the change");
  writeFileSync(cachedPath, steered);
  utimesSync(cachedPath, sameTime, sameTime);
  assert.equal(await store.hasPendingSteers("cached"), false, "Same size and time: the file was not read again");
  const later = new Date(1_700_000_001_000);
  utimesSync(cachedPath, later, later);
  assert.equal(await store.hasPendingSteers("cached"), true, "A changed file is read, so Send now is still seen");

  // ── Both runtimes ───────────────────────────────────────────────────────────────────────────────
  const db = await getDB();
  const { ProfessorMariWorkspaceService } =
    await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
  const { setSkillGateEnabled } =
    await import("../../../packages/server/src/services/professor-mari/workspace-commands.js");
  setSkillGateEnabled(false);
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { createAppSettingsStorage } =
    await import("../../../packages/server/src/services/storage/app-settings.storage.js");
  const { MARI_RUNTIME_SETTINGS_KEY } = await import("../../../packages/shared/src/constants/mari-runtime.js");
  const chats = createChatsStorage(db);
  const settings = createAppSettingsStorage(db);
  writeFileSync(join(workspaceDir, "hello.txt"), "hi\n");
  const read: Call = { name: "read", args: { path: "hello.txt" } };

  for (const runtime of ["classic", "pi"] as const) {
    await settings.set(MARI_RUNTIME_SETTINGS_KEY, runtime);
    let script: Step[] = [];
    let requests: ChatMessage[][] = [];
    let maxToolRounds: number | undefined;
    let mode: "auto" | "manual" | "plan" = "auto";
    let armed = false;
    let callNumber = 0;
    const toResult = (step: Step): ChatCompletionResult => {
      callNumber += 1;
      const usage = { promptTokens: 10, completionTokens: 1, totalTokens: 11 };
      const calls = step.calls ?? [];
      if (runtime === "classic") {
        const ask = step.ask ? { ask: [{ question: step.say, options: [{ label: "A" }, { label: "B" }] }] } : {};
        const commands = calls.map((call) => ({ name: call.name, arguments: call.args }));
        return {
          content: JSON.stringify({
            say: step.say,
            commands,
            stop: calls.length === 0,
            suggestions: step.chips ? [{ label: "Continue", prompt: "Continue" }] : undefined,
            ...ask,
          }),
          toolCalls: [],
          finishReason: "stop",
          usage,
        };
      }
      const toolCalls = [
        ...calls,
        ...(step.ask
          ? [{ name: "ask", args: { questions: [{ question: step.say, options: [{ label: "A" }, { label: "B" }] }] } }]
          : []),
      ].map((call, index) => ({
        id: `call-${callNumber}-${index}`,
        type: "function" as const,
        function: { name: call.name, arguments: JSON.stringify(call.args) },
      }));
      return { content: step.say, toolCalls, finishReason: toolCalls.length > 0 ? "tool_calls" : "stop", usage };
    };
    const service = new ProfessorMariWorkspaceService({ db } as never);
    service.setEnabled(true, workspaceDir);
    const originalRunPi = (service as unknown as { runPiRuntime: (args: unknown) => Promise<void> }).runPiRuntime.bind(
      service,
    );
    const originalBuildPrompt = (
      service as unknown as { buildPromptMessages: (...args: unknown[]) => Promise<unknown> }
    ).buildPromptMessages.bind(service);
    let realPrompt = false;
    Object.assign(service, {
      ensureMariCliShim: async () => {},
      resolveConnection: async () => ({
        id: "mari-send-now",
        name: "Regression",
        provider: "custom",
        model: "fake-model",
        baseUrl: "http://127.0.0.1:1/v1",
        apiKey: "",
        maxContext: 32768,
      }),
      resolvePermissionsMode: async () => ({ mode, defaultMode: "auto", source: "chat" }),
      buildPromptMessages: async (...args: unknown[]) =>
        realPrompt
          ? originalBuildPrompt(...args)
          : {
              messages: [
                { role: "system", content: "You are Professor Mari (regression).", contextKind: "prompt" },
                { role: "user", content: "Do the thing.", contextKind: "history" },
              ],
              manualApprovalArmed: armed,
              heldCalls: [],
            },
      runPiRuntime: (args: Record<string, unknown>) => originalRunPi({ ...args, maxToolRounds }),
      chatCompleteWorkspace: async (_provider: unknown, messages: ChatMessage[]) => {
        requests.push(structuredClone(messages));
        const next = script.shift();
        if (!next) throw new Error(`${runtime}: the scripted provider ran out of replies.`);
        await next.onCall?.();
        return toResult(next);
      },
    });
    let latestChatId = "";
    const scenario = async (label: string, steps: Step[], mariPresetId?: string) => {
      const chat = await chats.create({ name: `${runtime} ${label}`, mode: "conversation", characterIds: [] });
      latestChatId = chat.id;
      script = steps;
      requests = [];
      const events: Array<{ type: string; data?: unknown }> = [];
      const outcome = await service.prompt({
        chatId: chat.id,
        mariPresetId,
        text: "Do the thing.",
        onEvent: (event) => events.push(event),
      });
      const rows = (await chats.listMessages(chat.id)).map((row) => ({
        role: row.role,
        content: row.content,
        extra: JSON.parse(String(row.extra ?? "{}")) as Record<string, unknown>,
      }));
      return { chatId: chat.id, outcome, events, rows, unusedSteps: script.length };
    };
    // The chat exists only once the scenario starts, so a steer reads its id when the call happens.
    const steer = (text: string) => async () => {
      await store.addPending(latestChatId, { text, steer: true });
    };
    const asked = (messages: ChatMessage[] | undefined, text: string) => JSON.stringify(messages ?? []).includes(text);
    const shape = (rows: Array<{ role: string; content: string }>) => rows.map((row) => `${row.role}: ${row.content}`);

    // A completed checkpoint can be the only answer to a regenerated request.
    const original = await scenario("replacement at checkpoint", [{ say: "Old answer." }]);
    const [request, prior] = await chats.listMessages(original.chatId);
    script = [{ say: "New answer.", calls: [read], onCall: steer("Continue here") }, { say: "Continuing." }];
    await service.prompt({
      chatId: original.chatId,
      text: request!.content,
      existingUserMessageId: request!.id,
      replacement: { editRevision: null, replyIds: [prior!.id] },
      onEvent: () => {},
    });
    assert.deepEqual(shape(await chats.listMessages(original.chatId)), [
      "user: Do the thing.",
      "assistant: New answer.",
      "user: Continue here",
      "assistant: Continuing.",
    ]);
    const delivered = JSON.parse(String((await chats.listMessages(original.chatId))[1]!.extra));
    assert.equal(delivered.mariFailedReplacement, null);
    assert.equal(delivered.mariRunError, null);

    // Simulate Stop during publication, and a promoted request that cannot be written after a successful publication.
    for (const stop of [true, false]) {
      const before = await scenario("interrupted replacement", [{ say: "First answer." }]);
      const [question, previous] = await chats.listMessages(before.chatId);
      const regenerate = {
        chatId: before.chatId,
        text: question!.content,
        existingUserMessageId: question!.id,
        replacement: { editRevision: null, replyIds: [previous!.id] },
        onEvent: () => {},
      };
      let interrupted = false;
      const insert = db.insert;
      db.insert = (...args: Parameters<typeof insert>) => {
        const builder = insert.apply(db, args);
        const values = builder.values.bind(builder);
        builder.values = (rows: Record<string, unknown> | Record<string, unknown>[]) => {
          if (!interrupted && !Array.isArray(rows)) {
            if (stop && rows.role === "assistant") {
              interrupted = true;
              void service.abort();
            } else if (!stop && rows.role === "user" && rows.content === "Save this later") {
              interrupted = true;
              throw new Error("Steer insert interrupted");
            }
          }
          return values(rows);
        };
        return builder;
      };
      try {
        if (stop) {
          script = [{ say: "Stopped answer." }];
          await service.prompt(regenerate);
        } else {
          script = [
            {
              say: "Checkpoint answer.",
              calls: [read],
              onCall: async () => {
                await steer("First in batch")();
                await steer("Save this later")();
              },
            },
          ];
          await assert.rejects(service.prompt(regenerate), /Steer insert interrupted/);
        }
      } finally {
        db.insert = insert;
      }
      assert.ok(interrupted);
      const rows = await chats.listMessages(before.chatId);
      if (stop) {
        assert.deepEqual(
          rows.map((row) => row.content),
          ["Do the thing.", "First answer.", "Stopped answer."],
        );
        const interruptedTurn = JSON.parse(String(rows[2]!.extra)).mariFailedReplacement;
        assert.deepEqual(interruptedTurn.replyIds, [previous!.id, rows[2]!.id]);
        script = [{ say: "Resumed." }];
        await service.prompt({ ...regenerate, retrySavedMessage: true, replacement: interruptedTurn });
        assert.deepEqual(
          (await chats.listMessages(before.chatId)).map((row) => row.content),
          ["Do the thing.", "Resumed."],
        );
      } else {
        assert.deepEqual(
          rows.map((row) => row.content),
          ["Do the thing.", "Checkpoint answer."],
        );
        const failed = JSON.parse(String(rows[1]!.extra));
        assert.deepEqual(failed.mariFailedReplacement.replyIds, [rows[1]!.id]);
        assert.equal((await store.takeNextPending(before.chatId))?.text, "First in batch");
        assert.equal((await store.takeNextPending(before.chatId))?.text, "Save this later");
        script = [{ say: "Recovered." }];
        await service.prompt({ ...regenerate, retrySavedMessage: true, replacement: failed.mariFailedReplacement });
        assert.deepEqual(
          (await chats.listMessages(before.chatId)).map((row) => row.content),
          ["Do the thing.", "Recovered."],
        );
      }
    }

    // A promotion admitted on a prior run can finish writing after a different speaker starts.
    const changedVoice = await scenario(
      "preset changed",
      [
        {
          say: "Still here.",
          onCall: async () => {
            const row = await store.addPending(latestChatId, { text: "For Office", mariPresetId: "office" });
            await store.promotePendingToSteer(latestChatId, row.id);
            await store.addPending(latestChatId, { text: "For Golden", mariPresetId: "golden", steer: true });
          },
        },
        { say: "Got it." },
      ],
      "golden",
    );
    assert.ok(asked(requests[1], "For Golden"));
    assert.ok(!asked(requests[1], "For Office"));
    assert.equal((await store.takeNextPending(changedVoice.chatId))?.mariPresetId, "office");
    assert.equal(await service.canSteerNow(changedVoice.chatId, undefined, "office"), true);

    // Mid-work: her words and steps are saved, your message follows, and the same run carries on with a new reply.
    const midWork = await scenario("mid work", [
      { say: "Reading it.", calls: [read], onCall: steer("Use the other file") },
      { say: "Okay, the other file." },
    ]);
    assert.equal(midWork.outcome, "finished", `${runtime}: a steered run still finishes`);
    assert.deepEqual(
      shape(midWork.rows),
      ["user: Do the thing.", "assistant: Reading it.", "user: Use the other file", "assistant: Okay, the other file."],
      `${runtime}: the rows read in the order things happened`,
    );
    assert.ok(asked(requests[1], "Use the other file"), `${runtime}: the model reads it in the next round`);
    assert.equal(midWork.events.filter((event) => event.type === "checkpoint").length, 1);
    assert.deepEqual(
      (midWork.events.find((event) => event.type === "checkpoint")!.data as { text: string }).text,
      "Use the other file",
    );
    assert.ok(
      JSON.stringify(midWork.rows[1]!.extra.mariWorkspaceTimeline).includes("read"),
      `${runtime}: the first reply keeps its steps`,
    );
    assert.ok(
      !JSON.stringify(midWork.rows[3]!.extra.mariWorkspaceTimeline ?? []).includes("hello.txt"),
      `${runtime}: the second reply does not repeat them`,
    );
    const usage = (row: { extra: Record<string, unknown> }) =>
      (row.extra.generationInfo as { usage?: { promptTokens: number } }).usage?.promptTokens;
    assert.equal(usage(midWork.rows[3]!), 10, `${runtime}: usage is counted per reply, not doubled`);
    assert.equal(
      typeof midWork.rows[2]!.extra.mariRunStartedAt,
      "number",
      `${runtime}: your row starts a reply's clock`,
    );
    assert.deepEqual(await store.listPending(midWork.chatId), [], `${runtime}: delivered means gone from the list`);

    const continuity = (row: { extra: Record<string, unknown> }) => String(row.extra.mariWorkspaceContinuity);
    assert.ok(continuity(midWork.rows[1]!).includes("hello.txt"), `${runtime}: the first reply keeps its evidence`);
    assert.ok(!continuity(midWork.rows[3]!).includes("hello.txt"), `${runtime}: a later reply does not repeat it`);
    const lastUserRow = (await chats.listMessages(midWork.chatId)).filter((row) => row.role === "user").pop();
    assert.equal(
      (service as unknown as { activeDecisionContext: { userMessageId: string } }).activeDecisionContext.userMessageId,
      lastUserRow?.id,
      `${runtime}: a Decision answer can quote the message you just sent`,
    );

    // Retry after a partial reply: your message is reused, her words stay, and your message is what the model reads last.
    const failedChat = await chats.create({ name: `${runtime} retry`, mode: "conversation", characterIds: [] });
    latestChatId = failedChat.id;
    const failedRows = async () =>
      (await chats.listMessages(failedChat.id)).map((row) => ({ role: row.role, content: row.content, id: row.id }));
    script = [{ say: "Reading it.", calls: [read] }];
    await assert.rejects(service.prompt({ chatId: failedChat.id, text: "Do the thing.", onEvent: () => {} }));
    assert.deepEqual(shape(await failedRows()), ["user: Do the thing.", "assistant: Reading it."]);
    const failedQuestionId = (await failedRows())[0]!.id;
    realPrompt = true;
    script = [{ say: "Done now." }];
    requests = [];
    await service.prompt({
      chatId: failedChat.id,
      text: "Do the thing.",
      existingUserMessageId: failedQuestionId,
      onEvent: () => {},
    });
    realPrompt = false;
    assert.deepEqual(
      shape(await failedRows()),
      ["user: Do the thing.", "assistant: Reading it.", "assistant: Done now."],
      `${runtime}: Retry adds no second question and keeps her partial reply`,
    );
    const retried = requests[0]!.filter((message) => message.role !== "system");
    assert.equal(retried.at(-1)?.role, "user", `${runtime}: a turn ends on your message`);
    assert.ok(String(retried.at(-1)?.content).includes("Do the thing."));
    assert.ok(asked(retried, "Reading it."), `${runtime}: she can see what she already said`);
    await assert.rejects(
      service.prompt({
        chatId: failedChat.id,
        text: "Do the thing.",
        existingUserMessageId: failedQuestionId,
        onEvent: () => {},
      }),
      /Only the latest/,
      `${runtime}: a reply that finished closes the question`,
    );

    // A typed "yes" armed the run for the change she held, not for what you send next: the write still waits.
    mode = "manual";
    armed = true;
    await scenario("disarmed", [
      { say: "Reading it.", calls: [read], onCall: steer("Also create that file") },
      { say: "", calls: [{ name: "write", args: { path: "disarmed.txt", content: "x", reason: "test" } }] },
      { say: "Stopping here." },
      { say: "Stopping here." },
    ]);
    armed = false;
    mode = "auto";
    assert.equal(existsSync(join(workspaceDir, "disarmed.txt")), false, `${runtime}: Send now never skips the Accept`);

    // A mode changed during the run is only read by the next run, so your message waits for that one.
    const modeChanged = await scenario("mode changed", [
      {
        say: "Reading it.",
        calls: [read],
        onCall: async () => {
          await steer("Don't change anything yet")();
          mode = "plan";
        },
      },
      { say: "Done." },
    ]);
    mode = "auto";
    assert.equal(modeChanged.events.filter((event) => event.type === "checkpoint").length, 0);
    assert.deepEqual(
      (await store.listPending(modeChanged.chatId)).map((message) => message.text),
      ["Don't change anything yet"],
      `${runtime}: it waits for a run in the new mode`,
    );

    // The prompt is built once, so a message about another subject waits for a run that reads it.
    const characterA = { source: "character-editor", capability: "explain", resource: { kind: "character", id: "a" } };
    const onSubject = { chatId: "subject-chat" };
    Object.assign(service, {
      activeSteerRun: { chatId: onSubject.chatId, mode: "auto", context: characterA, mariPresetId: "office" },
    });
    assert.equal(await service.canSteerNow(onSubject.chatId, undefined, "office"), true);
    assert.equal(
      await service.canSteerNow(onSubject.chatId, undefined, "raccoon"),
      false,
      "another voice needs a fresh turn",
    );
    const askAbout = (id: string) =>
      service.canSteerNow(onSubject.chatId, {
        ...characterA,
        resource: { kind: "character", id },
      } as ProfessorMariAskContext);
    assert.equal(await askAbout("a"), true, `${runtime}: the run's own subject can go now`);
    assert.equal(await askAbout("b"), false, `${runtime}: another subject waits`);
    assert.equal(await service.canSteerNow(onSubject.chatId, undefined), true, `${runtime}: words alone can go now`);
    assert.equal(await service.canSteerNow("other-chat", undefined), true, `${runtime}: no run there, just the queue`);
    mode = "plan";
    assert.equal(await askAbout("a"), false, `${runtime}: a changed mode waits`);
    mode = "auto";

    // Two at one step reach her together, and both get a row.
    const twoSteers = await scenario("two", [
      {
        say: "Reading it.",
        calls: [read],
        onCall: async () => {
          await steer("First thing")();
          await steer("Second thing")();
        },
      },
      { say: "Both noted." },
    ]);
    assert.deepEqual(
      shape(twoSteers.rows).slice(2),
      ["user: First thing", "user: Second thing", "assistant: Both noted."],
      `${runtime}: one row each`,
    );
    assert.ok(asked(requests[1], "First thing") && asked(requests[1], "Second thing"));

    // A final answer ending on a question: no chips-only round is spent, because you have already moved on.
    const finalAnswer = await scenario("final", [
      { say: "All done. Want anything else?", onCall: steer("Yes, one more") },
      { say: "One more, done." },
    ]);
    assert.equal(finalAnswer.unusedSteps, 0);
    assert.equal(requests.length, 2, `${runtime}: no chips-only round in between`);
    assert.deepEqual(shape(finalAnswer.rows).slice(1), [
      "assistant: All done. Want anything else?",
      "user: Yes, one more",
      "assistant: One more, done.",
    ]);

    // Steps but no words: the row stays, marked as a placeholder.
    const wordless = await scenario("wordless", [
      { say: "", calls: [read], onCall: steer("Hurry up") },
      { say: "Done." },
    ]);
    assert.deepEqual(shape(wordless.rows).slice(1), ["assistant: Still working", "user: Hurry up", "assistant: Done."]);
    assert.equal(wordless.rows[1]!.extra.mariCheckpointFiller, true);
    assert.equal(wordless.rows[3]!.extra.mariCheckpointFiller, undefined, `${runtime}: the mark does not stick`);

    // Classic can reject a claim next to a held write before any step runs. A wordless repair
    // still needs a checkpoint row if Send now arrives before the next assistant reply.
    if (runtime === "classic") {
      mode = "manual";
      const blocked = "Done! I updated the file.";
      const afterDraft = await scenario("blocked draft checkpoint", [
        { say: blocked, calls: [{ name: "write", args: { path: "held.txt", content: "x", reason: "Update file" } }] },
        { say: "", chips: true, onCall: steer("Now the farewell") },
        { say: "Here is a farewell draft." },
      ]);
      mode = "auto";
      assert.deepEqual(shape(afterDraft.rows).slice(1), [
        "assistant: Still working",
        "user: Now the farewell",
        "assistant: Here is a farewell draft.",
      ]);
      const beforeSteer = afterDraft.rows[1]!.extra.mariWorkspaceTimeline as Array<{ type: string; content?: string }>;
      assert.ok(beforeSteer.some((item) => item.type === "blocked_draft" && item.content === blocked));
      assert.ok(!beforeSteer.some((item) => item.type === "tool"));
      assert.equal(afterDraft.rows[3]!.extra.mariWorkspaceTimeline instanceof Array, true);
      const afterSteer = afterDraft.rows[3]!.extra.mariWorkspaceTimeline as Array<{ type: string }>;
      assert.ok(!afterSteer.some((item) => item.type === "blocked_draft"));
      assert.equal(requests[2]?.filter((msg) => msg.role === "user").at(-1)?.content, "Now the farewell");

      mode = "manual";
      const failedSteer = "Keep this queued";
      const retryDraft = await scenario("regenerated blocked draft", [{ say: "Earlier reply." }]);
      const [question, priorReply] = await chats.listMessages(retryDraft.chatId);
      // A read in the transaction itself would see its own uncommitted writes.
      const outsideTransaction = AsyncLocalStorage.snapshot();
      const insert = db.insert;
      db.insert = (...args: Parameters<typeof insert>) => {
        const builder = insert.apply(db, args);
        const values = builder.values.bind(builder);
        builder.values = (rows: Record<string, unknown> | Record<string, unknown>[]) => {
          if (!Array.isArray(rows) && rows.role === "user" && rows.content === failedSteer) {
            if (latestChatId === retryDraft.chatId) {
              // Read the last commit while the next write is still in flight, before any catch can repair it.
              return outsideTransaction(() =>
                db.readCommitted(async () => {
                  const current = (await chats.listMessages(latestChatId)).at(-1)!;
                  const extra = JSON.parse(String(current.extra));
                  assert.equal(extra.mariCheckpointFiller, true);
                  assert.deepEqual(extra.mariFailedReplacement.replyIds, [priorReply!.id, current.id]);
                  assert.ok(extra.mariRunError.message);
                  throw new Error("Regression: queued message could not be saved");
                }),
              );
            }
            throw new Error("Regression: queued message could not be saved");
          }
          return values(rows);
        };
        return builder;
      };
      try {
        script = [
          { say: blocked, calls: [{ name: "write", args: { path: "held.txt", content: "x", reason: "Update file" } }] },
          { say: "", chips: true, onCall: steer(failedSteer) },
        ];
        await assert.rejects(
          service.prompt({
            chatId: retryDraft.chatId,
            text: question!.content,
            existingUserMessageId: question!.id,
            replacement: { editRevision: null, replyIds: [priorReply!.id] },
            onEvent: () => {},
          }),
          /queued message could not be saved/u,
        );
        const partial = await chats.listMessages(retryDraft.chatId);
        assert.equal(partial.length, 3);
        assert.equal(partial[1]!.id, priorReply!.id);
        assert.match(partial[2]!.content, /stopped on an error/u);
        assert.deepEqual(JSON.parse(String(partial[2]!.extra)).mariFailedReplacement.replyIds, [
          priorReply!.id,
          partial[2]!.id,
        ]);
        await assert.rejects(
          scenario("blocked draft checkpoint write failure", [
            {
              say: blocked,
              calls: [{ name: "write", args: { path: "held.txt", content: "x", reason: "Update file" } }],
            },
            { say: "", chips: true, onCall: steer(failedSteer) },
          ]),
          /queued message could not be saved/u,
        );
      } finally {
        db.insert = insert;
        mode = "auto";
      }
      const failedRows = await chats.listMessages(latestChatId);
      assert.deepEqual(
        failedRows.map((row) => row.role),
        ["user", "assistant"],
      );
      const failedReply = failedRows[1]!;
      assert.match(failedReply.content, /stopped on an error/u);
      const [failedSwipe] = await chats.getSwipes(failedReply.id);
      assert.equal(failedSwipe?.content, failedReply.content);
      for (const rawExtra of [failedReply.extra, failedSwipe?.extra]) {
        const extra = JSON.parse(String(rawExtra ?? "{}"));
        assert.ok(!extra.mariCheckpointFiller);
        assert.match(extra.mariRunError.message, /queued message could not be saved/u);
        assert.ok(
          extra.mariWorkspaceTimeline.some(
            (item: { type: string; content?: string }) => item.type === "blocked_draft" && item.content === blocked,
          ),
        );
      }
      assert.deepEqual(
        (await store.listPending(latestChatId)).map((message) => message.text),
        [failedSteer],
      );
    }

    // #8711: the notice flag rides the reply a claim check flagged, a checkpoint reply too, and never the next one.
    const flaggedFirst = await scenario("flagged checkpoint", [
      { say: "Done! Your greeting has been updated.", onCall: steer("Now the farewell") },
      { say: "Here is a farewell draft." },
    ]);
    assert.deepEqual(shape(flaggedFirst.rows).slice(1), [
      "assistant: I can’t verify that I made that change.",
      "user: Now the farewell",
      "assistant: Here is a farewell draft.",
    ]);
    assert.equal(flaggedFirst.rows[1]!.extra.mariNothingChanged, true, `${runtime}: the checkpoint reply has it`);
    assert.equal(flaggedFirst.rows[3]!.extra.mariNothingChanged, undefined, `${runtime}: the next reply does not`);
    const flaggedLast = await scenario("flagged after checkpoint", [
      { say: "Reading it.", calls: [read], onCall: steer("Did you save it?") },
      { say: "I've saved the greeting." },
    ]);
    assert.equal(flaggedLast.rows[1]!.extra.mariNothingChanged, undefined, `${runtime}: unflagged narration has none`);
    assert.equal(flaggedLast.rows[3]!.extra.mariNothingChanged, true, `${runtime}: the flagged reply has it`);
    assert.equal(flaggedLast.rows[3]!.content, "I can’t verify that I made that change.");

    // Waiting wins: a question ends the run with the message still in the list, for its own Send.
    const question = await scenario("question", [{ say: "Which way?", ask: true, onCall: steer("Never mind") }]);
    assert.equal(question.outcome, "stopped", `${runtime}: a question is not finished`);
    assert.deepEqual(
      (await store.listPending(question.chatId)).map((message) => message.text),
      ["Never mind"],
      `${runtime}: it stays queued`,
    );
    assert.equal(question.events.filter((event) => event.type === "checkpoint").length, 0);

    // Queued for later is not Send now: it waits for the end.
    const queued = await scenario("queued", [
      {
        say: "Reading it.",
        calls: [read],
        onCall: async () => {
          await store.addPending(latestChatId, { text: "After you finish" });
        },
      },
      { say: "Done." },
    ]);
    assert.equal(queued.events.filter((event) => event.type === "checkpoint").length, 0);
    assert.ok(!asked(requests[1], "After you finish"), `${runtime}: she does not read it yet`);
    assert.equal((await store.listPending(queued.chatId)).length, 1);

    // The round limit holds: a steer does not buy more rounds, and the queue sends it next.
    if (runtime === "pi") {
      maxToolRounds = 1;
      const limit = await scenario("limit", [
        { say: "Reading it.", calls: [read], onCall: steer("Too late") },
        { say: "Here is what I have." },
      ]);
      maxToolRounds = undefined;
      assert.equal(limit.events.filter((event) => event.type === "checkpoint").length, 0);
      assert.deepEqual(
        (await store.listPending(limit.chatId)).map((message) => message.text),
        ["Too late"],
        "At the limit it stays for the queue",
      );
    }
  }
  console.log("mari-send-now regression passed");
} finally {
  await closeDB();
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  rmSync(storageDir, { recursive: true, force: true });
  rmSync(workspaceDir, { recursive: true, force: true });
}
