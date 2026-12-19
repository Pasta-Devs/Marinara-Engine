// Answering despite the schedule (#10980), through the real generate route on a fresh database in a temporary folder:
// - an offline character drops the reply and the user message is left unanswered, as before;
// - Get reply now (`presenceBypass: "reply-now"`) answers anyway, and the prompt says they checked their phone;
// - a text from a Roleplay (`presenceBypass: "story"`) answers anyway, and the prompt leaves out the real-time schedule,
//   the status it sets and the real clock; Offline set by hand still holds it back;
// - while a chat answers a text from its Roleplay, a message typed there isn't held back by the schedule either;
// - a character inside a running Scene still can't answer;
// - "back around" is the end of the schedule's current Offline stretch.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("conversation-presence-bypass");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { characterDataSchema, getScheduledOfflineEnd } = await import("../../../packages/shared/dist/index.js");

// ── Back around ────────────────────────────────────────────────────────────────
const everyDay = (blocks: Array<{ time: string; activity: string; status: string }>) => ({
  weekStart: "2026-11-16T00:00:00.000Z",
  days: Object.fromEntries(
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => [day, blocks]),
  ),
  inactivityThresholdMinutes: 0,
  talkativeness: 50,
});
const night = everyDay([
  { time: "22:00-07:00", activity: "sleeping", status: "offline" },
  { time: "07:00-08:30", activity: "shower", status: "offline" },
  { time: "08:30-17:00", activity: "work", status: "dnd" },
]);
const monday = (hours: number) => new Date(2026, 11, 14, hours, 0);
assert.equal(getScheduledOfflineEnd(night, monday(23)), "08:30", "back-to-back Offline blocks are one stretch");
assert.equal(getScheduledOfflineEnd(night, monday(3)), "08:30", "a night block from yesterday counts");
assert.equal(getScheduledOfflineEnd(night, monday(12)), null, "not Offline now");
assert.equal(
  getScheduledOfflineEnd(everyDay([{ time: "01:00-03:00", activity: "nap", status: "offline" }]), monday(2)),
  "03:00",
  "a gap after the block is free time",
);
assert.equal(
  getScheduledOfflineEnd(everyDay([{ time: "00:00-00:00", activity: "away", status: "offline" }]), monday(2)),
  null,
  "Offline around the clock has no end",
);
// Overlapping blocks: the one that starts last wins, as for the status itself.
const overlap = {
  ...everyDay([]),
  days: {
    ...everyDay([]).days,
    Sunday: [{ time: "23:00-07:00", activity: "sleeping", status: "offline" }],
    Monday: [{ time: "00:00-08:00", activity: "sleeping in", status: "offline" }],
  },
};
assert.equal(getScheduledOfflineEnd(overlap, monday(1)), "08:00", "an overlapping later block runs the stretch on");

