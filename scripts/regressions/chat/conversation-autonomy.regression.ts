// Conversation mode's autonomous messages: which user statuses hold them back, each character's daily cap and budget,
// the order and remaining delay of the characters who answer, which chats the background poller picks, when it asks the
// server for them, and the weekly routine summary's token budget.
import assert from "node:assert/strict";
import {
  ConversationPresenceSkips,
  orderConversationRespondersByDelay,
  remainingConversationPresenceDelay,
  waitForConversationPresenceDelay,
} from "../../../packages/server/src/routes/generate/conversation-presence-runtime.js";
import {
  shouldSuppressAutonomousMessages,
  toAutonomousPresenceStatus,
} from "../../../packages/client/src/lib/user-status.js";
import {
  checkAutonomousMessaging,
  clearChatActivity,
  dailyCapForCharacter,
  initializeActivityFromMessages,
  isAutonomousDailyBudgetExhausted,
} from "../../../packages/server/src/services/conversation/autonomous.service.js";
import {
  type WeekSchedule,
  generateScheduleRoutineSummary,
} from "../../../packages/server/src/services/conversation/schedule.service.js";
import type {
  BaseLLMProvider,
  ChatCompletionResult,
  ChatMessage,
  ChatOptions,
} from "../../../packages/server/src/services/llm/base-provider.js";

assert.equal(toAutonomousPresenceStatus("active"), "active");
assert.equal(toAutonomousPresenceStatus("dnd"), "dnd");
assert.equal(shouldSuppressAutonomousMessages("active"), false);
assert.equal(shouldSuppressAutonomousMessages("dnd"), true);
const autonomousSchedule = (talkativeness: number, cap: number): WeekSchedule => ({
  weekStart: "2026-07-13",
  days: {},
  inactivityThresholdMinutes: 1,
  autonomousDailyCapOverride: cap,
  talkativeness,
});
assert.equal(
  dailyCapForCharacter(undefined, { autonomousDailyCapOverride: 75 }),
  75,
  "chat-level autonomous ceilings should accept numeric overrides above the former limit",
);
assert.equal(
  dailyCapForCharacter(autonomousSchedule(90, 8), { autonomousDailyCapOverride: 75 }),
  8,
  "per-character safety limits should still be able to lower a numeric chat ceiling",
);
const autonomousChatId = "regression-autonomous-candidates";
assert.equal(
  dailyCapForCharacter(autonomousSchedule(90, 1000)),
  1000,
  "custom character limits are not capped at eight",
);
assert.equal(
  dailyCapForCharacter(autonomousSchedule(90, 1000), { autonomousDailyCapOverride: 75 }),
  75,
  "the chat-wide safety cap still limits a larger custom character cap",
);
initializeActivityFromMessages(autonomousChatId, [
  { role: "user", createdAt: new Date(Date.now() - 5 * 60_000).toISOString() },
]);
const autonomousCandidates = checkAutonomousMessaging(
  autonomousChatId,
  {
    capped: autonomousSchedule(90, 1),
    fallback: autonomousSchedule(70, 3),
  },
  true,
);
assert.deepEqual(autonomousCandidates.characterIds, ["capped", "fallback"]);
const today = new Date();
const dateKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
assert.equal(
  isAutonomousDailyBudgetExhausted("capped", autonomousSchedule(90, 1), {
    autonomousDailyBudget: { date: dateKey, counts: { capped: 1 } },
  }),
  true,
);
assert.equal(
  isAutonomousDailyBudgetExhausted("fallback", autonomousSchedule(70, 3), {
    autonomousDailyBudget: { date: dateKey, counts: { fallback: 1 } },
  }),
  false,
);
assert.equal(
  isAutonomousDailyBudgetExhausted("third-character", autonomousSchedule(70, 2), {
    groupChatMode: "individual",
    autonomousDailyBudget: { date: dateKey, counts: { tartaglia: 1, dottore: 1 } },
  }),
  true,
  "individual Conversation groups should share one daily check-in count across their characters",
);
clearChatActivity(autonomousChatId);
const responderDelayOrder = orderConversationRespondersByDelay(
  ["away", "active", "busy"],
  new Map([
    ["away", { delayMs: 120_000, status: "idle" }],
    ["active", { delayMs: 0, status: "online" }],
    ["busy", { delayMs: 240_000, status: "dnd" }],
  ]),
);
assert.deepEqual(
  responderDelayOrder,
  ["active", "away", "busy"],
  "individual Conversation responders should run in availability order without changing equal-delay order",
);
assert.equal(remainingConversationPresenceDelay(120_000, 1_000, 31_000), 90_000);
assert.equal(remainingConversationPresenceDelay(120_000, 1_000, 151_000), 0);
{
  // #10413: Reply now ends only the waits that include its character, and Reply all every wait, without aborting the
  // reply, so the characters still waiting keep their replies.
  const skips = new ConversationPresenceSkips();
  const signal = new AbortController().signal;
  const wait = (characterIds: string[]) => waitForConversationPresenceDelay(60_000, signal, { skips, characterIds });
  const settled = (waiting: Promise<void>) =>
    Promise.race([waiting.then(() => true), new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 50))]);
  const away = wait(["away"]);
  const busy = wait(["busy"]);
  const together = wait(["away", "online"]);
  skips.skip("away");
  assert.equal(await settled(away), true, "Reply now ends its character's wait");
  assert.equal(await settled(together), true, "Reply now ends a merged wait that includes its character");
  assert.equal(await settled(busy), false, "another character keeps waiting after Reply now");
  assert.equal(await settled(wait(["away"])), true, "a later wait of a Reply now character in the same reply ends too");
  skips.skip(null);
  assert.equal(await settled(busy), true, "Reply all ends every wait");
  assert.equal(await settled(wait(["later"])), true, "Reply all ends the waits still to come in the same reply");
  assert.equal(signal.aborted, false);
}

