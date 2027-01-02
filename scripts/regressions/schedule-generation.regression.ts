import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { CONVERSATION_SCHEDULE_DAYS, hashScheduleDays, type WeekSchedule } from "../../packages/shared/src/index.js";
import { startFakeProvider } from "./fixtures/fake-provider.js";
import { makeTempStore } from "./fixtures/temp-store.js";

const store = makeTempStore("schedule-generation");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../packages/server/src/db/connection.js");
const { conversationRoutes } = await import("../../packages/server/src/routes/conversation.routes.js");
const { createCharactersStorage } = await import("../../packages/server/src/services/storage/characters.storage.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createAppSettingsStorage } = await import("../../packages/server/src/services/storage/app-settings.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const requests: Array<{ model: string; messages: Array<{ content: string }> }> = [];
let content = "";
/** When set, answers by prompt (the group plan gets its own reply); otherwise every request gets `content`. */
let respond: ((prompt: string) => string) | null = null;
/** Models whose requests fail with a provider error. */
const failingModels = new Set<string>();
let pausedStarted: (() => void) | null = null;
let pausedClosed: (() => void) | null = null;
const provider = await startFakeProvider((_req, res, raw) => {
  requests.push(JSON.parse(raw));
  if (failingModels.has(requests.at(-1)!.model)) {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: "provider down" } }));
    return;
  }
  if (pausedStarted) {
    res.once("close", () => pausedClosed?.());
    pausedStarted();
    return;
  }
  res.writeHead(200, { "content-type": "application/json" });
  const body = requests.at(-1)!;
  const reply = respond ? respond(body.messages.map((message) => message.content).join("\n")) : content;
  res.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: reply }, finish_reason: "stop" }] }));
});
const db = await getDB();
const connections = createConnectionsStorage(db);
const chars = createCharactersStorage(db);
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(conversationRoutes, { prefix: "/api/conversation" });
const blocks = [{ time: "00:00-00:00", activity: "Library research", status: "dnd" as const }];
const schedule: WeekSchedule = {
  weekStart: "2026-01-05T00:00:00.000Z",
  days: Object.fromEntries(CONVERSATION_SCHEDULE_DAYS.map((day) => [day, blocks])),
  talkativeness: 37,
  inactivityThresholdMinutes: 85,
  autonomousDailyCapOverride: 4,
  disabledAutonomousIntents: ["meal_break"],
};
try {
  const base = { provider: "custom" as const, baseUrl: `${provider.origin}/v1`, apiKey: "fixture" };
  const defaultConnection = await connections.create({
    ...base,
    name: "Default",
    model: "default-model",
    isDefault: true,
  });
  const override = await connections.create({ ...base, name: "Schedule", model: "schedule-model", useForRandom: true });
  const media = await connections.create({
    ...base,
    name: "Images",
    model: "image-model",
    provider: "image_generation",
  });
  const character = await chars.create({
    name: "Schedule fixture",
    extensions: { conversationSchedule: schedule },
  } as never);
  const chat = await chats.create({
    name: "Schedule chat",
    mode: "conversation",
    connectionId: override.id,
    characterIds: [character.id],
  });
  const draft = (payload: Record<string, unknown> = {}) =>
    app.inject({
      method: "POST",
      url: "/api/conversation/schedule/draft",
      payload: { characterId: character.id, mode: "week", schedule, ...payload },
    });
  content = JSON.stringify({ ...schedule, talkativeness: 99 });
  let response = await draft();
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(requests.at(-1)?.model, "default-model", "Character editing defaults to the configured language model");
  assert.equal(response.json().schedule.talkativeness, 37, "Generation preserves tuned autonomy settings");
  assert.equal(response.json().schedule.autonomousDailyCapOverride, 4);
  await draft({ chatId: chat.id });
  assert.equal(requests.at(-1)?.model, "schedule-model", "Chat editing inherits its connection");
  await draft({ chatId: chat.id, connectionId: defaultConnection.id });
  assert.equal(requests.at(-1)?.model, "default-model", "An explicit choice overrides the chat connection");
  await draft({ connectionId: override.id });
  assert.equal(requests.at(-1)?.model, "schedule-model", "An explicit choice works without any chat");
  await draft({ connectionId: "random" });
  assert.equal(requests.at(-1)?.model, "schedule-model");
  // The Schedules job sits between a request pick and the chat Model: request > job > chat > Main.
  const job = await connections.create({ ...base, name: "Job", model: "job-model" });
  const jobFallback = await connections.create({ ...base, name: "Job fallback", model: "job-fallback-model" });
  const appSettings = createAppSettingsStorage(db);
  const setJob = (settings: Record<string, string | null>) =>
    appSettings.set("feature-model-connections", JSON.stringify(settings));
  await setJob({ scheduleConnectionId: job.id });
  await draft();
  assert.equal(requests.at(-1)?.model, "job-model", "The Schedules job beats Main");
  await draft({ chatId: chat.id });
  assert.equal(requests.at(-1)?.model, "job-model", "The Schedules job beats the chat Model");
  await draft({ chatId: chat.id, connectionId: defaultConnection.id });
  assert.equal(requests.at(-1)?.model, "default-model", "A request pick beats the Schedules job");
  await setJob({ scheduleConnectionId: "random" });
  await draft({ chatId: chat.id });
  assert.equal(requests.at(-1)?.model, "schedule-model", "A random Schedules job draws from the random pool");
  await setJob({});
  await draft({ chatId: chat.id });
  assert.equal(requests.at(-1)?.model, "schedule-model", "Without a job the chat Model answers");
  await draft();
  assert.equal(requests.at(-1)?.model, "default-model", "Without a job or chat Model, Main answers");
  // "If it fails": a provider error retries once with the job's fallback Model.
  await setJob({ scheduleConnectionId: job.id, scheduleFallbackConnectionId: jobFallback.id });
  failingModels.add("job-model");
  let before = requests.length;
  response = await draft();
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(
    requests.slice(before).map((request) => request.model),
    ["job-model", "job-fallback-model"],
    "A failing job Model is retried once with its fallback",
  );
  failingModels.add("job-fallback-model");
  before = requests.length;
  response = await draft();
  assert.notEqual(response.statusCode, 200, "A failing fallback does not loop");
  assert.deepEqual(
    requests.slice(before).map((request) => request.model),
    ["job-model", "job-fallback-model"],
  );
  // The Agents fallback stands in only while the job has no fallback: a set one that cannot answer (here: the job
  // Model itself) leaves the failure as it is.
  const agentsFallback = await connections.create({
    ...base,
    name: "Agents fallback",
    model: "agents-fallback-model",
    fallbackForAgents: true,
  });
  failingModels.delete("job-fallback-model");
  await setJob({ scheduleConnectionId: job.id, scheduleFallbackConnectionId: job.id });
  before = requests.length;
  response = await draft();
  assert.notEqual(response.statusCode, 200, "An unusable job fallback is not replaced by the Agents fallback");
  assert.deepEqual(
    requests.slice(before).map((request) => request.model),
    ["job-model"],
  );
  await setJob({ scheduleConnectionId: job.id });
  before = requests.length;
  response = await draft();
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(
    requests.slice(before).map((request) => request.model),
    ["job-model", "agents-fallback-model"],
    "Without a job fallback the Agents fallback answers",
  );
  await connections.remove(agentsFallback.id);
  failingModels.clear();
  await setJob({});
  const beforeInvalid = requests.length;
  for (const connectionId of [media.id, "missing", {}, ""]) {
    response = await draft({ connectionId });
    assert.equal(response.statusCode, 400, response.body);
  }
  assert.equal(requests.length, beforeInvalid, "Invalid choices never call a provider or silently fall back");

  content = JSON.stringify({ blocks });
  for (const draftMode of ["rewrite", "adjust", "vary", "repair"]) {
    response = await draft({
      connectionId: override.id,
      mode: "day",
      day: "Monday",
      draftMode,
      timeZone: "Europe/Warsaw",
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(response.json().blocks, blocks);
    assert.notEqual(
      response.json().weekStart,
      schedule.weekStart,
      "A newly assembled week receives a fresh week start",
    );
    const prompt = requests.at(-1)!.messages[0].content;
    assert.match(
      prompt,
      new RegExp(`Draft action: ${draftMode.charAt(0).toUpperCase() + draftMode.slice(1)} (?:current )?day`),
    );
    assert.match(prompt, /Schedule timezone: Europe\/Warsaw/);
    assert.match(prompt, /Other days are consistency context only/);
    if (draftMode === "repair" || draftMode === "adjust")
      assert.doesNotMatch(prompt, /Do not copy it|materially different/);
  }
  content = "A quiet routine.";
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/summary",
    payload: { characterId: character.id, connectionId: override.id, schedule },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(requests.at(-1)?.model, "schedule-model", "Routine summaries use the same selected connection");

  for (const invalid of [
    "not JSON",
    '{"days": {',
    "null",
    "{}",
    '{"days":{"Monday":[]}}',
    JSON.stringify({ days: { ...schedule.days, Sunday: [{ time: "00:00-00:00" }] } }),
  ]) {
    content = invalid;
    response = await draft({ connectionId: override.id });
    assert.equal(response.statusCode, 502, `${invalid}: ${response.body}`);
    assert.equal(response.json().rawResponse, invalid, "Invalid output remains available for manual repair");
    assert.match(response.json().error, /model returned (invalid schedule JSON|an empty or invalid schedule)/);
  }
  for (const invalid of [
    "{}",
    '{"blocks": []}',
    '{"blocks": [{"time": "", "activity": "sleep"}]}',
    '{"blocks": [{"time": "later", "activity": "sleep"}]}',
    '{"blocks": [{"time": "25:00-26:75", "activity": "sleep"}]}',
  ]) {
    content = invalid;
    response = await draft({ connectionId: override.id, mode: "day", day: "Monday" });
    assert.equal(response.statusCode, 502, response.body);
  }
  for (const times of [
    ["00:00-00:00"],
    ["06:00-06:00"],
    ["22:00-06:00", "06:00-22:00"],
    ["12:00-18:00", "00:00-12:00", "18:00-00:00"],
  ]) {
    content = JSON.stringify({ blocks: times.map((time) => ({ ...blocks[0], time })) });
    response = await draft({ connectionId: override.id, mode: "day", day: "Monday" });
    assert.equal(response.statusCode, 200, response.body);
  }
  for (const times of [
    ["09:00-17:00"],
    ["00:00-08:00", "09:00-00:00"],
    ["00:00-12:00", "11:00-00:00"],
    ["00:00-12:00", "06:00-18:00"],
    ["00:00-00:00", "00:00-00:00"],
  ]) {
    const invalidBlocks = times.map((time) => ({ ...blocks[0], time }));
    for (const mode of ["day", "week"]) {
      content = JSON.stringify(
        mode === "day" ? { blocks: invalidBlocks } : { days: { ...schedule.days, Monday: invalidBlocks } },
      );
      response = await draft({ connectionId: override.id, mode, day: "Monday" });
      assert.equal(response.statusCode, 502, `Reject partial, gapped, or overlapping days: ${content}`);
    }
  }
  const callsBeforeAutomatic = requests.length;
  const automatic = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/generate",
    payload: { chatId: chat.id, automatic: true },
  });
  assert.equal(automatic.statusCode, 200, automatic.body);
  assert.equal(requests.length, callsBeforeAutomatic, "A schedule is not consent to automatic renewal");
  assert.equal(automatic.json().results[character.id].status, "renewal_disabled");

  const appAddress = await app.listen({ host: "127.0.0.1", port: 0 });
  for (const [endpoint, payload] of [
    ["draft", { characterId: character.id, mode: "week", schedule }],
    ["draft", { characterId: character.id, mode: "day", day: "Monday", schedule }],
    ["summary", { characterId: character.id, schedule }],
    ["generate", { chatId: chat.id, forceRefresh: true }],
  ] as const) {
    const started = new Promise<void>((resolve) => {
      pausedStarted = resolve;
    });
    const closed = new Promise<void>((resolve) => {
      pausedClosed = resolve;
    });
    const controller = new AbortController();
    const pending = fetch(`${appAddress}/api/conversation/schedule/${endpoint}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    }).catch(() => null);
    await started;
    const count = requests.length;
    controller.abort();
    await pending;
    let timer: ReturnType<typeof setTimeout>;
    try {
      await Promise.race([
        closed,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`${endpoint} left the provider running after disconnect`)), 3000);
        }),
      ]);
    } finally {
      clearTimeout(timer!);
    }
    assert.equal(requests.length, count, "Cancellation never retries the provider");
    pausedStarted = pausedClosed = null;
  }
  const saved = JSON.parse((await chars.getById(character.id))!.data);
  assert.deepEqual(
    saved.extensions.conversationSchedule,
    schedule,
    "Draft generation never overwrites the saved card, even on failure",
  );
  // A chat-local card projection is model context, never a replacement for
  // authored card data when the schedule's runtime state is persisted.
  const alternativeOwner = await chars.create({
    name: "Scoped routine",
    description: "BASE ROUTINE DESCRIPTION",
    personality: "BASE ROUTINE PERSONALITY",
    extensions: {
      backstory: "BASE ROUTINE BACKSTORY",
      appearance: "BASE ROUTINE APPEARANCE",
      conversationSchedule: schedule,
      conversationScheduleAutoRenew: true,
    },
  } as never);
  const alternativeChat = await chats.create({
    name: "Scoped routine chat",
    mode: "conversation",
    connectionId: override.id,
    characterIds: [alternativeOwner.id],
  });
  const otherChat = await chats.create({
    name: "Other routine chat",
    mode: "conversation",
    characterIds: [alternativeOwner.id],
  });
  const alternatives = ["description", "personality", "backstory", "appearance"].map((field) => ({
    id: `routine-${field}`,
    field,
    value: `ALTERNATIVE ROUTINE ${field}`,
    chatIds: [alternativeChat.id],
  }));
  await chars.update(alternativeOwner.id, { extensions: { cardFieldAlternatives: alternatives } } as never);
  content = JSON.stringify(schedule);
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/generate",
    payload: { chatId: alternativeChat.id, automatic: true, forceRefresh: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.json().results[alternativeOwner.id].status, "generated");
  const scopedPrompt = requests
    .at(-1)!
    .messages.map((message) => message.content)
    .join("\n");
  assert.match(scopedPrompt, /ALTERNATIVE ROUTINE description/);
  assert.match(scopedPrompt, /ALTERNATIVE ROUTINE personality/);
  const savedBase = JSON.parse((await chars.getById(alternativeOwner.id))!.data);
  assert.equal(savedBase.description, "BASE ROUTINE DESCRIPTION");
  assert.equal(savedBase.personality, "BASE ROUTINE PERSONALITY");
  assert.equal(
    savedBase.extensions.backstory,
    "BASE ROUTINE BACKSTORY",
    "Schedule renewal must not persist a chat's alternative backstory into the base card",
  );
  assert.equal(
    savedBase.extensions.appearance,
    "BASE ROUTINE APPEARANCE",
    "Schedule renewal must not persist a chat's alternative appearance into the base card",
  );
  assert.deepEqual(savedBase.extensions.cardFieldAlternatives, alternatives);
  assert.equal(
    JSON.parse((await chars.getById(alternativeOwner.id, otherChat.id))!.data).extensions.appearance,
    "BASE ROUTINE APPEARANCE",
  );
  // Linked schedules (#10508): a bulk run drafts the leader first, and the follower plans around the leader's new
  // week from this run, not the old one on its card. The order the ids arrive in does not matter.
  const weekOf = (activity: string): WeekSchedule["days"] =>
    Object.fromEntries(
      CONVERSATION_SCHEDULE_DAYS.map((day) => [day, [{ time: "00:00-00:00", activity, status: "dnd" as const }]]),
    );
  const leader = await chars.create({
    name: "Link leader",
    extensions: { conversationSchedule: { ...schedule, days: weekOf("Old leader shift") } },
  } as never);
  const follower = await chars.create({
    name: "Link follower",
    extensions: { conversationScheduleLinks: [{ characterId: leader.id, kind: "follows", note: "Same squad" }] },
  } as never);
  content = JSON.stringify({ ...schedule, days: weekOf("New leader patrol") });
  const linkedStart = requests.length;
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/generate",
    payload: { characterIds: [follower.id, leader.id], forceRefresh: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.json().results[leader.id].status, "generated");
  assert.equal(response.json().results[follower.id].status, "generated");
  const linkedPrompts = requests
    .slice(linkedStart)
    .map((request) => request.messages.map((message) => message.content).join("\n"));
  const followerAt = linkedPrompts.findIndex((prompt) => prompt.includes("Shared time with linked characters"));
  const leaderAt = linkedPrompts.findIndex(
    (prompt) => prompt.includes("Link leader") && !prompt.includes("Shared time with linked characters"),
  );
  assert.ok(leaderAt >= 0 && followerAt >= 0, "Both linked characters are drafted");
  assert.ok(leaderAt < followerAt, "The leader is drafted before the follower that plans around it");
  assert.match(linkedPrompts[followerAt]!, /Same squad/);
  assert.match(
    linkedPrompts[followerAt]!,
    /New leader patrol/,
    "The follower sees the leader's schedule from this run",
  );
  assert.doesNotMatch(linkedPrompts[followerAt]!, /Old leader shift/);

  // The editor's draft links replace the saved ones for its request: none sent, none used; a new one, used.
  const draftFor = (links: unknown) =>
    app.inject({
      method: "POST",
      url: "/api/conversation/schedule/draft",
      payload: { characterId: follower.id, mode: "week", schedule, links },
    });
  response = await draftFor([]);
  assert.equal(response.statusCode, 200, response.body);
  assert.doesNotMatch(
    requests
      .at(-1)!
      .messages.map((message) => message.content)
      .join("\n"),
    /Shared time with/,
  );
  response = await draftFor([{ characterId: character.id, kind: "together", note: "Library partners" }]);
  assert.equal(response.statusCode, 200, response.body);
  const draftPrompt = requests
    .at(-1)!
    .messages.map((message) => message.content)
    .join("\n");
  assert.match(draftPrompt, /Shared time with linked characters/);
  assert.match(draftPrompt, /Schedule fixture: they plan their days together/);
  assert.match(draftPrompt, /Library partners/);
  assert.doesNotMatch(draftPrompt, /Link leader/, "An unsaved removal already leaves the draft");

  // A partner whose stored schedule has no days map counts as unscheduled instead of failing the draft.
  const broken = await chars.create({ name: "Broken partner", extensions: { conversationSchedule: {} } } as never);
  response = await draftFor([{ characterId: broken!.id, kind: "follows", note: "Gym buddies" }]);
  assert.equal(response.statusCode, 200, response.body);
  const brokenPrompt = requests
    .at(-1)!
    .messages.map((message) => message.content)
    .join("\n");
  assert.match(brokenPrompt, /Broken partner[\s\S]*No schedule yet\./);
  assert.match(brokenPrompt, /Gym buddies/);

  // A link stored on a persona-library card still reaches the character it points at.
  const personaOwner = await chars.create(
    {
      name: "Persona roommate",
      extensions: { conversationScheduleLinks: [{ characterId: leader!.id, kind: "together", note: "Shared flat" }] },
    } as never,
    undefined,
    null,
    null,
    "persona",
  );
  assert.ok(personaOwner);
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/draft",
    payload: { characterId: leader!.id, mode: "week", schedule },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.match(
    requests
      .at(-1)!
      .messages.map((message) => message.content)
      .join("\n"),
    /Persona roommate[\s\S]*Shared flat/,
  );
  // Group plans (#10584): a run with a linked group settles the group's shared plans in one request first; every
  // member's week then gets them as fixed plans, keeps the ones it is in, and is stamped against the run's final weeks.
  const pairA = await chars.create({ name: "Pair A" } as never);
  const pairB = await chars.create({
    name: "Pair B",
    extensions: { conversationScheduleLinks: [{ characterId: pairA!.id, kind: "together", note: "Train at dawn" }] },
  } as never);
  const groupPlanReply = JSON.stringify({
    sharedPlans: [
      { days: ["Monday", "Friday"], time: "07:00-08:00", activity: "team training", members: ["Pair A", "Pair B"] },
      { days: ["Monday"], time: "09:00-10:00", activity: "solo nap", members: ["Pair A"] },
    ],
  });
  let weekCount = 0;
  respond = (prompt) => {
    if (prompt.includes("You plan the shared week")) return groupPlanReply;
    weekCount += 1;
    return JSON.stringify({ ...schedule, days: weekOf(`Week ${weekCount}`) });
  };
  const groupStart = requests.length;
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/generate",
    payload: { characterIds: [pairA!.id, pairB!.id], forceRefresh: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  const groupPrompts = requests
    .slice(groupStart)
    .map((request) => request.messages.map((message) => message.content).join("\n"));
  assert.equal(groupPrompts.length, 3, "One group plan, then one week per member");
  assert.match(groupPrompts[0]!, /You plan the shared week/);
  assert.match(groupPrompts[0]!, /Train at dawn/);
  for (const prompt of groupPrompts.slice(1)) {
    assert.match(prompt, /Plans already settled with the group/);
    assert.match(prompt, /Monday, Friday 07:00-08:00: team training \(with Pair A, Pair B\)/);
    assert.doesNotMatch(prompt, /solo nap/, "A plan with one member is no shared plan");
  }
  const savedA = JSON.parse((await chars.getById(pairA!.id))!.data).extensions.conversationSchedule as WeekSchedule;
  const savedB = JSON.parse((await chars.getById(pairB!.id))!.data).extensions.conversationSchedule as WeekSchedule;
  assert.deepEqual(
    savedA.sharedPlans?.map((plan) => plan.memberIds),
    [[pairA!.id, pairB!.id]],
  );
  assert.equal(savedA.linkStamps?.[pairB!.id], hashScheduleDays(savedB), "The first-drafted member is re-stamped");
  assert.equal(savedB.linkStamps?.[pairA!.id], hashScheduleDays(savedA));

  // A failed group plan never fails the run: the members are drafted one by one and keep the plans they saved. A
  // reply that parses but has no sharedPlans list counts as failed too.
  for (const badReply of ["not json at all", "{}"]) {
    respond = (prompt) =>
      prompt.includes("You plan the shared week") ? badReply : JSON.stringify({ ...schedule, days: weekOf("Solo") });
    response = await app.inject({
      method: "POST",
      url: "/api/conversation/schedule/generate",
      payload: { characterIds: [pairA!.id, pairB!.id], forceRefresh: true },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.json().results[pairA!.id].status, "generated");
    assert.deepEqual(
      response.json().results[pairB!.id].schedule.sharedPlans?.map((plan: { activity: string }) => plan.activity),
      ["team training"],
      `A group whose plan failed keeps its saved plans (${badReply})`,
    );
  }

  // Plans passed in for other characters never crowd this run's plans out of the 24-plan cap.
  const otherPlans = Array.from({ length: 30 }, (_, index) => ({
    activity: `other plan ${index}`,
    days: ["monday"],
    time: "10:00-11:00",
    memberIds: ["someone-else", "another-one"],
  }));
  respond = () => JSON.stringify({ ...schedule, days: weekOf("Crowded") });
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/generate",
    payload: {
      characterIds: [pairB!.id],
      forceRefresh: true,
      sharedPlans: [
        ...otherPlans,
        { activity: "late plan", days: ["tuesday"], time: "18:00-19:00", memberIds: [pairA!.id, pairB!.id] },
      ],
    },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(
    response.json().results[pairB!.id].schedule.sharedPlans?.map((plan: { activity: string }) => plan.activity),
    ["late plan"],
  );

  // The Manager settles plans once, then drafts one character per request with those plans: no second plan call.
  respond = (prompt) => (prompt.includes("You plan the shared week") ? groupPlanReply : JSON.stringify(schedule));
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/group-plan",
    payload: { characterIds: [pairA!.id, pairB!.id] },
  });
  assert.equal(response.statusCode, 200, response.body);
  const managerPlans = response.json().sharedPlans as WeekSchedule["sharedPlans"];
  assert.equal(managerPlans?.length, 1);
  const managerStart = requests.length;
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/generate",
    payload: { characterIds: [pairB!.id], forceRefresh: true, sharedPlans: managerPlans },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(requests.length - managerStart, 1, "Plans passed in are used as they are");
  assert.match(
    requests
      .at(-1)!
      .messages.map((message) => message.content)
      .join("\n"),
    /team training/,
  );
  // Drafted one per request, the first member was stamped against the second one's old week until /restamp.
  weekCount = 100;
  respond = (prompt) => {
    weekCount += 1;
    return JSON.stringify({ ...schedule, days: weekOf(`Row ${weekCount}`) });
  };
  for (const id of [pairA!.id, pairB!.id]) {
    response = await app.inject({
      method: "POST",
      url: "/api/conversation/schedule/generate",
      payload: { characterIds: [id], forceRefresh: true, sharedPlans: managerPlans },
    });
    assert.equal(response.statusCode, 200, response.body);
  }
  const weekOfCard = async (id: string) =>
    JSON.parse((await chars.getById(id))!.data).extensions.conversationSchedule as WeekSchedule;
  assert.notEqual((await weekOfCard(pairA!.id)).linkStamps?.[pairB!.id], hashScheduleDays(await weekOfCard(pairB!.id)));
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/restamp",
    payload: { characterIds: [pairA!.id, pairB!.id] },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.deepEqual(response.json().restamped, [pairA!.id]);
  assert.equal((await weekOfCard(pairA!.id)).linkStamps?.[pairB!.id], hashScheduleDays(await weekOfCard(pairB!.id)));
  assert.equal((await weekOfCard(pairA!.id)).sharedPlans?.length, 1, "Re-stamping keeps the rest of the week");
  // Redrafting one member alone keeps the plans it settled with its group, with every member named.
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/generate",
    payload: { characterIds: [pairB!.id], forceRefresh: true },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.match(
    requests
      .at(-1)!
      .messages.map((message) => message.content)
      .join("\n"),
    /team training \(with Pair A, Pair B\)/,
  );
  assert.equal((await weekOfCard(pairB!.id)).sharedPlans?.length, 1);
  // Two members named Alex: each link names the right one (by id), even though the names match.
  const alexOne = await chars.create({ name: "Alex" } as never);
  const alexTwo = await chars.create({ name: "Alex" } as never);
  const sam = await chars.create({
    name: "Sam",
    extensions: {
      conversationScheduleLinks: [
        { characterId: alexOne!.id, kind: "together", note: "first-alex-note" },
        { characterId: alexTwo!.id, kind: "together", note: "second-alex-note" },
      ],
    },
  } as never);
  let groupPrompt = "";
  respond = (prompt) => {
    groupPrompt = prompt;
    return JSON.stringify({ sharedPlans: [] });
  };
  response = await app.inject({
    method: "POST",
    url: "/api/conversation/schedule/group-plan",
    payload: { characterIds: [alexOne!.id, alexTwo!.id, sam!.id] },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.match(groupPrompt, /Sam plans together with Alex\. What they share: first-alex-note/);
  assert.match(groupPrompt, /Sam plans together with Alex \(2\)\. What they share: second-alex-note/);

  // Long cards, summaries and memories reach the planner to their end. On a window that cannot hold them they give way
  // and the rules for the answer stay complete.
  const longText = (name: string) => `${`${name} goes on. `.repeat(600)}${name}-END`;
  const partner = await chars.create({ name: "Partner", description: longText("ABOUT") } as never);
  const planner = await chars.create({
    name: "Planner",
    description: longText("CARD"),
    extensions: {
      conversationSchedule: schedule,
      conversationScheduleLinks: [{ characterId: partner!.id, kind: "together", note: "same flat" }],
      characterMemories: [{ from: "Partner", summary: longText("MEMORY"), createdAt: "2026-01-06T00:00:00.000Z" }],
    },
  } as never);
  const longChat = await chats.create({
    name: "Long schedule chat",
    mode: "conversation",
    connectionId: defaultConnection.id,
    characterIds: [planner!.id],
  });
  await chats.patchMetadata(longChat!.id, {
    daySummaries: { "02.01.2026": { summary: longText("DAY"), keyDetails: [longText("DETAIL")] } },
  });
  respond = () => JSON.stringify(schedule);
  const plannerPrompt = async () => {
    const drafted = await app.inject({
      method: "POST",
      url: "/api/conversation/schedule/generate",
      payload: { chatId: longChat!.id, characterIds: [planner!.id], forceRefresh: true },
    });
    assert.equal(drafted.statusCode, 200, drafted.body);
    return requests.at(-1)!.messages[0]!.content;
  };
  const wholePrompt = await plannerPrompt();
  for (const name of ["CARD", "ABOUT", "MEMORY", "DAY", "DETAIL"])
    assert.ok(wholePrompt.includes(`${name}-END`), `${name} arrives whole`);
  await connections.update(defaultConnection.id, { maxContext: 8192 });
  const smallPrompt = await plannerPrompt();
  assert.ok(smallPrompt.length < wholePrompt.length / 2, "shortened for the small window");
  assert.equal(smallPrompt.slice(-400), wholePrompt.slice(-400), "the rules at the end stay");
  respond = null;
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
console.log("Schedule generation routing, draft modes, response validation, and saved-data preservation passed.");
