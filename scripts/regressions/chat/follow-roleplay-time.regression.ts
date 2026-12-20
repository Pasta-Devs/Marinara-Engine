// "Follow roleplay time" (#10811): a Conversation that follows its linked Roleplay counts your turns there as contact.
// Pins: inactivity and follow-up chains measure from the Roleplay turn; the chat's own unanswered-message state is
// untouched; the source is chosen and read the right way; autonomous wording drops "quiet / away"; and the real
// /autonomous/check route holds a check-in back after a recent Roleplay turn without re-reading the Roleplay's
// messages on every poll (#5592).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-follow-story-time-"));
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
  const storyClock = await import("../../../packages/server/src/services/conversation/story-clock.js");
  const { getIntentHint } = await import("../../../packages/server/src/services/conversation/intent.service.js");
  const { buildConversationCurrentContextBlock } =
    await import("../../../packages/server/src/routes/generate/conversation-context-block.js");

  const HOUR = 60 * 60 * 1000;
  const schedule = {
    weekStart: "2026-12-14",
    days: {},
    inactivityThresholdMinutes: 60,
    talkativeness: 50,
  };

  // ── Inactivity counts from the Roleplay turn, and the chat's own state is untouched ──
  {
    const chatId = "follow-inactivity";
    const now = Date.now();
    autonomy.initializeActivityFromMessages(chatId, [
      { role: "user", createdAt: new Date(now - 10 * HOUR).toISOString() },
      { role: "assistant", createdAt: new Date(now - 10 * HOUR + 1000).toISOString() },
    ]);
    const before = autonomy.checkAutonomousMessaging(chatId, { a: schedule }, false);
    assert.equal(before.shouldTrigger, true, "ten quiet hours pass the one-hour threshold");

    autonomy.setFollowedChatUserContact(chatId, now - 5 * 60 * 1000);
    const after = autonomy.checkAutonomousMessaging(chatId, { a: schedule }, false);
    assert.equal(after.shouldTrigger, false, "a Roleplay turn five minutes ago is contact");
    const state = autonomy.getActivityState(chatId)!;
    assert.equal(state.lastUserMessageAt, now - 10 * HOUR, "the chat's own last user message is unchanged");
    assert.equal(state.lastMessageRole, "assistant", "the Roleplay turn doesn't fake an unanswered DM");

    autonomy.setFollowedChatUserContact(chatId, 0);
    assert.equal(
      autonomy.checkAutonomousMessaging(chatId, { a: schedule }, false).shouldTrigger,
      true,
      "clearing the followed contact (switch off) restores real inactivity",
    );
    autonomy.clearChatActivity(chatId);
  }

  // ── A Roleplay turn after the last check-in ends the follow-up chain ──
  {
    const chatId = "follow-chain";
    const now = Date.now();
    autonomy.initializeActivityFromMessages(chatId, [
      { role: "user", createdAt: new Date(now - 20 * HOUR).toISOString() },
      { role: "assistant", createdAt: new Date(now - 20 * HOUR + 1000).toISOString() },
    ]);
    const state = autonomy.getActivityState(chatId)!;
    state.autonomousMessages.set("a", { count: 3, lastSentAt: now - 10 * HOUR });
    assert.equal(
      autonomy.checkAutonomousMessaging(chatId, { a: schedule }, false, { maxFollowups: 3 }).shouldTrigger,
      false,
      "three follow-ups already sent: the chain is capped",
    );
    autonomy.setFollowedChatUserContact(chatId, now - 5 * HOUR);
    assert.equal(
      autonomy.checkAutonomousMessaging(chatId, { a: schedule }, false, { maxFollowups: 3 }).shouldTrigger,
      true,
      "a Roleplay turn after the last check-in starts a fresh chain, measured from that turn",
    );
    autonomy.setFollowedChatUserContact(chatId, now - 11 * HOUR);
    assert.equal(
      autonomy.checkAutonomousMessaging(chatId, { a: schedule }, false, { maxFollowups: 3 }).shouldTrigger,
      false,
      "a Roleplay turn before the last check-in leaves the chain capped",
    );
    // The new chain's first check-in counts from zero, so the chat isn't capped again straight away.
    autonomy.setFollowedChatUserContact(chatId, now - 5 * HOUR);
    autonomy.recordAssistantActivity(chatId, "a");
    assert.equal(state.autonomousMessages.get("a")?.count, 1, "the check-in after a Roleplay turn starts at one");
    autonomy.recordAssistantActivity(chatId, "a");
    assert.equal(state.autonomousMessages.get("a")?.count, 2, "later check-ins in that chain keep counting");
    autonomy.clearChatActivity(chatId);
  }

  // ── Which chat is followed ──
  {
    const rows: Record<string, { id: string; mode: string; name: string; lastMessageAt: string }> = {
      "rp-linked": { id: "rp-linked", mode: "roleplay", name: "Linked", lastMessageAt: "2026-12-14T10:00:00.000Z" },
      "rp-origin": { id: "rp-origin", mode: "roleplay", name: "Origin", lastMessageAt: "2026-12-14T10:00:00.000Z" },
      convo: { id: "convo", mode: "conversation", name: "Other", lastMessageAt: "2026-12-14T10:00:00.000Z" },
    };
    const store = { getById: async (id: string) => rows[id] ?? null };
    const on = { conversationFollowRoleplayTime: true };
    const resolve = (chat: { mode: string; connectedChatId?: string | null }, meta: Record<string, unknown>) =>
      storyClock.resolveStoryClockSource(chat, meta, store);

    assert.equal(await resolve({ mode: "conversation", connectedChatId: "rp-linked" }, {}), null, "off by default");
    assert.equal(
      (await resolve({ mode: "conversation", connectedChatId: "rp-linked" }, { ...on, dmOriginChatId: "rp-origin" }))
        ?.chatId,
      "rp-linked",
      "the Connected Chats link wins over a DM thread's origin",
    );
    assert.equal(
      (await resolve({ mode: "conversation", connectedChatId: null }, { ...on, dmOriginChatId: "rp-origin" }))?.link,
      "dm-origin",
      "a DM thread follows the Roleplay it came from",
    );
    assert.equal(
      (await resolve({ mode: "conversation", connectedChatId: "gone" }, { ...on, dmOriginChatId: "rp-origin" }))
        ?.chatId,
      "rp-origin",
      "a deleted link falls through to the DM origin",
    );
    // The prompt wording keys off this result too, so a dangling id keeps the "away" wording (Dottore, #10815).
    assert.equal(
      await resolve({ mode: "conversation", connectedChatId: null }, { ...on, dmOriginChatId: "deleted-rp" }),
      null,
      "a DM thread whose Roleplay was deleted follows nothing",
    );
    assert.equal(
      await resolve({ mode: "conversation", connectedChatId: "convo" }, on),
      null,
      "only a Roleplay or Game chat has a story time to follow",
    );
    assert.equal(await resolve({ mode: "roleplay", connectedChatId: "rp-linked" }, on), null, "Conversation only");
  }

  // ── The contact lookup re-reads only after the followed chat changes ──
  {
    storyClock.clearStoryClockContactCache();
    let reads = 0;
    const store = {
      latestUserMessageAt: async () => {
        reads++;
        return "2026-12-14T09:00:00.000Z";
      },
    };
    const source = {
      chatId: "rp",
      mode: "roleplay" as const,
      name: "RP",
      link: "connected" as const,
      lastMessageAt: "2026-12-14T09:00:01.000Z",
    };
    assert.equal(await storyClock.readFollowedChatUserContactAt(source, store), Date.parse("2026-12-14T09:00:00.000Z"));
    await storyClock.readFollowedChatUserContactAt(source, store);
    assert.equal(reads, 1, "an unchanged Roleplay is served from the cache");
    await storyClock.readFollowedChatUserContactAt({ ...source, lastMessageAt: "2026-12-14T09:05:00.000Z" }, store);
    assert.equal(reads, 2, "a new message there (lastMessageAt moved) reads again");
    assert.deepEqual(
      storyClock.mergeLastContact(
        { a: "2026-12-01T00:00:00.000Z", b: "2026-12-14T00:00:00.000Z" },
        { a: "2026-12-10T00:00:00.000Z", b: "2026-12-02T00:00:00.000Z", stranger: "2026-12-14T00:00:00.000Z" },
        ["a", "b"],
      ),
      { a: "2026-12-10T00:00:00.000Z", b: "2026-12-14T00:00:00.000Z" },
      "Last contact takes the later time per character, and only for this chat's characters",
    );
  }

  // ── Wording ──
  {
    assert.match(getIntentHint("check_in"), /quiet/, "unchanged without the switch");
    for (const intent of ["check_in", "long_absence_check_in"] as const) {
      assert.doesNotMatch(getIntentHint(intent, { followsStoryTime: true }), /quiet|away/i, intent);
    }
    const block = (followsStoryTime: boolean, autonomousIntentKey?: string) =>
      buildConversationCurrentContextBlock({
        nowInstant: new Date("2026-12-14T12:00:00.000Z"),
        promptTimeZone: "UTC",
        convoCharInfo: [],
        finalMessages: [{ role: "assistant", content: "Hey." }],
        personaName: "Ylli",
        userStatus: "idle",
        autonomousIntentKey,
        followsStoryTime,
        wrapFormat: "xml",
      });
    assert.match(block(false, "long_absence_check_in"), /Ylli's status: idle \/ away/);
    assert.match(block(false, "long_absence_check_in"), /has been away for a long while/);
    const following = block(true, "long_absence_check_in");
    assert.doesNotMatch(following, /status: idle|away|quiet/i, "a following chat's autonomous turn implies no absence");
    assert.match(following, /want to reach out/);
    assert.match(block(true), /Ylli's status: idle/, "a reply you asked for keeps your status");
  }

  // ── The Roleplay side: following its time leaves the link out of character; only the link's choice ends that ──
  {
    const { injectConnectedConversationPromptBlocks } =
      await import("../../../packages/server/src/routes/generate/connected-conversation-injections.js");
    const roleplayPrompt = async (convMetadata: unknown, convLinksTo = "rp") => {
      const finalMessages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
        { role: "system", content: "sys" },
        { role: "user", content: "hi" },
      ];
      await injectConnectedConversationPromptBlocks({
        chatMode: "roleplay",
        connectedChatId: "conv",
        chatId: "rp",
        chats: {
          listPendingInfluences: async () => [],
          markInfluenceConsumed: async () => undefined,
          listNotes: async () => [],
          listMessages: async () => [],
          getById: async () => ({
            mode: "conversation",
            name: "DMs",
            connectedChatId: convLinksTo,
            metadata: convMetadata,
          }),
        },
        finalMessages,
      });
      return finalMessages.map((m) => m.content).join("\n");
    };
    assert.match(await roleplayPrompt("{}"), /<ooc_instruction>/, "a plain link keeps the out-of-character channel");
    assert.match(
      await roleplayPrompt(JSON.stringify({ conversationFollowRoleplayTime: true })),
      /<ooc_instruction>/,
      "counting the Roleplay as time together says nothing about the link (#11192)",
    );
    assert.doesNotMatch(
      await roleplayPrompt(JSON.stringify({ linkedRoleplayInStory: true })),
      /<ooc_instruction>/,
      "a link that is part of the story gets no out-of-character instruction",
    );
    assert.match(
      await roleplayPrompt(JSON.stringify({ linkedRoleplayInStory: true }), "other-rp"),
      /<ooc_instruction>/,
      "a Conversation now linked to another Roleplay leaves this one's instruction in place",
    );
  }

  // ── The real route: a recent Roleplay turn holds back the check-in, without re-reading the Roleplay ──
  {
    const writeShard = (table: string, key: string, rows: unknown[]) => {
      const dir = join(fileStorageDir, "tables", table);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, `${key}.json`), JSON.stringify(rows));
    };
    const recentIso = new Date(Date.now() - 60_000).toISOString();
    const convo = (id: string, metadata: Record<string, unknown>) => ({
      id,
      name: id,
      mode: "conversation",
      characterIds: JSON.stringify(["char-x"]),
      connectedChatId: "rp-src",
      metadata: JSON.stringify({ autonomousMessages: true, ...metadata }),
      createdAt: "2026-08-28T10:00:00.000Z",
      lastMessageAt: "2026-08-28T10:00:02.000Z",
    });
    writeShard("chats", "chat-following", [convo("chat-following", { conversationFollowRoleplayTime: true })]);
    writeShard("chats", "chat-not-following", [convo("chat-not-following", {})]);
    writeShard("chats", "rp-src", [
      {
        id: "rp-src",
        name: "Dorm",
        mode: "roleplay",
        characterIds: JSON.stringify(["char-x"]),
        connectedChatId: "chat-following",
        metadata: "{}",
        createdAt: "2026-08-28T10:00:00.000Z",
        lastMessageAt: recentIso,
      },
    ]);
    const oldMessages = (chatId: string) => [
      { id: `${chatId}-u`, chatId, role: "user", content: "Hi", createdAt: "2026-08-28T10:00:01.000Z" },
      { id: `${chatId}-a`, chatId, role: "assistant", content: "Hey", createdAt: "2026-08-28T10:00:02.000Z" },
    ];
    writeShard("messages", "chat-following", oldMessages("chat-following"));
    writeShard("messages", "chat-not-following", oldMessages("chat-not-following"));
    writeShard("messages", "rp-src", [
      { id: "rp-u", chatId: "rp-src", role: "user", content: "*waves*", createdAt: recentIso },
    ]);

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
      return response.json() as { shouldTrigger: boolean; reason: string };
    };

    const control = await check("chat-not-following");
    assert.equal(control.shouldTrigger, true, "without the switch, months of quiet trigger a check-in");

    storyClock.clearStoryClockContactCache();
    const following = await check("chat-following");
    assert.equal(following.shouldTrigger, false, "with the switch, a Roleplay turn a minute ago is contact");
    assert.equal(
      autonomy.getActivityState("chat-following")?.followedChatUserContactAt,
      Date.parse(recentIso),
      "the route stored the Roleplay's latest user message",
    );

    const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
    const chats = createChatsStorage((app as unknown as { db: Parameters<typeof createChatsStorage>[0] }).db);
    const original = chats.latestUserMessageAt;
    let lookups = 0;
    // The route builds its own storage object, so count through the shared cache: the next read must hit it.
    const source = await storyClock.resolveStoryClockSource(
      { mode: "conversation", connectedChatId: "rp-src" },
      { conversationFollowRoleplayTime: true },
      chats,
    );
    assert.ok(source);
    await storyClock.readFollowedChatUserContactAt(source, {
      latestUserMessageAt: async (id: string) => {
        lookups++;
        return original(id);
      },
    });
    assert.equal(lookups, 0, "the route's lookup is cached until the Roleplay's lastMessageAt moves");
  }

  console.log("Follow roleplay time regressions passed.");
} finally {
  if (app) await app.close();
  rmSync(dataDir, { recursive: true, force: true });
}
