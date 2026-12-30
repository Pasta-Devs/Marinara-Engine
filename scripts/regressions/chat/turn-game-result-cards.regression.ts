/**
 * Conversation turn-game result cards (#10864):
 * - Human finishing move persists a deterministic `role: "system"` result card (`extra.turnGameResult`) and returns it.
 * - Dismissing a finished board via `/resign` clears engine state without creating a duplicate card.
 * - Draw outcomes store `winnerName: null` and keep the full multi-line summary.
 * - Bot finishing moves persist one result card after final dealer announcements and emit `message_saved` over SSE.
 * - Resigning an untouched board right after start cancels quietly; resigning after a move persists a `resigned` card.
 * - `getTurnGameContextBuilder` only injects active (unfinished) games, so finished results live solely in chat history.
 * - `prepareConversationPromptHistory` keeps same-day result cards in chronological order (not hoisted into system prompt)
 *   and deleting the card removes the result from subsequent prompt history.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ChatMessage, ChatOptions } from "../../../packages/server/src/services/llm/base-provider.js";
import type { AnyTurnGameEngine, Seat } from "../../../packages/shared/src/index.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-turn-game-results-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { registerTurnGameEngine, characterDataSchema } = await import("../../../packages/shared/dist/index.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { applyTurnGameMove, getTurnGameContextBuilder, resignTurnGame, startTurnGame } =
  await import("../../../packages/server/src/services/turn-games/turn-game-runner.service.js");
const { runTurnGameBotTurns } =
  await import("../../../packages/server/src/services/turn-games/turn-game-bot-runner.service.js");
const { turnGamesRoutes } = await import("../../../packages/server/src/routes/turn-games.routes.js");
const { prepareConversationPromptHistory, turnGameResultPromptLine } =
  await import("../../../packages/server/src/routes/generate/conversation-history-runtime.js");
const { createGenerationEventSink } = await import("../../../packages/server/src/routes/generate/sse.js");
const { fitMessagesToContext } = await import("../../../packages/server/src/services/llm/base-provider.js");

type TestState = {
  seats: Seat[];
  seatNames: Record<string, string>;
  turnIndex: number;
  status: "active" | "finished";
  winnerSeatId: string | null;
  lastAction: { seatId: string; summary: string } | null;
  pendingAnnouncements: Array<{ type: string; message: string }>;
  dealerCharacterId: string | null;
  moves: string[];
};

type TestMove =
  | { type: "step" }
  | { type: "win" }
  | { type: "draw" }
  | { type: "win_with_announcement" }
  | { type: "win_with_failing_drain" };

function createTestEngine(): AnyTurnGameEngine {
  return {
    gameType: "test-mini-game",
    schemaVersion: 1,
    label: "Test Mini-Game",
    minPlayers: 2,
    maxPlayers: 2,
    hiddenInformation: false,
    silentBotMoves: true,
    defaultConfig: () => ({ dealerCharacterId: null as string | null }),
    normalizeConfig: (raw: unknown) => {
      const dealerCharacterId =
        raw && typeof raw === "object" && typeof (raw as { dealerCharacterId?: unknown }).dealerCharacterId === "string"
          ? (raw as { dealerCharacterId: string }).dealerCharacterId
          : null;
      return { dealerCharacterId };
    },
    setup(config: { dealerCharacterId: string | null }, seats: Seat[]): TestState {
      const seatNames: Record<string, string> = {};
      for (const seat of seats) seatNames[seat.seatId] = seat.displayName;
      return {
        seats,
        seatNames,
        turnIndex: 0,
        status: "active",
        winnerSeatId: null,
        lastAction: null,
        pendingAnnouncements: [],
        dealerCharacterId: config.dealerCharacterId,
        moves: [],
      };
    },
    currentSeat(state: TestState) {
      return state.status === "finished" ? null : (state.seats[state.turnIndex]?.seatId ?? null);
    },
    legalMoves(state: TestState, seatId: string): TestMove[] {
      if (state.status === "finished" || state.seats[state.turnIndex]?.seatId !== seatId) return [];
      return [
        { type: "step" },
        { type: "win" },
        { type: "draw" },
        { type: "win_with_announcement" },
        { type: "win_with_failing_drain" },
      ];
    },
    applyMove(state: TestState, seatId: string, move: TestMove) {
      if (state.status === "finished") return { ok: false as const, error: "Game is over", legalMoves: [] };
      const current = state.seats[state.turnIndex]?.seatId;
      if (current !== seatId) return { ok: false as const, error: "Not your turn", legalMoves: [] };
      const next: TestState = {
        ...state,
        moves: [...state.moves, `${state.seatNames[seatId]}:${move.type}`],
        lastAction: { seatId, summary: move.type },
        pendingAnnouncements: [...state.pendingAnnouncements],
      };
      if (move.type === "win" || move.type === "win_with_announcement" || move.type === "win_with_failing_drain") {
        next.status = "finished";
        next.winnerSeatId = seatId;
        if (move.type === "win_with_announcement") {
          next.pendingAnnouncements.push({
            type: "game_over",
            message: `${state.seatNames[seatId]} took the final trick.`,
          });
        } else if (move.type === "win_with_failing_drain") {
          next.pendingAnnouncements.push({ type: "throw_on_drain", message: "boom" });
        }
      } else if (move.type === "draw") {
        next.status = "finished";
        next.winnerSeatId = null;
      } else {
        next.turnIndex = (state.turnIndex + 1) % state.seats.length;
      }
      return {
        ok: true as const,
        state: next,
        events: [{ type: move.type, seatId, message: `${state.seatNames[seatId]} played ${move.type}.` }],
      };
    },
    isTerminal(state: TestState) {
      return state.status === "finished"
        ? { done: true, ...(state.winnerSeatId ? { winnerSeatId: state.winnerSeatId } : {}) }
        : { done: false };
    },
    describeForModel(state: TestState, seatId: string) {
      return {
        boardSummary: `Mini-Game turn for ${state.seatNames[seatId]}`,
        legalMoves: [{ type: "win" }],
        instructions: "Pick a move.",
      };
    },
    publicView(state: TestState) {
      return { status: state.status, moves: state.moves, winnerSeatId: state.winnerSeatId };
    },
    spectatorSummary(state: TestState) {
      const p1 = state.seats[0]?.displayName ?? "P1";
      const p2 = state.seats[1]?.displayName ?? "P2";
      if (state.status === "finished") {
        if (state.winnerSeatId) {
          const winner = state.seatNames[state.winnerSeatId] ?? state.winnerSeatId;
          return `The mini-game finished — ${winner} won.\nMoves: ${state.moves.join(", ")}`;
        }
        return `The mini-game between ${p1} and ${p2} ended in a draw.\n X | O | X\n-----------\n O | X | O`;
      }
      return `Mini-game in progress: ${p1} vs ${p2} (${state.moves.length} moves played).`;
    },
    participantSummary(state: TestState, seatId: string) {
      return `${this.spectatorSummary(state)}\nYou are ${state.seatNames[seatId] ?? seatId}.`;
    },
    pickFallbackMove(): TestMove {
      return { type: "win" };
    },
    toolManifests() {
      return [
        {
          name: "mini_move",
          description: `Play a move. ${"Only a move on your own turn counts. ".repeat(40)}`,
          parameters: { type: "object", properties: { type: { type: "string" } }, required: ["type"] },
        },
      ];
    },
    parseToolCall(name: string, args: Record<string, unknown>): TestMove | null {
      if (name !== "mini_move") return null;
      const t = args.type;
      if (
        t === "step" ||
        t === "win" ||
        t === "draw" ||
        t === "win_with_announcement" ||
        t === "win_with_failing_drain"
      ) {
        return { type: t };
      }
      return null;
    },
    announcerCharacterId(state: TestState) {
      return state.dealerCharacterId;
    },
    drainAnnouncements(state: TestState) {
      if (state.pendingAnnouncements.length === 0) return null;
      if (state.pendingAnnouncements.some((a) => a.type === "throw_on_drain")) {
        throw new Error("simulated announcement drain failure");
      }
      return {
        state: { ...state, pendingAnnouncements: [] },
        announcements: state.pendingAnnouncements,
      };
    },
  } as unknown as AnyTurnGameEngine;
}

const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const unregister = registerTurnGameEngine(createTestEngine());

const hope = await characters.create(characterDataSchema.parse({ name: "Hope" }));
const fel = await characters.createPersona({ persona: { name: "Fel", description: "Player persona" } });

async function createConvoChat(name: string) {
  return chats.create({
    name,
    mode: "conversation",
    characterIds: [hope.id],
    personaId: fel.id,
  });
}

function parseExtra(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") return JSON.parse(raw) as Record<string, unknown>;
  return raw as Record<string, unknown>;
}

const cases: RegressionCase[] = [
  {
    name: "human winning move persists a finished result card and post-finish resign does not duplicate it",
    run: async () => {
      const chat = await createConvoChat("human-win");
      const started = await startTurnGame(db, chat.id, { gameType: "test-mini-game", humanFirst: true });
      assert.equal(started.ok, true);

      // Active game still supplies ephemeral depth-0 context before finish.
      const activeBuilder = await getTurnGameContextBuilder(db, chat.id);
      assert.ok(activeBuilder, "active game provides live board context");
      assert.match(activeBuilder!(hope.id) ?? "", /in progress/);

      const app = Fastify();
      app.decorate("db", db);
      await app.register(turnGamesRoutes, { prefix: "/api/turn-games" });
      try {
        const moveRes = await app.inject({
          method: "POST",
          url: `/api/turn-games/${chat.id}/move`,
          payload: { move: { type: "win" } },
        });
        assert.equal(moveRes.statusCode, 200);
        const body = moveRes.json() as { finished?: boolean; resultMessage?: { id?: string; content?: string } };
        assert.equal(body.finished, true);
        assert.ok(body.resultMessage?.id, "move response includes the saved result message");

        // Finished games are no longer double-injected via ephemeral depth-0 context.
        const finishedBuilder = await getTurnGameContextBuilder(db, chat.id);
        assert.equal(finishedBuilder, null, "finished game does not double-inject via depth-0 context");

        // Dismissing the finished board ("Continue chat" / Close) clears state silently with no second card.
        const resignRes = await app.inject({
          method: "POST",
          url: `/api/turn-games/${chat.id}/resign`,
          payload: {},
        });
        assert.equal(resignRes.statusCode, 200);
        assert.equal((resignRes.json() as { resultMessage?: unknown }).resultMessage, undefined);

        const messages = await chats.listMessages(chat.id);
        assert.equal(messages.length, 1, "exactly one result card persisted");
        assert.equal(messages[0]!.role, "system");
        assert.equal(messages[0]!.characterId, null);
        assert.match(messages[0]!.content, /Fel won/);
        const extra = parseExtra(messages[0]!.extra);
        assert.deepEqual(extra.turnGameResult, {
          gameType: "test-mini-game",
          gameLabel: "Test Mini-Game",
          status: "finished",
          winnerName: "Fel",
          resignedBy: null,
        });
      } finally {
        await app.close();
      }
    },
  },
  {
    name: "draw finish stores null winnerName and keeps the multi-line board summary",
    run: async () => {
      const chat = await createConvoChat("human-draw");
      await startTurnGame(db, chat.id, { gameType: "test-mini-game", humanFirst: true });
      const outcome = await applyTurnGameMove(db, chat.id, { type: "draw" });
      assert.equal(outcome.ok, true);
      assert.equal(outcome.finished, true);
      assert.ok(outcome.resultMessage, "draw returns resultMessage");

      const messages = await chats.listMessages(chat.id);
      assert.equal(messages.length, 1);
      assert.match(messages[0]!.content, /ended in a draw\.\n X \| O \| X/);
      const extra = parseExtra(messages[0]!.extra);
      assert.deepEqual(extra.turnGameResult, {
        gameType: "test-mini-game",
        gameLabel: "Test Mini-Game",
        status: "finished",
        winnerName: null,
        resignedBy: null,
      });
    },
  },
  {
    name: "bot finishing move persists one card after dealer announcements and emits message_saved",
    run: async () => {
      const chat = await createConvoChat("bot-win");
      await startTurnGame(db, chat.id, {
        gameType: "test-mini-game",
        humanFirst: true,
        config: { dealerCharacterId: hope.id },
      });
      // Human plays a non-finishing move so it becomes Hope's turn.
      const stepOutcome = await applyTurnGameMove(db, chat.id, { type: "step" });
      assert.equal(stepOutcome.ok, true);
      assert.equal(stepOutcome.finished, false);

      const events: Array<{ type?: unknown; data?: unknown }> = [];
      const sink = createGenerationEventSink({
        onEvent: (event) => events.push(event),
        onFinish: () => {},
      });
      const fakeProvider = {
        chatComplete: async (_messages: unknown, opts?: { tools?: unknown[] }) => {
          if (opts?.tools?.length) {
            return {
              content: "",
              toolCalls: [
                {
                  id: "call-1",
                  type: "function",
                  function: { name: "mini_move", arguments: JSON.stringify({ type: "win_with_announcement" }) },
                },
              ],
            };
          }
          return { content: "Dealer: Hope takes the final trick!", toolCalls: [] };
        },
      };

      await runTurnGameBotTurns({
        db,
        chatId: chat.id,
        reply: sink,
        provider: fakeProvider as never,
        model: "fake-model",
      });

      const messages = await chats.listMessages(chat.id);
      assert.equal(messages.length, 2, "dealer announcement then result card");
      assert.equal(messages[0]!.role, "assistant");
      assert.match(messages[0]!.content, /Hope takes the final trick/);
      assert.equal(messages[1]!.role, "system");
      const extra = parseExtra(messages[1]!.extra);
      assert.deepEqual(extra.turnGameResult, {
        gameType: "test-mini-game",
        gameLabel: "Test Mini-Game",
        status: "finished",
        winnerName: "Hope",
        resignedBy: null,
      });

      const savedEvents = events.filter((e) => e.type === "message_saved");
      assert.equal(savedEvents.length, 2, "both dealer announcement and result card streamed via message_saved");
      assert.equal((savedEvents[1]!.data as { id?: string }).id, messages[1]!.id);

      // Running the bot runner again after finish (e.g. a stray post-finish drain) must not add a second card.
      await runTurnGameBotTurns({
        db,
        chatId: chat.id,
        reply: sink,
        provider: fakeProvider as never,
        model: "fake-model",
      });
      assert.equal((await chats.listMessages(chat.id)).length, 2, "no duplicate result card on post-finish re-run");
    },
  },
  {
    name: "untouched cancel creates no card, while mid-game resign persists a resigned card",
    run: async () => {
      // Untouched cancel
      const cancelChat = await createConvoChat("untouched-cancel");
      await startTurnGame(db, cancelChat.id, { gameType: "test-mini-game", humanFirst: true });
      const cancelled = await resignTurnGame(db, cancelChat.id);
      assert.equal(cancelled.resultMessage, null, "cancelling before any move emits no card");
      assert.equal((await chats.listMessages(cancelChat.id)).length, 0);

      // Mid-game resign after at least one move
      const resignChat = await createConvoChat("mid-game-resign");
      await startTurnGame(db, resignChat.id, { gameType: "test-mini-game", humanFirst: true });
      await applyTurnGameMove(db, resignChat.id, { type: "step" });
      const resigned = await resignTurnGame(db, resignChat.id);
      assert.ok(resigned.resultMessage, "resigning after a move returns a resultMessage");

      const messages = await chats.listMessages(resignChat.id);
      assert.equal(messages.length, 1);
      assert.equal(messages[0]!.role, "system");
      assert.match(messages[0]!.content, /^Fel resigned from Test Mini-Game\.\nMini-game in progress/);
      const extra = parseExtra(messages[0]!.extra);
      assert.deepEqual(extra.turnGameResult, {
        gameType: "test-mini-game",
        gameLabel: "Test Mini-Game",
        status: "resigned",
        winnerName: null,
        resignedBy: "Fel",
      });
    },
  },
  {
    name: "result card stays chronological in Conversation prompt history and deleting it removes it from context",
    run: async () => {
      const chat = await createConvoChat("prompt-history");
      const now = new Date("2026-12-15T23:32:00Z");
      const m1 = await chats.createMessage({
        chatId: chat.id,
        role: "assistant",
        characterId: hope.id,
        content: "tic tac toe. you're going down. [tic_tac_toe]",
      });
      await startTurnGame(db, chat.id, { gameType: "test-mini-game", humanFirst: true });
      await applyTurnGameMove(db, chat.id, { type: "draw" });
      // Dismiss the finished board, matching what clicking "Continue chat" does.
      await resignTurnGame(db, chat.id);
      const m3 = await chats.createMessage({
        chatId: chat.id,
        role: "user",
        characterId: null,
        content: "damn, a draw",
      });

      const allMessages = await chats.listMessages(chat.id);
      assert.equal(allMessages.length, 3);
      const resultRow = allMessages[1]!;
      assert.match(turnGameResultPromptLine(resultRow) ?? "", /^\(Chat game result — Test Mini-Game\)\nThe mini-game/);

      const stamped = allMessages.map((msg, idx) => ({
        ...msg,
        createdAt: new Date(now.getTime() - (2 - idx) * 60_000).toISOString(),
      }));
      const systemRow = { role: "system", content: "System instructions." };
      const prepared = await prepareConversationPromptHistory({
        finalMessages: [
          { role: "system", content: "System instructions." },
          ...stamped.map((msg) => ({ role: msg.role as "system" | "user" | "assistant", content: msg.content })),
        ],
        chatMessages: [systemRow, ...stamped],
        scopedMessages: stamped,
        chatMeta: {},
        chatId: chat.id,
        chats: { patchMetadata: async () => {} },
        chars: { getById: async () => null },
        characterIds: [hope.id],
        allCharacterIds: [hope.id],
        convoCharInfo: [{ name: "Hope" }],
        convoCharNames: ["Hope"],
        personaName: "Fel",
        nowInstant: now,
        promptTimeZone: "UTC",
        wrapFormat: "markdown",
        connection: { provider: "openai", apiKey: "unused", model: "unused" },
        connectionId: "conn-1",
        baseUrl: "http://127.0.0.1:1",
      });

      // System prompt stays first; history stays strictly in chronological order: Hope -> game result -> Fel.
      assert.equal(prepared.finalMessages.length, 4);
      assert.equal(prepared.finalMessages[0]!.role, "system");
      assert.equal(prepared.finalMessages[1]!.role, "assistant");
      assert.match(prepared.finalMessages[1]!.content, /Hope: tic tac toe/);
      assert.equal(prepared.finalMessages[2]!.role, "user");
      assert.match(prepared.finalMessages[2]!.content, /\(Chat game result — Test Mini-Game\)/);
      assert.doesNotMatch(
        prepared.finalMessages[2]!.content,
        /Fel: \(Chat game result/,
        "must not prefix persona name",
      );
      assert.equal(prepared.finalMessages[3]!.role, "user");
      assert.match(prepared.finalMessages[3]!.content, /Fel: damn, a draw/);

      // Deleting the card deletes the message row from chat history and removes it from future prompts.
      await chats.removeMessage(resultRow.id);
      const afterDelete = await chats.listMessages(chat.id);
      assert.deepEqual(
        afterDelete.map((m) => m.id),
        [m1!.id, m3!.id],
      );
      const stampedAfterDelete = afterDelete.map((msg, idx) => ({
        ...msg,
        createdAt: new Date(now.getTime() - (1 - idx) * 60_000).toISOString(),
      }));
      const preparedAfterDelete = await prepareConversationPromptHistory({
        finalMessages: [
          { role: "system", content: "System instructions." },
          ...stampedAfterDelete.map((msg) => ({
            role: msg.role as "system" | "user" | "assistant",
            content: msg.content,
          })),
        ],
        chatMessages: [systemRow, ...stampedAfterDelete],
        scopedMessages: stampedAfterDelete,
        chatMeta: {},
        chatId: chat.id,
        chats: { patchMetadata: async () => {} },
        chars: { getById: async () => null },
        characterIds: [hope.id],
        allCharacterIds: [hope.id],
        convoCharInfo: [{ name: "Hope" }],
        convoCharNames: ["Hope"],
        personaName: "Fel",
        nowInstant: now,
        promptTimeZone: "UTC",
        wrapFormat: "markdown",
        connection: { provider: "openai", apiKey: "unused", model: "unused" },
        connectionId: "conn-1",
        baseUrl: "http://127.0.0.1:1",
      });
      assert.equal(preparedAfterDelete.finalMessages.length, 3);
      assert.ok(
        preparedAfterDelete.finalMessages.every((m) => !m.content.includes("Chat game result")),
        "deleted card no longer appears in prompt history",
      );
    },
  },
  {
    name: "concurrent resign requests record at most one card and a failing announcement drain does not drop a bot finish",
    run: async () => {
      // Concurrent resign calls on the same chat must serialize and save only one resigned card.
      const raceChat = await createConvoChat("concurrent-resign");
      await startTurnGame(db, raceChat.id, { gameType: "test-mini-game", humanFirst: true });
      await applyTurnGameMove(db, raceChat.id, { type: "step" });
      const [first, second] = await Promise.all([resignTurnGame(db, raceChat.id), resignTurnGame(db, raceChat.id)]);
      const savedCount = [first.resultMessage, second.resultMessage].filter(Boolean).length;
      assert.equal(savedCount, 1, "only one overlapping resign returns a saved resultMessage");
      assert.equal((await chats.listMessages(raceChat.id)).length, 1, "only one resigned card persisted");

      // A throwing final announcement drain must still persist and stream the bot-finished result card.
      const drainChat = await createConvoChat("failing-drain");
      await startTurnGame(db, drainChat.id, {
        gameType: "test-mini-game",
        humanFirst: true,
        config: { dealerCharacterId: hope.id },
      });
      await applyTurnGameMove(db, drainChat.id, { type: "step" });
      const events: Array<{ type?: unknown; data?: unknown }> = [];
      const sink = createGenerationEventSink({
        onEvent: (event) => events.push(event),
        onFinish: () => {},
      });
      const fakeProvider = {
        chatComplete: async () => ({
          content: "",
          toolCalls: [
            {
              id: "call-drain",
              type: "function",
              function: { name: "mini_move", arguments: JSON.stringify({ type: "win_with_failing_drain" }) },
            },
          ],
        }),
      };
      await runTurnGameBotTurns({
        db,
        chatId: drainChat.id,
        reply: sink,
        provider: fakeProvider as never,
        model: "fake-model",
      });
      const drainMessages = await chats.listMessages(drainChat.id);
      assert.equal(drainMessages.length, 1, "bot result card persisted even when announcement drain threw");
      assert.equal(drainMessages[0]!.role, "system");
      assert.equal(events.filter((e) => e.type === "message_saved").length, 1);
    },
  },
  {
    name: "a bot reads its whole card and the whole table talk, and keeps its rules on a small window",
    run: async () => {
      const longCard = `${"Wren counts cards and hums. ".repeat(120)}CARD-END`;
      const line = "You are going to lose this round. ";
      for (const { maxContextValue, card, talk, whole } of [
        { maxContextValue: null, card: longCard, talk: `${line.repeat(30)}TALK-END`, whole: true },
        // The talk takes more than half of the window, and the whole prompt still fits it.
        { maxContextValue: 8192, card: "Wren hums. CARD-END", talk: `${line.repeat(530)}TALK-END`, whole: true },
        { maxContextValue: 2048, card: longCard, talk: `${line.repeat(30)}TALK-END`, whole: false },
      ]) {
        const wren = await characters.create(characterDataSchema.parse({ name: "Wren", description: card }));
        const chat = await chats.create({
          name: "wordy-bot",
          mode: "conversation",
          characterIds: [wren.id],
          personaId: fel.id,
        });
        await chats.createMessage({ chatId: chat.id, role: "user", characterId: null, content: talk });
        await startTurnGame(db, chat.id, { gameType: "test-mini-game", humanFirst: true });
        await applyTurnGameMove(db, chat.id, { type: "step" });
        const prompts: Array<{ messages: ChatMessage[]; options: ChatOptions }> = [];
        await runTurnGameBotTurns({
          db,
          chatId: chat.id,
          reply: createGenerationEventSink({ onEvent: () => {}, onFinish: () => {} }),
          provider: {
            maxContextValue,
            chatComplete: async (messages: ChatMessage[], options: ChatOptions) => {
              prompts.push({ messages, options });
              return { content: "", toolCalls: [] };
            },
          } as never,
          model: "fake-model",
        });
        const { messages, options } = prompts[0]!;
        assert.ok(options.tools?.length, "the move is asked for with its tools");
        const sent = fitMessagesToContext(messages, options, maxContextValue ?? undefined);
        assert.equal(sent.trimmed, false, "with the tools counted, the provider has nothing left to cut");
        const [rules, board, table, ask] = messages.map((message) => message.content);
        assert.match(rules!, /^You are Wren\.\nAbout you: Wren /);
        assert.match(rules!, /your spoken reaction is handled separately\.$/, "the rules stay complete");
        assert.match(board!, /Pick a move\.$/);
        assert.match(table!, /TALK-END$/);
        assert.match(ask!, /Make your move now/);
        if (whole) {
          assert.ok(rules!.includes(card), "the whole card");
          assert.equal(table, `Recent table talk:\nYou: ${talk}`, "the whole message");
        } else {
          assert.ok(!rules!.includes("CARD-END"), "the card gives way");
        }
      }
    },
  },
];

try {
  await runNamedCases(cases);
} finally {
  unregister();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