async function captureRoutineSummaryOptions(maxTokensOverrideValue: number | null): Promise<ChatOptions> {
  let capturedOptions: ChatOptions | null = null;
  const provider = {
    maxTokensOverrideValue,
    async chatComplete(_messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
      capturedOptions = options;
      return { content: "Usually available in the evenings.", toolCalls: [], finishReason: "stop" };
    },
  } as unknown as BaseLLMProvider;

  await generateScheduleRoutineSummary(provider, "reasoning-model", "Routine Tester", {
    weekStart: "2026-07-13",
    days: {},
    inactivityThresholdMinutes: 60,
    autonomousDailyCapOverride: 3,
    talkativeness: 50,
  });

  assert.ok(capturedOptions);
  return capturedOptions;
}
for (const [override, expectedMaxTokens] of [
  [null, 8192],
  [16_384, 16_384],
  [4096, 4096],
] as const) {
  const options = await captureRoutineSummaryOptions(override);
  assert.equal(options.maxTokens, expectedMaxTokens);
  assert.equal(options.reasoningEffort, "low");
}
{
  // #4704: the background-autonomous poller's server-side candidate filter
  // must mirror the legacy client filter exactly (conversation mode with
  // autonomousMessages enabled, excluding the Professor Mari home assistant;
  // bad or missing metadata disqualifies).
  const { isBackgroundAutonomousCandidate } =
    await import("../../../packages/server/src/services/conversation/autonomous-candidates.js");
  const meta = (extra: Record<string, unknown>) => JSON.stringify({ autonomousMessages: true, ...extra });
  assert.equal(isBackgroundAutonomousCandidate({ mode: "conversation", metadata: meta({}) }), true);
  assert.equal(
    isBackgroundAutonomousCandidate({ mode: "conversation", metadata: { autonomousMessages: true } }),
    true,
    "object metadata accepted",
  );
  assert.equal(
    isBackgroundAutonomousCandidate({ mode: "roleplay", metadata: meta({}) }),
    false,
    "non-conversation excluded",
  );
  assert.equal(
    isBackgroundAutonomousCandidate({ mode: "conversation", metadata: meta({ internalAssistant: "professor-mari" }) }),
    false,
    "Professor Mari home chat excluded",
  );
  assert.equal(
    isBackgroundAutonomousCandidate({ mode: "conversation", metadata: JSON.stringify({ autonomousMessages: false }) }),
    false,
    "autonomous disabled excluded",
  );
  assert.equal(
    isBackgroundAutonomousCandidate({ mode: "conversation", metadata: "{not json" }),
    false,
    "unparseable metadata excluded",
  );
  assert.equal(isBackgroundAutonomousCandidate({ mode: "conversation" }), false, "missing metadata excluded");

  // The candidates route excludes EMPTIED Roleplay DM threads (the legacy poll
  // ran the DM cleanup as a GET /chats side effect); the marker expression must
  // stay in sync with cleanupEmptyRoleplayDmChats.
  const { hasRoleplayDmThreadMarkers } =
    await import("../../../packages/server/src/services/conversation/autonomous-candidates.js");
  assert.equal(hasRoleplayDmThreadMarkers({ roleplayDmThread: true }), true);
  assert.equal(hasRoleplayDmThreadMarkers({ dmOriginChatId: "chat-1" }), true);
  assert.equal(hasRoleplayDmThreadMarkers({ roleplayDmThread: false }), false);
  assert.equal(hasRoleplayDmThreadMarkers({ dmOriginChatId: 42 }), false, "non-string origin id is not a marker");
  assert.equal(hasRoleplayDmThreadMarkers({}), false);
}

