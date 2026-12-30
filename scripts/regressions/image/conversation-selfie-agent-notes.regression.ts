// A character's own [selfie] in a Conversation, through the real generate route with a stand-in model and image
// service: the selfie prompt writer gets what the chat's custom agents wrote before that reply (#11185).
// - the notes reach it on a new reply and on a regenerate that reuses saved notes, also when the agent's Run Interval
//   keeps it out of that run;
// - in a group turn every replying character's selfie gets them, each told to apply them to its own subject;
// - a built-in agent's output stays out, and so do the saved notes of an agent taken out of the chat;
// - a long note is cut without dropping the next agent's, and group wording or a name in a note adds no one to the
//   picture;
// - with agents off, or no custom agent in the chat, the writer's request is the same as before.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("conversation-selfie-agent-notes");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";
process.env.LOG_LEVEL = "silent";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { characterDataSchema, replaceBuiltInAgentDefinitions } = await import("../../../packages/shared/dist/index.js");

const builtIn = (id: string, phase: "pre_generation" | "post_processing") => ({
  id,
  name: id,
  description: "Fixture",
  phase,
  enabledByDefault: true,
  category: "writer" as const,
  defaultTools: [],
  defaultSettings: {},
  defaultPromptTemplate: "",
});
replaceBuiltInAgentDefinitions([
  builtIn("illustrator", "post_processing"),
  builtIn("fixture-memory", "pre_generation"),
]);

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
/** What each agent answers, by the marker in its prompt template. */
const agentAnswers: Record<string, string> = {
  AGENT_OUTFIT: "Wearing: GREEN_RAINCOAT\nHolding: RED_UMBRELLA",
  AGENT_STYLE: "Keep replies short.",
};
const agentRuns: string[] = [];
const chatRequests: string[] = [];
/** The user message of each selfie prompt-writer request. */
const writerRequests: string[] = [];
let writerAnswer = "selfie of a person, street";
let chatAnswer = "Here you go! [selfie]";
const imagePrompts: string[] = [];
const provider = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw);
  if (request.url?.endsWith("/images/generations")) {
    imagePrompts.push(String(body.prompt));
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ data: [{ b64_json: png }] }));
    return;
  }
  const prompt = JSON.stringify(body.messages);
  const marker = Object.keys(agentAnswers).find((name) => prompt.includes(name));
  let content: string;
  if (request.url?.startsWith("/writer/")) {
    writerRequests.push(String(body.messages.at(-1).content));
    content = writerAnswer;
  } else if (marker) {
    agentRuns.push(marker);
    content = agentAnswers[marker]!;
  } else {
    chatRequests.push(prompt);
    content = chatAnswer;
  }
  if (body.stream) {
    writeEventStream(response, [
      { choices: [{ index: 0, delta: { content }, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      "[DONE]",
    ]);
    return;
  }
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
  );
});

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const chats = createChatsStorage(db);
  const agents = createAgentsStorage(db);
  const characters = createCharactersStorage(db);
  const connections = createConnectionsStorage(db);
  const textConnection = (name: string, path: string) =>
    connections.create({
      name,
      provider: "custom",
      baseUrl: `${provider.origin}${path}/v1`,
      model: "fixture",
      apiKey: "fixture",
    });
  // One agent per address, so the pipeline never folds two into one batched request.
  const text = await textConnection("Text", "/chat");
  const writer = await textConnection("Writer", "/writer");
  const image = await connections.create({
    name: "Image",
    provider: "image_generation",
    baseUrl: `${provider.origin}/v1`,
    model: "dall-e-3",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  assert.ok(text && writer && image);
  const makeAgent = async (type: string, name: string, marker: string, settings: Record<string, unknown> = {}) => {
    const connection = await textConnection(name, `/${type}`);
    const agent = await agents.create({
      type,
      name,
      phase: "pre_generation",
      connectionId: connection!.id,
      promptTemplate: marker,
      settings: { resultType: "context_injection", ...settings },
    });
    assert.ok(agent);
    return agent;
  };
  const style = await makeAgent("custom-style", "Style notes", "AGENT_STYLE");
  const outfit = await makeAgent("custom-outfit", "Outfit notes", "AGENT_OUTFIT");

  const character = async (name: string) => {
    const created = await characters.create(
      characterDataSchema.parse({ name, extensions: { appearance: `${name}_LOOK` } }),
    );
    assert.ok(created);
    return created;
  };
  const aster = await character("Aster");
  const brin = await character("Brin");

  const makeChat = async (characterIds: string[], metadata: Record<string, unknown>) => {
    const chat = await chats.create({
      name: "Selfie notes",
      mode: "conversation",
      characterIds,
      connectionId: text.id,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, {
      imageGenConnectionId: image.id,
      illustratorPromptConnectionId: writer.id,
      selfieIncludeCharacterAppearance: true,
      ...metadata,
    });
    return chat;
  };
  const turn = async (chatId: string, regenerateMessageId?: string) => {
    for (const list of [agentRuns, chatRequests, writerRequests, imagePrompts]) list.length = 0;
    if (!regenerateMessageId) await chats.createMessage({ chatId, role: "user", content: "Send me a selfie?" });
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId, regenerateMessageId },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.doesNotMatch(response.body, /"type":"(?:error|selfie_error)"/u, response.body);
    assert.ok(writerRequests.length > 0, "the reply's [selfie] ran");
    const replies = (await chats.listMessages(chatId)).filter((message) => message.role === "assistant");
    return replies.at(-1)!;
  };
  const allAgents = [style.type, outfit.type];

  // A new reply: both custom agents' notes, before the request.
  const solo = await makeChat([aster.id], { enableAgents: true, activeAgentIds: allAgents });
  const firstReply = await turn(solo.id);
  assert.deepEqual([...agentRuns].sort(), ["AGENT_OUTFIT", "AGENT_STYLE"]);
  assert.match(writerRequests[0]!, /## Outfit notes\nWearing: GREEN_RAINCOAT\nHolding: RED_UMBRELLA/u);
  assert.match(writerRequests[0]!, /## Style notes/u);
  assert.match(writerRequests[0]!, /they give for Aster, unless the selfie request below says otherwise/u);
  assert.ok(
    writerRequests[0]!.indexOf("GREEN_RAINCOAT") < writerRequests[0]!.indexOf("Generate a casual selfie"),
    "the selfie request comes last",
  );

  // A regenerate reuses the saved notes. An agent whose Run Interval keeps it out of this run still counts.
  // A built-in agent's saved output goes to the chat model only.
  const saved = JSON.parse(String(firstReply.extra)).contextInjections as Array<Record<string, unknown>>;
  assert.equal(saved.length, 2);
  await chats.updateMessageExtra(firstReply.id, {
    contextInjections: [...saved, { agentType: "fixture-memory", agentName: "Memory", text: "BUILTIN_OUTPUT" }],
  });
  await agents.update(outfit.id, { settings: { resultType: "context_injection", runInterval: 5 } });
  await turn(solo.id, firstReply.id);
  assert.equal(agentRuns.length, 0, "no agent runs again");
  assert.match(chatRequests[0]!, /GREEN_RAINCOAT/u, "the chat model gets the saved notes");
  assert.match(writerRequests[0]!, /GREEN_RAINCOAT/u, "and so does the selfie");
  assert.match(chatRequests[0]!, /BUILTIN_OUTPUT/u);
  assert.doesNotMatch(writerRequests[0]!, /BUILTIN_OUTPUT/u, "a built-in agent's output stays out of the selfie");
  await agents.update(outfit.id, { settings: { resultType: "context_injection" } });

  // Taking an agent out of the chat takes its saved notes out of the next regenerate's selfie.
  await chats.patchMetadata(solo.id, { activeAgentIds: [style.type] });
  await turn(solo.id, firstReply.id);
  assert.match(writerRequests[0]!, /## Style notes/u);
  assert.doesNotMatch(writerRequests[0]!, /GREEN_RAINCOAT/u, "a removed agent's saved notes stay out of the selfie");
  await chats.patchMetadata(solo.id, { activeAgentIds: allAgents });

  // A long note arrives whole, next to the other agent's. On a window that cannot hold it, the note gives way and the
  // request after it stays.
  agentAnswers.AGENT_STYLE = `${"Style rule. ".repeat(1_000)}STYLE_END`;
  await turn(solo.id);
  const longNote = writerRequests[0]!;
  assert.ok(longNote.includes(agentAnswers.AGENT_STYLE), "a long note arrives whole");
  assert.match(longNote, /GREEN_RAINCOAT/u, "next to the other agent's");
  await connections.update(writer.id, { maxContext: 2048 });
  await turn(solo.id);
  assert.ok(writerRequests[0]!.length < longNote.length, "the note gives way on a small window");
  assert.match(writerRequests[0]!, /Generate a casual selfie of Aster based on the current conversation context\.$/u);
  await connections.update(writer.id, { maxContext: writer.maxContext });
  agentAnswers.AGENT_STYLE = "Keep replies short.";

  // Two characters reply in one turn: each selfie gets the turn's notes, for its own sender.
  const group = await makeChat([aster.id, brin.id], {
    enableAgents: true,
    activeAgentIds: allAgents,
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
  });
  await turn(group.id);
  assert.equal(writerRequests.length, 2, "both characters sent a selfie");
  for (const name of ["Aster", "Brin"]) {
    const request = writerRequests.find((entry) => entry.includes(`they give for ${name},`));
    assert.ok(request, `${name}'s selfie applies the notes to ${name}`);
    assert.match(request, /GREEN_RAINCOAT/u);
  }

  // A writer echoing group wording or a name from a note adds no one, even with Character Exchanges on.
  const exchanges = await makeChat([aster.id, brin.id], {
    enableAgents: true,
    activeAgentIds: [outfit.type],
    characterExchanges: true,
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
  });
  for (const echoed of ["group photo, everyone together", "selfie between Aster's car and Brin's house"]) {
    writerAnswer = echoed;
    await turn(exchanges.id);
    assert.equal(imagePrompts.length, 2);
    for (const prompt of imagePrompts) {
      assert.notEqual(/Aster_LOOK/u.test(prompt), /Brin_LOOK/u.test(prompt), `one person in the picture: ${prompt}`);
    }
  }
  // A name in the selfie's own description still counts.
  chatAnswer = 'Here you go! [selfie: context="Aster and Brin at the beach"]';
  await turn(exchanges.id);
  for (const prompt of imagePrompts) {
    assert.match(prompt, /Aster_LOOK/u);
    assert.match(prompt, /Brin_LOOK/u);
  }
  chatAnswer = "Here you go! [selfie]";
  writerAnswer = "selfie of a person, street";

  // Nothing changes without a custom agent's notes: agents off, or none in the chat.
  const plain = "Generate a casual selfie of Aster based on the current conversation context.";
  for (const metadata of [
    { enableAgents: false, activeAgentIds: allAgents },
    { enableAgents: true, activeAgentIds: ["fixture-memory"] },
  ]) {
    const chat = await makeChat([aster.id], metadata);
    await turn(chat.id);
    assert.deepEqual(writerRequests, [plain]);
  }
  console.info("A character's own selfie follows the custom agents' notes for its reply.");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
