// Character Exchanges that start on their own (#10835). Pins: an opener is due after the chat has been quiet for a
// character's check-in threshold (slower for each exchange since the user wrote, and not while the user plays a
// followed Roleplay); only after the user's first message; the two caps and the per-exchange reply cap; exchange
// intents stay out of check-in intents and drop the persona status line; the real /autonomous/check and
// /autonomous/exchange routes start nothing with Autonomous Messages off (#10936) and still start chats with both on;
// the chain after the user's own message (#10936: no quiet wait, no daily limit, Individual only, reply cap); and the
// storage resets (opening the chat, writing in it).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-character-exchanges-"));
const fileStorageDir = join(dataDir, "file-storage");
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = fileStorageDir;
process.env.MARINARA_FILE_STORAGE_DIR = fileStorageDir;
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";

let app: {
  ready(): Promise<unknown>;
  close(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<{ statusCode: number; json(): unknown }>;
} | null = null;

try {
  const autonomy = await import("../../../packages/server/src/services/conversation/autonomous.service.js");
  const intents = await import("../../../packages/server/src/services/conversation/intent.service.js");
  const { buildConversationCurrentContextBlock } =
    await import("../../../packages/server/src/routes/generate/conversation-context-block.js");
  const { CHAT_PRESET_EXCLUDED_METADATA_KEYS } = await import("../../../packages/shared/src/types/chat-preset.js");

  const HOUR = 60 * 60 * 1000;
  const schedule = (talkativeness = 50, inactivityThresholdMinutes = 60) => ({
    weekStart: "2026-12-14",
    days: {},
    inactivityThresholdMinutes,
    talkativeness,
  });
  const seed = (chatId: string, userAgoMs: number, assistantAgoMs: number) => {
    const now = Date.now();
    autonomy.initializeActivityFromMessages(chatId, [
      { role: "user", createdAt: new Date(now - userAgoMs).toISOString() },
      { role: "assistant", createdAt: new Date(now - assistantAgoMs).toISOString() },
    ]);
  };

  // ── When an opener is due ──
  {
    seed("due", 10 * HOUR, 10 * HOUR - 1000);
    const due = autonomy.checkExchangeOpener("due", { a: schedule(), b: schedule() });
    assert.equal(due.shouldTrigger, true, "ten quiet hours pass a one-hour threshold");
    assert.equal(due.reason, "character_exchange");
    assert.deepEqual([...due.characterIds].sort(), ["a", "b"], "every due character is ordered, opener first");

    // Someone to talk to: one other character must be around, but need not be due.
    seed("alone", 10 * HOUR, 10 * HOUR - 1000);
    const dnd = { status: "dnd" as const, createdAt: new Date().toISOString() };
    assert.equal(
      autonomy.checkExchangeOpener("alone", { a: schedule(), b: schedule() }, { statusOverrides: { b: dnd } })
        .shouldTrigger,
      false,
      "an opener with nobody else around stays quiet",
    );
    const notDue = autonomy.checkExchangeOpener("alone", {
      a: schedule(),
      b: { ...schedule(), inactivityThresholdMinutes: 100 * 60 },
    });
    assert.deepEqual(notDue.characterIds, ["a"], "an available character who isn't due still counts as company");

    seed("recent", 10 * HOUR, 30 * 60 * 1000);
    assert.equal(
      autonomy.checkExchangeOpener("recent", { a: schedule(), b: schedule() }).shouldTrigger,
      false,
      "any message in the last threshold, the characters' own included, holds it back",
    );

    seed("slow", 10 * HOUR, 2 * HOUR);
    assert.equal(
      autonomy.checkExchangeOpener("slow", { a: schedule(), b: schedule() }, { exchangesSinceUserMessage: 2 })
        .shouldTrigger,
      false,
      "after two unanswered exchanges the wait is three thresholds",
    );
    seed("slow-due", 10 * HOUR, 4 * HOUR);
    assert.equal(
      autonomy.checkExchangeOpener("slow-due", { a: schedule(), b: schedule() }, { exchangesSinceUserMessage: 2 })
        .shouldTrigger,
      true,
    );

    seed("never", 10 * HOUR, 10 * HOUR);
    const never = autonomy.checkExchangeOpener("never", { a: schedule(50, 0), b: schedule(0, 60) });
    assert.equal(never.shouldTrigger, false, "threshold 0 means never, and Talkativeness 0 never opens");

    autonomy.initializeActivityFromMessages("fresh", [
      { role: "assistant", createdAt: new Date(Date.now() - 10 * HOUR).toISOString() },
    ]);
    assert.equal(
      autonomy.checkExchangeOpener("fresh", { a: schedule(), b: schedule() }).shouldTrigger,
      false,
      "a chat the user never wrote in stays quiet",
    );

    seed("following", 10 * HOUR, 10 * HOUR);
    autonomy.setFollowedChatUserContact("following", Date.now() - 5 * 60 * 1000);
    assert.equal(
      autonomy.checkExchangeOpener("following", { a: schedule(), b: schedule() }).shouldTrigger,
      false,
      "a turn in the followed Roleplay five minutes ago holds openers back (#10811)",
    );

    seed("weighted", 10 * HOUR, 10 * HOUR);
    const pick = (roll: number) =>
      autonomy.checkExchangeOpener("weighted", { quiet: schedule(10), chatty: schedule(90) }, { random: () => roll })
        .characterIds[0];
    assert.equal(pick(0.05), "quiet", "the low end of the roll lands on the first character's share");
    assert.equal(pick(0.5), "chatty", "Talkativeness 90 takes nine tenths of the roll");
  }

  // ── Caps ──
  {
    assert.equal(autonomy.exchangeRunsCapped({}), false);
    assert.equal(
      autonomy.exchangeRunsCapped({ autonomousExchangeRunsUnseen: 1, autonomousExchangeRunsSinceUserMessage: 5 }),
      false,
    );
    assert.equal(autonomy.exchangeRunsCapped({ autonomousExchangeRunsUnseen: autonomy.EXCHANGE_UNSEEN_CAP }), true);
    assert.equal(
      autonomy.exchangeRunsCapped({ autonomousExchangeRunsSinceUserMessage: autonomy.EXCHANGE_SINCE_USER_MESSAGE_CAP }),
      true,
    );
    assert.deepEqual(autonomy.buildExchangeOpenerPatch({ autonomousExchangeRunsUnseen: 1 }), {
      autonomousExchangeRunsUnseen: 2,
      autonomousExchangeRunsSinceUserMessage: 1,
    });
    for (const key of ["autonomousExchangeRunsUnseen", "autonomousExchangeRunsSinceUserMessage"]) {
      assert.ok(CHAT_PRESET_EXCLUDED_METADATA_KEYS.includes(key as never), `${key} stays out of chat presets`);
    }

    seed("replies", 10 * HOUR, 10 * HOUR);
    const reply = () => autonomy.checkCharacterExchange("replies", "a", { b: schedule(100) });
    assert.equal(reply().shouldTrigger, true, "Talkativeness 100 always answers");
    autonomy.recordAutonomousExchangeTurn("replies", false);
    for (let i = 0; i < autonomy.EXCHANGE_MAX_REPLIES; i++) autonomy.recordAutonomousExchangeTurn("replies", true);
    assert.equal(reply().reason, "exchange_cap", "an exchange stops after its reply cap");
    autonomy.recordAutonomousExchangeTurn("replies", false);
    assert.equal(reply().shouldTrigger, true, "the next opener or check-in starts a new exchange");
    for (let i = 0; i < autonomy.EXCHANGE_MAX_REPLIES; i++) autonomy.recordAutonomousExchangeTurn("replies", true);
    autonomy.recordUserActivity("replies", { occurredAt: Date.now() - HOUR });
    assert.equal(reply().shouldTrigger, true, "a user message starts over too");
  }

  // ── Who answers is weighted by Talkativeness (#10936) ──
  {
    seed("weighted-pick", 10 * HOUR, 10 * HOUR);
    const pick = (rolls: number[]) => {
      let i = 0;
      return autonomy.checkCharacterExchange(
        "weighted-pick",
        "a",
        { quiet: schedule(10), chatty: schedule(90), mute: schedule(0) },
        {},
        new Date(),
        new Date(),
        { random: () => rolls[i++ % rolls.length]! },
      );
    };
    assert.deepEqual(pick([0.5, 0.5, 0]).characterIds, ["chatty", "quiet"], "same draw: the chattier one goes first");
    assert.deepEqual(
      pick([0.001, 0.999, 0]).characterIds,
      ["quiet", "chatty"],
      "a quiet character can still win the draw",
    );
    assert.equal(pick([0.5, 0.5, 0.95]).shouldTrigger, false, "the picked character rolls against its Talkativeness");
  }

  // ── The chain after the user's own message (#10936) ──
  {
    seed("after-user", 1000, 500);
    const answer = (afterUserMessage: boolean) =>
      autonomy.checkCharacterExchange("after-user", "a", { b: schedule(50) }, {}, new Date(), new Date(), {
        afterUserMessage,
        random: () => 0,
      });
    assert.equal(answer(false).shouldTrigger, false, "after a check-in, the user's message a second ago holds it back");
    const afterUser = answer(true);
    assert.equal(afterUser.shouldTrigger, true, "after the user's own message, no quiet wait first");
    assert.deepEqual(afterUser.characterIds, ["b"], "never the character who just spoke");
    const unlucky = () =>
      autonomy.checkCharacterExchange("after-user", "a", { b: schedule(50) }, {}, new Date(), new Date(), {
        afterUserMessage: true,
        random: () => 0.99,
      }).shouldTrigger;
    assert.equal(unlucky(), true, "the first reply after the user's message always comes");
    autonomy.recordAutonomousExchangeTurn("after-user", true);
    assert.equal(unlucky(), false, "later replies roll against Talkativeness");
    autonomy.recordUserActivity("after-user", { occurredAt: Date.now() });
    assert.equal(unlucky(), true, "the next message of the user gets its sure reply again");
    for (let i = 0; i < autonomy.EXCHANGE_MAX_REPLIES; i++) autonomy.recordAutonomousExchangeTurn("after-user", true);
    assert.equal(answer(true).reason, "exchange_cap", "three replies per message of the user");

    assert.equal(intents.isExchangeIntent("exchange_after_user"), true, "an exchange turn, not a check-in");
    assert.equal(intents.isMessageIntent("exchange_after_user"), false);
    assert.equal(intents.isExchangeReplyIntent("exchange_after_user"), true, "counts toward the reply cap");
    assert.equal(intents.isExchangeReplyIntent("exchange_opener"), false);
    assert.match(intents.getExchangeIntentHint("exchange_after_user"), /not with the user/);
  }

  // ── Exchanges alone don't make a chat a background candidate (#10936) ──
  {
    const { isBackgroundAutonomousCandidate } =
      await import("../../../packages/server/src/services/conversation/autonomous-candidates.js");
    const candidate = (metadata: Record<string, unknown>) =>
      isBackgroundAutonomousCandidate({ mode: "conversation", metadata: JSON.stringify(metadata) });
    assert.equal(
      candidate({ characterExchanges: true }),
      false,
      "with Autonomous Messages off, Character Exchanges never start a chat on their own",
    );
    assert.equal(candidate({ characterExchanges: true, autonomousMessages: true }), true);
    assert.equal(candidate({}), false);
  }

  // ── Intents and the prompt ──
  {
    assert.equal(intents.isExchangeIntent("exchange_opener"), true);
    assert.equal(intents.isMessageIntent("exchange_opener"), false, "exchange intents are not check-in intents");
    const block = (autonomousIntentKey: string) =>
      buildConversationCurrentContextBlock({
        nowInstant: new Date("2026-12-14T12:00:00.000Z"),
        promptTimeZone: "UTC",
        convoCharInfo: [],
        finalMessages: [{ role: "assistant", content: "Hey." }],
        personaName: "Ylli",
        userStatus: "idle",
        autonomousIntentKey,
        wrapFormat: "xml",
      });
    const opener = block("exchange_opener");
    assert.doesNotMatch(opener, /Ylli's status/, "an exchange leaves out the persona's status");
    assert.match(opener, /What prompted this message: .*not with the user/);
    assert.doesNotMatch(opener, /quiet|away/i, "nothing about the user being quiet or away");
    assert.match(block("exchange_reply"), /Another character just wrote/);
    assert.match(block("check_in"), /Ylli's status: idle/, "check-ins keep it");
  }

  // ── The real route and the storage resets ──
  {
    const writeShard = (table: string, key: string, rows: unknown[]) => {
      const dir = join(fileStorageDir, "tables", table);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${key}.json`), JSON.stringify(rows));
    };
    const group = (id: string, metadata: Record<string, unknown>) => ({
      id,
      name: id,
      mode: "conversation",
      characterIds: JSON.stringify(["char-a", "char-b"]),
      metadata: JSON.stringify(metadata),
      createdAt: "2026-08-28T10:00:00.000Z",
      lastMessageAt: "2026-08-28T10:00:02.000Z",
    });
    const chatsToSeed: Record<string, Record<string, unknown>> = {
      "group-exchanges": { characterExchanges: true },
      "group-both": { characterExchanges: true, autonomousMessages: true },
      // Autonomous Messages off and the day's limit spent: the chain after your message needs neither.
      "group-individual": {
        characterExchanges: true,
        groupChatMode: "individual",
        autonomousDailyCapOverride: 1,
        autonomousDailyBudget: {
          date: autonomy.getAutonomousDailyBudget({}).date,
          counts: { "char-a": 1, "char-b": 1 },
        },
      },
      "group-individual-off": { groupChatMode: "individual" },
      "group-capped": { characterExchanges: true, autonomousMessages: true, autonomousExchangeRunsUnseen: 2 },
      "group-off": {},
    };
    for (const [id, metadata] of Object.entries(chatsToSeed)) {
      writeShard("chats", id, [group(id, metadata)]);
      writeShard("messages", id, [
        { id: `${id}-u`, chatId: id, role: "user", content: "Hi", createdAt: "2026-08-28T10:00:01.000Z" },
        {
          id: `${id}-a`,
          chatId: id,
          role: "assistant",
          characterId: "char-a",
          content: "Hey",
          createdAt: "2026-08-28T10:00:02.000Z",
        },
      ]);
    }

    const { buildApp } = await import("../../../packages/server/src/app.js");
    app = (await buildApp()) as unknown as NonNullable<typeof app>;
    await app.ready();
    const check = async (chatId: string) => {
      const response = await app!.inject({
        method: "POST",
        url: "/api/conversation/autonomous/check",
        payload: { chatId, userStatus: "active", source: "background" },
      });
      assert.equal(response.statusCode, 200);
      return response.json() as { shouldTrigger: boolean; reason: string; autonomousIntentKey?: string };
    };

    const exchangesOnly = await check("group-exchanges");
    assert.equal(exchangesOnly.shouldTrigger, false, "with Autonomous Messages off, Character Exchanges don't start");
    assert.equal(exchangesOnly.reason, "disabled");
    const exchangeReply = await app!.inject({
      method: "POST",
      url: "/api/conversation/autonomous/exchange",
      payload: { chatId: "group-exchanges", lastSpeakerCharId: "char-a" },
    });
    assert.equal(
      (exchangeReply.json() as { reason: string }).reason,
      "disabled",
      "no reply chain after an autonomous message once Autonomous Messages is off",
    );
    const afterUser = async (chatId: string) => {
      const response = await app!.inject({
        method: "POST",
        url: "/api/conversation/autonomous/exchange",
        payload: { chatId, lastSpeakerCharId: "char-a", afterUserMessage: true },
      });
      assert.equal(response.statusCode, 200);
      return response.json() as { shouldTrigger: boolean; reason: string; autonomousIntentKey?: string };
    };
    assert.equal((await afterUser("group-exchanges")).reason, "grouped", "a Grouped reply already holds the group");
    assert.equal((await afterUser("group-individual-off")).reason, "exchanges_disabled");
    // Talkativeness rolls here, so only what can't depend on the roll is pinned.
    const individual = await afterUser("group-individual");
    assert.ok(
      !["disabled", "grouped", "exchanges_disabled", "daily_budget_exhausted"].includes(individual.reason),
      `the chain after your message needs neither Autonomous Messages nor daily limit (got ${individual.reason})`,
    );
    if (individual.shouldTrigger) assert.equal(individual.autonomousIntentKey, "exchange_after_user");

    // Quiet for six hours (not long enough for a long-absence check-in), and both characters have used up their
    // check-ins, so only an opener can start the chat.
    for (const chatId of ["group-both", "group-capped"]) {
      const sent = Date.now() - 6 * HOUR;
      autonomy.initializeActivityFromMessages(chatId, [
        { role: "user", createdAt: new Date(sent - 1000).toISOString() },
        { role: "assistant", characterId: "char-a", createdAt: new Date(sent).toISOString() },
      ]);
      for (const characterId of ["char-a", "char-b"]) {
        autonomy.getActivityState(chatId)!.autonomousMessages.set(characterId, { count: 3, lastSentAt: sent });
      }
    }
    assert.equal(
      (await check("group-both")).autonomousIntentKey,
      "exchange_opener",
      "with both on, the characters start on their own",
    );
    assert.equal((await check("group-capped")).reason, "exchange_cap", "two unseen exchanges pause the openers");
    assert.equal((await check("group-off")).reason, "disabled", "with both switches off nothing runs");

    const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
    const chats = createChatsStorage((app as unknown as { db: Parameters<typeof createChatsStorage>[0] }).db);
    const meta = async (id: string) => {
      const chat = await chats.getById(id);
      return (typeof chat!.metadata === "string" ? JSON.parse(chat!.metadata) : chat!.metadata) as Record<
        string,
        unknown
      >;
    };
    await chats.patchMetadata("group-capped", (current) => ({ ...current, autonomousExchangeRunsSinceUserMessage: 4 }));
    await chats.clearAutonomousUnread("group-capped");
    assert.equal(
      (await meta("group-capped")).autonomousExchangeRunsUnseen,
      undefined,
      "opening the chat clears the unseen cap",
    );
    assert.equal(
      (await meta("group-capped")).autonomousExchangeRunsSinceUserMessage,
      4,
      "but not the one since you wrote",
    );
    await chats.createMessage({ chatId: "group-capped", role: "assistant", characterId: "char-a", content: "Hm" });
    assert.equal(
      (await meta("group-capped")).autonomousExchangeRunsSinceUserMessage,
      4,
      "a character's message doesn't reset it",
    );
    await chats.createMessage({ chatId: "group-capped", role: "user", characterId: null, content: "I'm back" });
    // The reset runs in the metadata queue without blocking the save; a queued no-op waits for it.
    await chats.patchMetadata("group-capped", () => ({}));
    assert.equal(
      (await meta("group-capped")).autonomousExchangeRunsSinceUserMessage,
      undefined,
      "writing in the chat resets it, whichever route saved the message",
    );
  }

  console.log("Character exchange regressions passed.");
} finally {
  if (app) await app.close();
  rmSync(dataDir, { recursive: true, force: true });
}
