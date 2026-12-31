import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "../../../packages/server/src/db/file-query.js";
import type { ChatCompletionResult, ChatOptions } from "../../../packages/server/src/services/llm/base-provider.js";
import { startFakeProvider } from "../fixtures/fake-provider.js";

const storageDir = mkdtempSync(join(tmpdir(), "marinara-mari-error-recovery-"));
const workspaceDir = mkdtempSync(join(tmpdir(), "marinara-mari-error-recovery-workspace-"));
const previousStorageDir = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = storageDir;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chats: chatRows, messages: messageRows } = await import("../../../packages/server/src/db/schema/index.js");

try {
  const db = await getDB();
  // This fixture exercises the Classic JSON-frame protocol explicitly.
  const { createAppSettingsStorage } =
    await import("../../../packages/server/src/services/storage/app-settings.storage.js");
  await createAppSettingsStorage(db).set("mari-runtime", "classic");
  const { cutOffWords, ProfessorMariWorkspaceService } =
    await import("../../../packages/server/src/services/professor-mari/workspace-agent.service.js");
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Mari error recovery", mode: "conversation", characterIds: [] });
  const service = new ProfessorMariWorkspaceService({ db } as never);
  const reportedError =
    "Custom OpenAI-compatible endpoint error 400: GLM 5.3 always thinks and does not support disabling reasoning.";
  const recoveredResponse: ChatCompletionResult = {
    content: JSON.stringify({ say: "The request completed successfully.", commands: [], stop: true }),
    toolCalls: [],
    finishReason: "stop",
  };
  let complete: (options: ChatOptions) => Promise<ChatCompletionResult> = async () => {
    throw new Error(reportedError);
  };
  Object.assign(service, {
    ensureMariCliShim: async () => {},
    resolveConnection: async () => ({
      id: "mari-error-recovery",
      name: "Regression",
      provider: "custom",
      model: "glm-5.3",
      baseUrl: "http://127.0.0.1:1/v1",
      apiKey: "",
      maxContext: 8192,
    }),
    resolvePermissionsMode: async () => ({ mode: "auto", defaultMode: "auto", source: "chat" }),
    buildPromptMessages: async () => ({
      messages: [{ role: "user", content: "Check the workspace." }],
      manualApprovalArmed: false,
    }),
    chatCompleteWorkspace: async (_provider: unknown, _messages: unknown, options: ChatOptions) => complete(options),
  });
  const prompt = (text: string, existingUserMessageId?: string) =>
    service.prompt({ chatId: chat.id, text, existingUserMessageId, onEvent: () => {} });
  const status = () => service.status(null, chat.id);

  await assert.rejects(prompt("Trigger the provider error."), { message: reportedError });
  assert.equal((await status()).error, reportedError, "A failed request must remain visible until a new run starts");
  assert.equal((await status()).active, false);

  await assert.rejects(prompt("Invalid retry.", "missing-user-message"), /Existing Professor Mari user message/u);
  assert.equal((await status()).error, reportedError, "A rejected preflight must not erase the previous failure");

  complete = async () => {
    const running = await status();
    assert.equal(running.active, true);
    assert.equal(running.error, null, "The prior GLM error must clear while the retry is running, without reset");
    return recoveredResponse;
  };
  await prompt("Retry after correcting the connection.");
  assert.equal((await status()).error, null, "A successful retry must not display the previous provider error");
  assert.equal((await status()).active, false);
  assert.ok(
    (await chats.listMessages(chat.id)).some(
      (message) => message.role === "assistant" && message.content === "The request completed successfully.",
    ),
    "The successful retry still persists its response",
  );

  const newError = "Custom OpenAI-compatible endpoint error 401: Invalid API key.";
  complete = async () => {
    throw new Error(newError);
  };
  await assert.rejects(prompt("Trigger a new provider failure."), { message: newError });
  assert.equal((await status()).error, newError, "Clearing stale errors must not suppress a new failure");

  complete = async () => {
    assert.equal((await status()).error, null);
    await service.abort();
    throw new Error("Request aborted");
  };
  await prompt("Cancel the next retry.");
  assert.equal((await status()).error, null, "Cancellation must not resurrect the old provider error");

  // A superseded request can reject after its replacement fails. Its aborted
  // catch must leave the replacement's current error intact.
  let releaseOldRequest!: (error: Error) => void;
  let markOldRequestStarted!: () => void;
  const oldRequestStarted = new Promise<void>((resolve) => {
    markOldRequestStarted = resolve;
  });
  complete = async () => {
    markOldRequestStarted();
    return new Promise<ChatCompletionResult>((_resolve, reject) => {
      releaseOldRequest = reject;
    });
  };
  Object.assign(service, { stopWaitMs: 50 });
  const oldRun = prompt("Start a request that will be replaced.");
  await oldRequestStarted;
  complete = async () => {
    throw new Error(newError);
  };
  await assert.rejects(prompt("Replace the previous request."), { message: newError });
  releaseOldRequest(new Error(reportedError));
  await oldRun;
  assert.equal((await status()).error, newError, "A late superseded failure must not replace the current error");

  // ── #12184: a turn that fails late, or is stopped by the next message, keeps what she wrote and did ─────────────
  // The model is a local server that streams the way an OpenAI-compatible provider does, so a call can break off.
  const { setSkillGateEnabled } =
    await import("../../../packages/server/src/services/professor-mari/workspace-commands.js");
  setSkillGateEnabled(false);
  const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
  const { getMariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");
  const books = createLorebooksStorage(db);
  writeFileSync(join(workspaceDir, "hello.txt"), "hi\n", "utf8");

  type Call = { name: string; args: Record<string, unknown> };
  type Reply = { say: string; call?: Call; then?: "drop" | "hang" };
  let script: Reply[] = [];
  let requests: string[] = [];
  let reached: () => void = () => {};
  let runtime: "classic" | "pi" = "classic";
  let callId = 0;
  const stream = (res: ServerResponse, reply: Reply) => {
    const send = (delta: unknown, finish: string | null = null) =>
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`);
    const { call } = reply;
    const frame = JSON.stringify({
      say: reply.say,
      commands: call ? [{ name: call.name, arguments: call.args }] : [],
      stop: !call,
    });
    // A call that breaks off in Classic ends in the middle of the frame's `say`.
    const words = runtime === "pi" ? reply.say : reply.then ? frame.slice(0, frame.indexOf('","commands')) : frame;
    res.writeHead(200, { "content-type": "text/event-stream" });
    for (const piece of words.match(/[^]{1,9}/gu) ?? []) send({ content: piece });
    if (reply.then === "hang") return reached();
    if (reply.then === "drop") return void setTimeout(() => res.destroy(), 20);
    if (runtime === "pi" && call) {
      const id = `call_${++callId}`;
      const fn = { name: call.name, arguments: JSON.stringify(call.args) };
      send({ tool_calls: [{ index: 0, id, type: "function", function: fn }] });
    }
    send({}, runtime === "pi" && call ? "tool_calls" : "stop");
    res.end("data: [DONE]\n\n");
  };
  const provider = await startFakeProvider((_request, response, body) => {
    requests.push(body);
    const reply = script.shift();
    if (reply) stream(response, reply);
    else response.writeHead(500).end("The script is over");
  });
  const baseUrl = `${provider.origin}/v1`;

  // A command written as plain JSON goes, whole or not, in a fence or not. The words before it and an example stay.
  const command = '{"name":"app_data","arguments":{"action":"lorebook.list"}}';
  for (const piece of [
    command,
    command.slice(0, 40),
    '{"name":"ap',
    "{",
    `[${command}, {"name":"bash"`,
    "```json\n" + command + "\n```",
    "```json\n" + command.slice(0, 25),
    "```\n[\n  {",
    '{"say":"Half a fra',
    '{"commands":[{"name":"bash","arguments":{"command":"ls"}}],"st',
    `{"tool_calls":[${command}`,
  ]) {
    assert.equal(cutOffWords(`Checking now.\n\n${piece}`), "Checking now.", piece);
    assert.equal(cutOffWords(piece), "", piece);
  }
  const block = '```json\n{"name":"Alice","tags":["calm"]}\n```';
  assert.equal(
    cutOffWords(`Like this:\n${block}\n${command}`),
    `Like this:\n${block}`,
    "a finished block stays closed",
  );
  for (const example of [
    block,
    '```json\n{"name":"Alice","entries":[{"name":"Rose","keys":["ro',
    '```json\n{"command":"npm start","message":"Hel',
    "```js\nfunction greet(name) {\n  return { message: `Hi ${name}` };\n}\n",
    "```css\n.card { color: red; }\n.card:hover { col",
    "Put {{user}} where the name goes",
  ]) {
    assert.equal(cutOffWords(`Like this:\n${example}`), `Like this:\n${example}`.trim());
    assert.equal(cutOffWords(example), example.trim());
  }

  try {
    for (runtime of ["classic", "pi"] as const) {
      await createAppSettingsStorage(db).set("mari-runtime", runtime);
      const mari = new ProfessorMariWorkspaceService({ db } as never);
      mari.setEnabled(true, workspaceDir);
      Object.assign(mari, {
        ensureMariCliShim: async () => {},
        resolveConnection: async () => ({
          id: "late-failure",
          name: "Regression",
          provider: "custom",
          model: "stand-in",
          baseUrl,
          apiKey: "",
          maxContext: 65536,
        }),
        resolvePermissionsMode: async () => ({ mode: "auto", defaultMode: "auto", source: "chat" }),
      });
      type Prompt = Parameters<typeof mari.prompt>[0];
      const events: Array<{ type: string; data?: unknown }> = [];
      const ask = (chatId: string, text: string, extra: Partial<Prompt> = {}) =>
        mari.prompt({ chatId, text, mariPresetId: "basic", onEvent: (event) => events.push(event), ...extra });
      const begin = async (replies: Reply[]) => {
        script = replies;
        requests = [];
        events.length = 0;
        return (await chats.create({ name: "Late failure", mode: "conversation", characterIds: [] }))!.id;
      };
      const hanging = () => new Promise<void>((resolve) => (reached = resolve));
      const rows = async (chatId: string) =>
        (await chats.listMessages(chatId)).map((row) => ({
          id: row.id,
          role: row.role,
          content: row.content,
          extra: JSON.parse(String(row.extra)) as Record<string, any>,
        }));
      const words = async (chatId: string) => (await rows(chatId)).map((row) => `${row.role}: ${row.content}`);
      /** What the page reads about the request it gave this name (the newest one here, the cases below reuse them). */
      const isOver = async (requestId: string) =>
        (await mari.status()).requests?.findLast((request) => request.id === requestId)?.over;
      /** One change that waits for a review, then a call that never ends. */
      const changeThenHang = async (): Promise<Reply[]> => {
        const book = (await books.create({ name: "Old book" } as never))!;
        return [
          {
            say: "Clearing out the old book.",
            call: { name: "bash", args: { command: `mari lorebooks delete ${book.id} --cascade --apply` } },
          },
          { say: "Now I will", then: "hang" },
        ];
      };
      const reviews = async (chatId: string) =>
        (await getMariDbService(db).getPendingApprovals()).filter((review) => review.sessionId.endsWith(chatId));
      const keepsTheChange = async (chatId: string, label: string) => {
        const [, reply] = await rows(chatId);
        assert.equal(reply?.content, "Clearing out the old book.", label);
        assert.ok(
          reply!.extra.mariWorkspaceTimeline.some((item: any) => item.type === "tool" && item.tool.status === "done"),
          `${label}: the step stays`,
        );
        const waiting = await reviews(chatId);
        assert.equal(waiting.length, 1, `${label}: the change ran once`);
        assert.match(reply!.extra.mariWorkspaceContinuity, /mari lorebooks delete/u, label);
        return reply!;
      };

      {
        const chatId = await begin(await changeThenHang());
        const working = hanging();
        const first = ask(chatId, "Clean up.");
        await working;
        script = [{ say: "Yes, the book is gone." }];
        await ask(chatId, "Did you do it?");
        assert.equal(await first, "stopped");
        await keepsTheChange(chatId, `${runtime}: a newer message keeps the run it stops`);
        assert.deepEqual(
          await words(chatId),
          [
            "user: Clean up.",
            "assistant: Clearing out the old book.",
            "user: Did you do it?",
            "assistant: Yes, the book is gone.",
          ],
          `${runtime}: her reply stands above the message that stopped it`,
        );
        assert.match(requests.at(-1)!, /mari lorebooks delete/u, `${runtime}: the next request says what already ran`);
      }

      {
        // Stop frees the slot at once, while the stopped run still saves.
        const chatId = await begin(await changeThenHang());
        const working = hanging();
        const first = ask(chatId, "Clean up.");
        await working;
        await mari.abort();
        script = [{ say: "Yes." }];
        await Promise.all([first, ask(chatId, "Did you do it?")]);
        await keepsTheChange(chatId, `${runtime}: a message right after Stop`);
        assert.equal((await words(chatId)).length, 4);
      }

      {
        // The page lost its connection, so it offers Retry while the server still works on that same message.
        const chatId = await begin(await changeThenHang());
        const working = hanging();
        const first = ask(chatId, "Clean up.");
        await working;
        script = [{ say: "What would you like next?" }];
        const [question] = await rows(chatId);
        await ask(chatId, "Clean up.", { existingUserMessageId: question!.id, retrySavedMessage: true });
        await first;
        const kept = await keepsTheChange(chatId, `${runtime}: Retry over a working run`);
        assert.ok(kept.extra.mariRunError, `${runtime}: the reply that Retry stopped says so`);
        assert.equal((await words(chatId)).at(-1), "assistant: What would you like next?");
        assert.match(requests.at(-1)!, /mari lorebooks delete/u, `${runtime}: a retry reads what already ran`);
      }

      {
        // Regenerate takes the place of the answer that is still being written.
        const chatId = await begin(await changeThenHang());
        const working = hanging();
        const first = ask(chatId, "Clean up.");
        await working;
        script = [{ say: "A new answer." }];
        const [question] = await rows(chatId);
        await ask(chatId, "Clean up.", {
          existingUserMessageId: question!.id,
          replacement: { replyIds: [], editRevision: null },
        });
        await first;
        assert.deepEqual(await words(chatId), ["user: Clean up.", "assistant: A new answer."]);
      }

      /** Her change, then a call that does not react to Stop until `release`. */
      const changeThenDeaf = async () => {
        const chatId = await begin((await changeThenHang()).slice(0, 1));
        const complete = (mari as any).chatCompleteWorkspace;
        let calls = 0;
        let release = () => {};
        let stopped!: Promise<void>;
        const deaf = new Promise<void>((started) => {
          (mari as any).chatCompleteWorkspace = async (...args: any[]) => {
            if (++calls !== 2) return complete.apply(mari, args);
            const signal = args[2].signal as AbortSignal;
            stopped = new Promise((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }));
            started();
            await new Promise<void>((resolve) => (release = resolve));
            throw new Error("finished late");
          };
        });
        const first = ask(chatId, "Clean up.", { requestId: "first" });
        await deaf;
        (mari as any).chatCompleteWorkspace = complete;
        return { chatId, first, stopped, release };
      };

      {
        // Stop reaches the messages that still wait for the run before them.
        const { chatId, first, stopped, release } = await changeThenDeaf();
        const waiting = [ask(chatId, "And now?"), ask(chatId, "And then?")];
        await stopped;
        await mari.abort();
        release();
        assert.deepEqual(await Promise.all([first, ...waiting]), ["stopped", "stopped", "stopped"]);
        await keepsTheChange(chatId, `${runtime}: Stop while the next messages wait`);
        assert.equal((await words(chatId)).length, 4, `${runtime}: the stopped messages got no answer`);
      }

      {
        // Two messages sent while the first run still saves: each one waits for the run right before it. One that is
        // refused on the way does not hold the next.
        const { chatId, first, release } = await changeThenDeaf();
        script = [{ say: "Yes." }, { say: "Yes." }];
        const busy: boolean[] = [];
        const onUserMessageSaved = () => busy.push(mari.isRunActive());
        const second = ask(chatId, "Did you do it?", { onUserMessageSaved, requestId: "second" });
        const refused = assert.rejects(
          ask(chatId, "Gone.", { existingUserMessageId: "gone", requestId: "refused" }),
          /was not found/u,
        );
        const third = ask(chatId, "And the other one?", { onUserMessageSaved, requestId: "third" });
        const names = ["first", "second", "refused", "third"];
        assert.deepEqual(
          await Promise.all(names.map(isOver)),
          [false, false, false, false],
          `${runtime}: a message that waits for an older run is not over yet`,
        );
        release();
        await Promise.all([first, second, refused, third]);
        assert.deepEqual(
          await Promise.all(names.map(isOver)),
          [true, true, undefined, true],
          `${runtime}: a refused message is not one that she answered`,
        );
        assert.deepEqual(busy, [false, false], `${runtime}: no message comes in above a run that still has to save`);
        await keepsTheChange(chatId, `${runtime}: two messages at once`);
        assert.deepEqual((await words(chatId)).slice(2), [
          "user: Did you do it?",
          "user: And the other one?",
          "assistant: Yes.",
        ]);
      }

      for (const clockWentBack of [false, true]) {
        // The wait has a limit. What is saved after it still stands between its question and the newer message.
        const { chatId, first, release } = await changeThenDeaf();
        if (clockWentBack) {
          const createdAt = new Date(Date.now() + 3_600_000).toISOString();
          await db.update(messageRows).set({ createdAt }).where(eq(messageRows.chatId, chatId));
          await db.update(chatRows).set({ lastMessageAt: createdAt }).where(eq(chatRows.id, chatId));
        }
        Object.assign(mari, { stopWaitMs: 50 });
        script = [{ say: "What would you like next?" }];
        await ask(chatId, "And now?");
        Object.assign(mari, { stopWaitMs: 15_000 });
        release();
        await first;
        const label = `${runtime}: a run that ends after the wait${clockWentBack ? ", and the clock went back" : ""}`;
        await keepsTheChange(chatId, label);
        assert.deepEqual(
          (await words(chatId)).slice(2),
          ["user: And now?", "assistant: What would you like next?"],
          label,
        );
        assert.equal(
          (await chats.getById(chatId))!.lastMessageAt,
          (await chats.listMessages(chatId)).at(-1)!.createdAt,
          `${label}: the chat keeps the time of its newest message`,
        );
      }

      {
        // She takes on a message of another chat while the first one still saves.
        const { chatId, first, release } = await changeThenDeaf();
        const otherChatId = (await chats.create({ name: "Other", mode: "conversation", characterIds: [] }))!.id;
        Object.assign(mari, { stopWaitMs: 50 });
        script = [{ say: "Hello." }];
        await ask(otherChatId, "Something else.", { requestId: "other" });
        Object.assign(mari, { stopWaitMs: 15_000 });
        assert.deepEqual([await isOver("first"), await isOver("other")], [false, true], `${runtime}: one still saves`);
        const renamed = (await chats.update(chatId, { name: "Renamed meanwhile" }))!;
        release();
        await first;
        assert.equal(await isOver("first"), true);
        await keepsTheChange(chatId, `${runtime}: a run that ends after a message in another chat`);
        const saved = (await chats.getById(chatId))!;
        assert.equal(saved.updatedAt, renamed.updatedAt, `${runtime}: an older answer does not undo a newer change`);
        assert.equal(saved.lastMessageAt, (await chats.listMessages(chatId)).at(-1)!.createdAt);
      }

      for (const ending of ["drop", "hang"] as const) {
        // The storage fails while she writes: nothing in the thread tells about it, so the page has to keep its Retry.
        const chatId = await begin([
          { say: "Checking.", call: { name: "read", args: { path: "hello.txt" } } },
          { say: "Half an answer", then: ending },
        ]);
        const { insert, update, transaction } = db;
        const full = () => {
          throw new Error("The disk is full");
        };
        const working = hanging();
        const run = ask(chatId, "Clean up.", {
          requestId: "unsaved",
          onEvent: (event) => {
            if (event.type === "token" && requests.length === 2)
              Object.assign(db, { insert: full, update: full, transaction: full });
          },
        }).finally(() => Object.assign(db, { insert, update, transaction }));
        if (ending === "drop") await assert.rejects(run);
        else {
          await working;
          Object.assign(db, { insert: full, update: full, transaction: full });
          await mari.abort();
          assert.equal(await run, "stopped");
        }
        const [question, ...more] = await rows(chatId);
        assert.deepEqual([question!.extra.mariRunError, more.length], [null, 0], `${runtime}: nothing was saved`);
        assert.equal(
          await isOver("unsaved"),
          undefined,
          `${runtime}, ${ending}: an end that nobody can read is not over`,
        );
      }

      for (const mariPresetId of ["basic", undefined]) {
        const label = `${runtime}, ${mariPresetId ?? "no"} preset`;
        const cutOff = async (reply: Reply) => {
          const chatId = await begin([
            { say: "Checking.", call: { name: "read", args: { path: "hello.txt" } } },
            { ...reply, then: "drop" },
          ]);
          await assert.rejects(ask(chatId, "Check it.", { mariPresetId }));
          const [, saved] = await rows(chatId);
          assert.ok(saved?.extra.mariRunError, `${label}: a dropped answer is a failed one`);
          return { chatId, saved: saved! };
        };
        const report = "Here is the report. All four checks passed.";
        const { chatId, saved } = await cutOff({ say: report });
        assert.equal(saved.content, report, `${label}: the words of the round that failed stay`);
        const shown = events.filter((event) => event.type === "token").map((event) => event.data);
        assert.ok(shown.join("").endsWith(report), `${label}: the open page shows them too`);
        script = [{ say: "Everything is fine." }];
        const [question] = await rows(chatId);
        await ask(chatId, "Check it.", { existingUserMessageId: question!.id, retrySavedMessage: true });
        assert.ok(requests.at(-1)!.includes(report), `${label}: a retry reads them`);

        const claim = "I've deleted the old lorebook and saved the change.";
        const refused = (await cutOff({ say: claim })).saved;
        assert.ok(!refused.content.includes("deleted"), `${label}: a claim that nothing backs is not her answer`);
        assert.ok(
          refused.extra.mariWorkspaceTimeline.some((item: any) => item.type === "blocked_draft"),
          `${label}: it stays a withheld draft`,
        );
        for (const say of ['{"say":"Half a fra', 'The answer is <tool_call>{"name":"bash"']) {
          const content = (await cutOff({ say })).saved.content;
          assert.ok(!/[<{]/u.test(content), `${label}: raw markup is never saved as words (${content})`);
        }
        const fenced = 'Checking now.\n```json\n{"name":"bash","arguments":{"command":"mari lorebooks list"';
        assert.equal((await cutOff({ say: fenced })).saved.content, "Checking now.", `${label}: nor is a command`);
      }

      {
        // The turn a new answer was to replace changed while she wrote it.
        const chatId = await begin([{ say: "First answer." }]);
        await ask(chatId, "Clean up.");
        const [question, answer] = await rows(chatId);
        script = (await changeThenHang()).slice(0, 1).concat({ say: "Done with it.", then: "hang" });
        const working = hanging();
        const again = ask(chatId, "Clean up.", {
          existingUserMessageId: question!.id,
          replacement: { replyIds: [answer!.id], editRevision: null },
        });
        await working;
        await chats.removeMessage(answer!.id);
        await mari.abort();
        await again;
        const kept = await keepsTheChange(chatId, `${runtime}: a turn that changed meanwhile`);
        assert.ok(kept.extra.mariRunError);
      }

      {
        // A part of the turn's record that cannot be built must not take her words, receipts and the error with it.
        const create = { action: "lorebook.create", name: "New book", apply: true };
        const chatId = await begin([
          { say: "Making the book.", call: { name: "app_data", args: create } },
          { say: "The new book is there for you." },
        ]);
        const commands = (mari as any).commands;
        const runCommand = commands.executeWorkspaceCommand;
        commands.executeWorkspaceCommand = async (...args: any[]) => {
          const result = await runCommand.apply(commands, args);
          args[4].push({ status: "created" });
          return result;
        };
        await assert.rejects(ask(chatId, "Make a book."));
        commands.executeWorkspaceCommand = runCommand;
        const [, saved, ...more] = await rows(chatId);
        assert.equal(more.length, 0);
        assert.equal(saved?.content, "The new book is there for you.", `${runtime}: her words`);
        assert.ok(saved!.extra.mariRunError, `${runtime}: the error`);
        assert.equal(saved!.extra.mariWorkspaceActionResults[0].resource.kind, "lorebook", `${runtime}: the receipt`);
        assert.ok(saved!.extra.mariWorkspaceTimeline.some((item: any) => item.type === "tool"));
      }
    }
  } finally {
    await provider.close();
  }

  console.log("Professor Mari error recovery regression passed.");
} finally {
  await closeDB();
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  rmSync(storageDir, { recursive: true, force: true });
  rmSync(workspaceDir, { recursive: true, force: true });
}