const requests: string[] = [];
const provider = await startFakeProvider(async (_request, response, raw) => {
  const body = JSON.parse(raw || "{}");
  const index = requests.push(JSON.stringify(body.messages)) - 1;
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: `Reply ${index}.` }, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Presence fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
  });
  assert(connection);

  const characters = createCharactersStorage(db);
  // Offline all day by the schedule: "00:00-00:00" runs around the clock.
  const asleepAllDay = {
    weekStart: "2026-11-16T00:00:00.000Z",
    days: Object.fromEntries(
      ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day) => [
        day,
        [{ time: "00:00-00:00", activity: "sleeping", status: "offline" }],
      ]),
    ),
    inactivityThresholdMinutes: 0,
    talkativeness: 50,
  };
  const jubilee = await characters.create(
    characterDataSchema.parse({ name: "Jubilee", extensions: { conversationSchedule: asleepAllDay } }),
  );
  const nadia = await characters.create(
    characterDataSchema.parse({
      name: "Nadia",
      extensions: {
        conversationSchedule: asleepAllDay,
        conversationStatusOverride: { status: "offline", activity: "phone off", createdAt: new Date().toISOString() },
      },
    }),
  );
  // Busy by hand with no activity of its own: the schedule's activity shows through it.
  const ivy = await characters.create(
    characterDataSchema.parse({
      name: "Ivy",
      extensions: {
        conversationSchedule: asleepAllDay,
        conversationStatusOverride: { status: "dnd", createdAt: new Date().toISOString() },
      },
    }),
  );
  assert(jubilee && nadia && ivy);

  const conversation = async (characterId: string) => {
    const chat = await chats.create({
      name: "Texts",
      mode: "conversation",
      characterIds: [characterId],
      connectionId: connection.id,
    });
    assert(chat);
    await chats.patchMetadata(chat.id, { enableAgents: false, enableMemoryRecall: false });
    return chat.id;
  };
  const turn = async (chatId: string, payload: Record<string, unknown>) => {
    requests.length = 0;
    const result = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId, streaming: true, ...payload },
    });
    assert.equal(result.statusCode, 200, result.body);
    assert(!result.body.includes('"type":"error"'), result.body);
    const events = result.body
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice(6)));
    const messages = await chats.listMessages(chatId);
    return {
      offline: events.filter((event) => event.type === "offline"),
      delayed: events.filter((event) => event.type === "delayed"),
      prompt: requests[0] ?? null,
      last: messages.at(-1),
      chatId,
    };
  };

  // ── Offline drops the reply ──────────────────────────────────────────────────
  const plain = await conversation(jubilee.id);
  const dropped = await turn(plain, { userMessage: "hey" });
  assert.equal(dropped.prompt, null, "an offline character gets no model request");
  assert.equal(dropped.last?.role, "user", "the user message is left unanswered");
  // It is marked, so the chat offers Get reply now under it after a reload too.
  assert.deepEqual(dropped.offline, [
    { type: "offline", characters: ["Jubilee"], characterIds: [jubilee.id], unansweredMessageId: dropped.last?.id },
  ]);
  assert.deepEqual(JSON.parse(String(dropped.last?.extra ?? "{}")).presenceUnanswered, [jubilee.id]);

  // ── Get reply now ────────────────────────────────────────────────────────────
  const replyNow = await turn(plain, { presenceBypass: "reply-now" });
  assert.deepEqual(replyNow.offline, []);
  assert.deepEqual(replyNow.delayed, [], "Get reply now doesn't wait");
  assert(replyNow.prompt, "Get reply now asks the model");
  assert.match(replyNow.prompt, /Your current status: offline \(sleeping\)\./u, "the real status stays");
  assert.match(replyNow.prompt, /You were offline \(sleeping\), but you checked your phone anyway/u);
  assert.equal(replyNow.last?.role, "assistant");
  assert.equal(replyNow.last?.content, "Reply 0.");
  // Regenerating that reply asks the same way again.
  const replyNowAgain = await turn(plain, { regenerateMessageId: replyNow.last?.id });
  assert(replyNowAgain.prompt, "a regenerated Get reply now answer asks the model");
  assert.match(replyNowAgain.prompt, /checked your phone anyway/u, "regenerating keeps Get reply now");

  // ── A text from a Roleplay ───────────────────────────────────────────────────
  const story = await turn(await conversation(jubilee.id), {
    userMessage: "Meet me at noon?",
    presenceBypass: "story",
  });
  assert.deepEqual(story.offline, []);
  assert(story.prompt, "a text from a Roleplay asks the model");
  assert.match(story.prompt, /Your current status: online\./u, "the schedule's status stays out");
  assert.doesNotMatch(story.prompt, /sleeping/u, "the schedule's activity stays out");
  assert.doesNotMatch(story.prompt, /schedule today/u, "today's schedule stays out");
  assert.doesNotMatch(story.prompt, /checked your phone/u, "only Get reply now says they checked their phone");
  assert.doesNotMatch(story.prompt, /The current time and date/u, "the real clock stays out of a story text");
  assert.equal(story.last?.role, "assistant");
  // Regenerating a story text's answer keeps the story prompt.
  const storyAgain = await turn(story.chatId, { regenerateMessageId: story.last?.id });
  assert(storyAgain.prompt, "a regenerated story text asks the model");
  assert.doesNotMatch(
    storyAgain.prompt,
    /schedule today|The current time and date/u,
    "regenerating keeps the story prompt",
  );

  // Continuing it keeps the story prompt too.
  const storyContinued = await turn(story.chatId, { continueMessageId: storyAgain.last?.id });
  assert(storyContinued.prompt, "a continued story text asks the model");
  assert.doesNotMatch(
    storyContinued.prompt,
    /schedule today|The current time and date/u,
    "continuing keeps the story prompt",
  );

  // A status set by hand stays in a story text; the schedule's activity under it doesn't.
  const busy = await turn(await conversation(ivy.id), { userMessage: "Lunch?", presenceBypass: "story" });
  assert(busy.prompt, "busy by hand still answers a text from a Roleplay");
  assert.doesNotMatch(busy.prompt, /sleeping/u, "the schedule's activity stays out under a status set by hand");

  // Offline set by hand doesn't hold a text from a Roleplay back either: they checked their phone.
  const manualChat = await conversation(nadia.id);
  const manual = await turn(manualChat, { userMessage: "You up?", presenceBypass: "story" });
  assert.deepEqual(manual.offline, []);
  assert(manual.prompt, "a text from a Roleplay answers through Offline set by hand");
  assert.match(manual.prompt, /You were offline \(phone off\), but you checked your phone anyway/u);
  const manualReplyNow = await turn(manualChat, { presenceBypass: "reply-now" });
  assert(manualReplyNow.prompt);
  assert.match(manualReplyNow.prompt, /You were offline \(phone off\), but you checked your phone anyway/u);

  // ── Typed in the chat while it is on the Roleplay's time (#11182) ─────────────
  const roleplay = await chats.create({
    name: "Night Market",
    mode: "roleplay",
    characterIds: [jubilee.id],
    connectionId: connection.id,
  });
  assert(roleplay);
  const storyChat = async (characterId: string) => {
    const chatId = await conversation(characterId);
    await chats.patchMetadata(chatId, {
      dmOriginChatId: roleplay.id,
      dmTargetCharacterId: characterId,
      roleplayDmThread: true,
    });
    return chatId;
  };
  const textFromStory = async (chatId: string, characterId: string) => {
    const text = await chats.createMessage({ chatId, role: "assistant", characterId, content: "You coming?" });
    await chats.updateMessageExtra(text!.id, { roleplayDmOrigin: { sourceChatId: roleplay.id } });
  };
  const dmChat = await storyChat(jubilee.id);
  assert.equal((await turn(dmChat, { userMessage: "hey" })).prompt, null, "before a text the schedule counts");
  await textFromStory(dmChat, jubilee.id);
  const typed = await turn(dmChat, { userMessage: "On my way." });
  assert.deepEqual([typed.offline, typed.delayed], [[], []]);
  assert(typed.prompt, "on the Roleplay's time the schedule doesn't hold a reply back");
  assert.match(typed.prompt, /Your current status: online\./u);
  for (let round = 2; round <= 8; round++) assert((await turn(dmChat, { userMessage: "And?" })).prompt);
  assert.equal((await turn(dmChat, { userMessage: "Still there?" })).prompt, null, "afterwards it counts again");
  const byHand = await storyChat(nadia.id);
  await textFromStory(byHand, nadia.id);
  assert.equal((await turn(byHand, { userMessage: "hey" })).prompt, null, "Offline set by hand still counts");

  // ── A Scene still blocks ─────────────────────────────────────────────────────
  const origin = await conversation(jubilee.id);
  const scene = await chats.create({
    name: "Scene",
    mode: "roleplay",
    characterIds: [jubilee.id],
    connectionId: connection.id,
  });
  assert(scene);
  await chats.patchMetadata(scene.id, { sceneStatus: "active", sceneOriginChatId: origin });
  await chats.patchMetadata(origin, { activeSceneChatId: scene.id });
  const blocked = await turn(origin, { userMessage: "hey", presenceBypass: "reply-now" });
  assert.deepEqual(blocked.offline, [{ type: "offline", reason: "scene_busy", characters: ["Jubilee"] }]);
  assert.equal(blocked.prompt, null, "a character inside a Scene can't answer, even with Get reply now");

  console.log("Conversation presence bypass regression passed.");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