{
  // #11698: the client polls for check-in candidates every 30 seconds, and asks the server only when a chat it knows of
  // has check-ins on, when it holds no current list, every five minutes (another device can turn them on), or on Do Not
  // Disturb.
  // The client's stores read it as they load.
  const localStorageBefore = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null, setItem() {}, removeItem() {} },
  });
  const { QueryClient } =
    await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
  const { api } = await import("../../../packages/client/src/lib/api-client.js");
  const { chatKeys } = await import("../../../packages/client/src/lib/chat-keys.js");
  const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
  const { pollAutonomousCandidates } = await import("../../../packages/client/src/hooks/autonomous-candidates.js");

  const queryClient = new QueryClient();
  let requests = 0;
  let onServer: Array<{ id: string }> = [];
  api.get = (async (path: string) => {
    assert.equal(path, "/chats/autonomous-candidates");
    requests += 1;
    return onServer;
  }) as typeof api.get;
  let now = 0;
  /** One tick of the 30-second poll: the ids it gets, and whether it asked the server for them. */
  const poll = async () => {
    const asked = requests;
    now += 30_000;
    const ids = (await pollAutonomousCandidates(queryClient, now)).map(({ id }) => id);
    return { ids, asked: requests > asked };
  };
  const skipped = { ids: [], asked: false };
  const askedForNone = { ids: [], asked: true };
  const chat = (id: string, mode: string, metadata: unknown) => ({ id, mode, metadata });
  const without = [
    chat("off", "conversation", { autonomousMessages: false }),
    chat("text", "conversation", JSON.stringify({ characterExchanges: true })),
    chat("roleplay", "roleplay", { autonomousMessages: true }),
    chat("mari", "conversation", { autonomousMessages: true, internalAssistant: "professor-mari" }),
    chat("broken", "conversation", "{not json"),
  ];

  assert.deepEqual(await poll(), askedForNone, "without a chat list the server is asked");
  queryClient.setQueryData(chatKeys.list(), without);
  assert.deepEqual(await poll(), skipped, "no chat has check-ins on");

  // Switched on in this window: the settings save puts the chat in the held list, and the next tick asks.
  onServer = [{ id: "off" }];
  queryClient.setQueryData(chatKeys.list(), [chat("off", "conversation", { autonomousMessages: true })]);
  assert.deepEqual(await poll(), { ids: ["off"], asked: true });
  queryClient.setQueryData(chatKeys.list(), [
    ...without,
    chat("text-on", "conversation", JSON.stringify({ autonomousMessages: true })),
  ]);
  assert.deepEqual(await poll(), { ids: ["off"], asked: true }, "metadata saved as text counts too");

  // Switched off again: one more answer, which names no chat, then the requests stop.
  onServer = [];
  queryClient.setQueryData(chatKeys.list(), without);
  assert.deepEqual(await poll(), askedForNone);
  assert.deepEqual(await poll(), skipped);

  await queryClient.invalidateQueries({ queryKey: chatKeys.list() });
  assert.deepEqual(await poll(), askedForNone, "a list marked out of date proves nothing");
  queryClient.setQueryData(chatKeys.list(), without);

  // On Do Not Disturb a chat switched on from another device is named at once, so its report keeps the server's own
  // check-in back.
  useUIStore.setState({ userStatus: "dnd" });
  assert.deepEqual(await poll(), askedForNone, "on Do Not Disturb every tick asks");
  onServer = [{ id: "off" }];
  assert.deepEqual(await poll(), { ids: ["off"], asked: true }, "and names the chat on the next one");
  useUIStore.setState({ userStatus: "active" });
  onServer = [];
  assert.deepEqual(await poll(), askedForNone);

  // Switched on from another device, which this window's list does not show.
  onServer = [{ id: "off" }];
  let ticks = 1;
  while (!(await poll()).asked) ticks += 1;
  assert.equal(ticks, 10, "noticed within five minutes");
  assert.deepEqual(await poll(), { ids: ["off"], asked: true }, "and polled every 30 seconds from then on");

  if (localStorageBefore) Object.defineProperty(globalThis, "localStorage", localStorageBefore);
  else Reflect.deleteProperty(globalThis, "localStorage");
}
