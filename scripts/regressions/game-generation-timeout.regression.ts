import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, request as httpRequest, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

// #7177: Game Master calls (new-game setup and the other Game routes) wait as long as the Text
// generation timeout says, not a fixed 5 minutes, and a reasoning model's thinking counts as
// progress. The setting's floor is 10 s, so 10 s and 20 s stand in for any value up to an hour.
// Ending a session and writing its ending again are checked through the real routes, on a fresh
// database in a temporary folder.
// #10901: a reverse proxy such as a Cloudflare Tunnel closes a request that answers nothing for 100 s. Ending a
// session answers as an event stream at once, and the summary is still saved after the client goes away. A timeout
// on that stream still gets the error handler's log line.
// #10923: a model that sends nothing at all ends in the same 504 generation_timeout as one that stops partway, on the
// event stream and the plain JSON answer, logged at warn.
// #10939: Create world and the world wizard answer the same way; world setup's Stop is the chat's generation Stop, and a
// wizard refusal's issues reach the stream. Lorebook Keeper regeneration times out with the same 504. World setup is
// refused while another generation holds the chat's Stop, and a Stop that comes once it is saving its world stops
// nothing and says so.
// #10955: with Game tasks in sequence, a Stop for a world setup still waiting its turn cancels it there and leaves the
// running one going.
process.env.CHAT_GENERATION_TIMEOUT_MS = "10000";
const dataDir = mkdtempSync(join(tmpdir(), "marinara-game-generation-timeout-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const { runGameChatComplete } = await import("../../packages/server/src/services/game/game-generation-runtime.js");
const { gameRoutes } = await import("../../packages/server/src/routes/game.routes.js");
const { generateRoutes } = await import("../../packages/server/src/routes/generate.routes.js");
const { createLLMProvider } = await import("../../packages/server/src/services/llm/provider-registry.js");
const { default: Fastify } = await import("../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const { logger } = await import("../../packages/server/src/lib/logger.js");

const QUIET_MS = 12_000; // past a 10 s setting, within a 20 s one
const chunk = (delta: Record<string, string>, finish: string | null = null) =>
  `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;

// Streams `beat` every second, then the reply. Fixed routes and delays only.
function streamReply(response: ServerResponse, beat: string) {
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.flushHeaders();
  const beats = setInterval(() => response.write(beat), 1_000);
  const reply = setTimeout(() => {
    clearInterval(beats);
    response.end(chunk({ content: "done" }, "stop") + "data: [DONE]\n\n");
  }, QUIET_MS);
  response.on("close", () => {
    clearInterval(beats);
    clearTimeout(reply);
  });
}

// #10917: the other long Game routes' model calls, held until the test lets them answer with what each route reads.
// A request that asks for a stream gets one.
const heldReplies: Record<string, string> = {
  summary: JSON.stringify({ summary: "The party went back through the tunnel." }),
  plot: JSON.stringify({ storyArc: "The tunnel runs under the capital." }),
  lore: JSON.stringify({
    entries: [{ name: "The Long Tunnel", content: "A tunnel under the mountain.", keys: ["tunnel"] }],
  }),
  recap: "Last time, the party crossed the tunnel.",
  map: JSON.stringify({
    type: "node",
    name: "The Long Tunnel",
    description: "A tunnel under the mountain.",
    nodes: [{ id: "mouth", label: "Mouth", x: 0, y: 0 }],
    edges: [],
    partyPosition: "mouth",
  }),
  setup: JSON.stringify({
    storyArc: "The tunnel hides a city.",
    worldOverview: "A mountain with a tunnel under it.",
    plotTwists: ["The tunnel was dug from the far side."],
    startingNpcs: [{ name: "Ama", description: "A guide who knows the tunnel." }],
  }),
  kit: "Not a kit.",
};
heldReplies.stopped = heldReplies.setup!;
const heldCalls = new Map<string, number>();
const releaseHeld: (() => void)[] = [];
// The held calls whose route stopped them before the test let them answer.
const heldStopped = new Set<string>();
const answer = (response: ServerResponse, streamed: boolean, content: string) =>
  streamed
    ? response
        .writeHead(200, { "content-type": "text/event-stream" })
        .end(chunk({ content }, "stop") + "data: [DONE]\n\n")
    : response
        .writeHead(200, { "content-type": "application/json" })
        .end(
          JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
        );

let conclusionRequests = 0;
// A summary that takes its time: the model answers only once the test lets it.
let summaryRequests = 0;
let writeSummary = () => {};
const server = createServer((request, response) => {
  const held = /^\/held-(\w+)\/chat\/completions$/.exec(request.url ?? "")?.[1];
  if (held) {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (part: string) => (body += part));
    request.on("end", () => {
      heldCalls.set(held, (heldCalls.get(held) ?? 0) + 1);
      const content = heldReplies[held]!;
      const streamed = JSON.parse(body).stream === true;
      if (streamed) {
        response.writeHead(200, { "content-type": "text/event-stream" });
        response.flushHeaders();
      }
      response.on("close", () => {
        if (!response.writableEnded) heldStopped.add(held);
      });
      releaseHeld.push(() => {
        if (response.destroyed) return;
        if (streamed) response.end(chunk({ content }, "stop") + "data: [DONE]\n\n");
        else answer(response, false, content);
      });
    });
    return;
  }
  // #10939: a model that never writes a setting kit, at once.
  if (request.url === "/no-kit/chat/completions") {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (part: string) => (body += part));
    request.on("end", () => answer(response, JSON.parse(body).stream === true, "Not a kit."));
    return;
  }
  request.resume();
  switch (request.url) {
    // No output for 12 s. SSE comments keep the socket busy, so only the Game wait can end it.
    case "/stalled/chat/completions":
      return streamReply(response, ": keep-alive\n\n");
    // The same silence for the session-ending routes, counted so the test knows both have started.
    case "/conclusion/chat/completions":
      conclusionRequests++;
      return streamReply(response, ": keep-alive\n\n");
    // One thought first: it restarts the Game wait before the route's own timer, so the 504 timeout ends the call.
    case "/thought/chat/completions":
      conclusionRequests++;
      streamReply(response, ": keep-alive\n\n");
      return void response.write(chunk({ reasoning_content: "thinking " }));
    case "/summary/chat/completions":
      summaryRequests++;
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.flushHeaders();
      writeSummary = () =>
        response.end(
          chunk({ content: JSON.stringify({ summary: "The party crossed the tunnel." }) }, "stop") + "data: [DONE]\n\n",
        );
      return;
    // A reasoning model (llama.cpp reasoning_content) thinking for 12 s before its first token.
    case "/thinking/chat/completions":
      return streamReply(response, chunk({ reasoning_content: "thinking " }));
    default:
      response.writeHead(404).end();
  }
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const { port } = server.address() as AddressInfo;

// By default like Game setup with streaming on: content tokens arrive through onToken. `totalCapMs` is
// like the image-prompt calls: no onToken and a fixed cap, on a provider that streams anyway.
const generate = (route: string, totalCapMs?: number) => {
  const provider = createLLMProvider("custom", `http://127.0.0.1:${port}/${route}`, "", null, null, null, false, true);
  const started = Date.now();
  return runGameChatComplete(
    provider,
    [{ role: "user", content: "Set up the game." }],
    { model: "qwen-reasoner", stream: true, ...(totalCapMs ? {} : { onToken: () => undefined }) },
    "Game setup",
    totalCapMs,
  ).then(
    (result) => ({ content: result.content, error: null, seconds: (Date.now() - started) / 1000 }),
    (error: Error) => ({ content: null, error, seconds: (Date.now() - started) / 1000 }),
  );
};

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
// As registerRoutes does: the Game routes and the generation Stop share one registry of running generations.
const activeGenerations = new Map<string, { abortController: AbortController }>();
app.decorate("activeGenerations", activeGenerations);
// Writes wait while a transaction is open: the test holds one to catch world setup as it saves its world.
let endTransaction = () => {};
await app.register(gameRoutes, { prefix: "/api/game" });
await app.register(generateRoutes, { prefix: "/api/generate" });
const warnings: unknown[][] = [];
const errors: unknown[][] = [];
const priorWarn = logger.warn;
const priorError = logger.error;
logger.warn = ((...args: unknown[]) => void warnings.push(args)) as typeof logger.warn;
logger.error = ((...args: unknown[]) => void errors.push(args)) as typeof logger.error;
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Silent Game Master",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${port}/conclusion`,
    model: "slow-gm",
    apiKey: "",
  });
  assert(connection);
  // The routes reach the model side by side, as on a server that takes several at once.
  if (connection.accountId) {
    const { createConnectionAccountsStorage } =
      await import("../../packages/server/src/services/storage/connection-accounts.storage.js");
    await createConnectionAccountsStorage(db).update(connection.accountId, { maxParallelJobs: 8 });
  }
  const chats = createChatsStorage(db);
  const gameChat = (name: string) =>
    chats.create({ name, mode: "game", characterIds: [], connectionId: connection.id });
  const playing = await gameChat("Session 1");
  const ended = await gameChat("Session 1, ended");
  const silent = await gameChat("Session 1, no answer");
  const plotting = await gameChat("Session 1, plot arcs");
  const mapping = await gameChat("Session 1, a map");
  const keeping = await gameChat("Session 1, a lorebook");
  assert(playing && ended && silent && plotting && mapping && keeping);
  await chats.patchMetadata(keeping.id, {
    gameLorebookKeeperEnabled: true,
    gamePreviousSessionSummaries: [{ sessionNumber: 1, summary: "The gate was opened." }],
  });
  await chats.patchMetadata(ended.id, { gamePreviousSessionSummaries: [{ summary: "The gate was opened." }] });
  await chats.patchMetadata(plotting.id, { gameSessionNumber: 1 });
  await chats.createMessage({ chatId: plotting.id, role: "user", characterId: null, content: "We open the gate." });
  const thinker = await createConnectionsStorage(db).create({
    name: "Thinking Game Master",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${port}/thought`,
    model: "slow-gm",
    apiKey: "",
  });
  assert(thinker);
  const thought = await chats.create({
    name: "Session 1, one thought",
    mode: "game",
    characterIds: [],
    connectionId: thinker.id,
  });
  assert(thought);
  const post = (route: string, payload: Record<string, unknown>, headers: Record<string, string> = {}) => {
    const started = Date.now();
    return app
      .inject({
        method: "POST",
        url: `/api/game/session/${route}`,
        headers,
        payload: { connectionId: connection.id, ...payload },
      })
      .then((response) => ({ response, seconds: (Date.now() - started) / 1000 }));
  };

  // Each call reads the setting when it starts, so these run side by side.
  const stalledAtTen = generate("stalled");
  const thinkingAtTen = generate("thinking");
  const concluding = post("conclude", { chatId: playing.id });
  const reconcluding = post("regenerate-conclusion", { chatId: ended.id, sessionNumber: 1 });
  const concludingAsStream = post(
    "conclude",
    { chatId: thought.id, connectionId: thinker.id },
    { accept: "text/event-stream" },
  );
  const silentAsStream = post("conclude", { chatId: silent.id }, { accept: "text/event-stream" });
  // #10917's routes time out the same way when the model never answers, Lorebook Keeper regeneration too (#10939).
  const replotting = post("update-campaign-progression", { chatId: plotting.id, sessionNumber: 1 });
  const rekeeping = post("regenerate-lorebook", { chatId: keeping.id, sessionNumber: 1 });
  const mapStarted = Date.now();
  const remapping = app
    .inject({
      method: "POST",
      url: "/api/game/map/generate",
      payload: { chatId: mapping.id, locationType: "tunnel", connectionId: connection.id },
    })
    .then((response) => ({ response, seconds: (Date.now() - mapStarted) / 1000 }));
  // The routes read the setting after loading the chat, so wait until all seven have called the model.
  for (let attempt = 0; conclusionRequests < 7; attempt++) {
    if (attempt === 250) assert.fail("the session-ending routes never called the model");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  // A JSON request joins the streamed conclusion: the error handler answers it, and logs it, itself.
  const joinedAsJson = post("conclude", { chatId: thought.id, connectionId: thinker.id });
  process.env.CHAT_GENERATION_TIMEOUT_MS = "20000";
  const stalledAtTwenty = generate("stalled");
  const thinkingUnderTotalCap = generate("thinking", 10_000);
  const [shorter, thinking, longer, capped] = await Promise.all([
    stalledAtTen,
    thinkingAtTen,
    stalledAtTwenty,
    thinkingUnderTotalCap,
  ]);

  assert.equal(shorter.error?.name, "GameGenerationTimeoutError", "a 10 s setting ends a 12 s silence");
  assert.match(shorter.error.message, /^Game setup timed out after 10 seconds$/);
  assert.deepEqual(
    { status: shorter.error.statusCode, code: shorter.error.code, params: shorter.error.params },
    { status: 504, code: "generation_timeout", params: { seconds: 10, task: "text", setting: "chat" } },
    "the timeout carries the code and the Request timeouts row the client explains (#10587)",
  );
  assert.ok(shorter.seconds < QUIET_MS / 1000, `it ends at the setting, not later (${shorter.seconds}s)`);

  assert.equal(longer.error, null, "a 20 s setting waits through the same 12 s silence");
  assert.equal(longer.content, "done");

  assert.equal(thinking.error, null, "12 s of thinking under a 10 s setting is progress, not silence");
  assert.equal(thinking.content, "done");

  assert.equal(capped.error?.name, "GameGenerationTimeoutError", "thinking does not stretch a fixed total cap");
  assert.ok(capped.seconds < QUIET_MS / 1000, `the total cap ends it on time (${capped.seconds}s)`);

  for (const [label, { response, seconds }] of [
    ["Game session conclusion", await concluding],
    ["Game session conclusion regeneration", await reconcluding],
    ["Game campaign progression update", await replotting],
    ["Game map generation", await remapping],
    ["Game lorebook keeper regeneration", await rekeeping],
  ] as const) {
    assert.equal(response.json().message, `${label} timed out after 10 seconds`, response.body);
    assert.ok(seconds < QUIET_MS / 1000, `${label} ends at the setting, not later (${seconds}s)`);
    assert.deepEqual(
      { status: response.statusCode, code: response.json().code },
      { status: 504, code: "generation_timeout" },
      `${label}: a model that never answers gets the JSON timeout, not a 500`,
    );
  }
  const lastEvent = (body: string) =>
    body
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice(6)))
      .at(-1);
  for (const [label, streamed] of [
    ["after one thought", lastEvent((await concludingAsStream).response.body)],
    ["with no output", lastEvent((await silentAsStream).response.body)],
  ] as const) {
    assert.deepEqual(
      { type: streamed?.type, status: streamed?.status, code: streamed?.data?.code },
      { type: "error", status: 504, code: "generation_timeout" },
      `the event stream times out ${label}`,
    );
  }
  assert.equal((await joinedAsJson).response.statusCode, 504);
  const conclusionLines = (lines: unknown[][]) =>
    lines.filter(([, message]) => String(message).startsWith("[game/session/conclude]"));
  assert.deepEqual(conclusionLines(errors), [], "a timeout is not logged at error");
  const conclusionWarnings = conclusionLines(warnings);
  assert.equal(conclusionWarnings.length, 2, "each timeout on an event stream is logged once, at warn");
  for (const [logged] of conclusionWarnings as [{ code?: unknown; statusCode?: unknown }][]) {
    assert.deepEqual({ code: logged.code, status: logged.statusCode }, { code: "generation_timeout", status: 504 });
  }

  // #10901, through a real socket so the client can go away the way a proxy's cut looks to the server.
  const patient = await createConnectionsStorage(db).create({
    name: "Patient Game Master",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${port}/summary`,
    model: "slow-gm",
    apiKey: "",
  });
  assert(patient);
  const tunnelled = await chats.create({
    name: "Session 1, through a tunnel",
    mode: "game",
    characterIds: [],
    connectionId: patient.id,
  });
  assert(tunnelled);
  await app.listen({ port: 0, host: "127.0.0.1" });
  const appPort = (app.server.address() as AddressInfo).port;
  const endSession = () => {
    const sent = httpRequest({
      host: "127.0.0.1",
      port: appPort,
      method: "POST",
      path: "/api/game/session/conclude",
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      agent: false, // no kept-alive socket holds the test open after it ends
    });
    const answered = new Promise<IncomingMessage>((resolve, reject) => {
      sent.once("response", resolve);
      sent.once("error", reject);
    });
    sent.end(JSON.stringify({ chatId: tunnelled.id, connectionId: patient.id, streaming: true }));
    return { sent, answered };
  };
  const within = <T>(promise: Promise<T>, label: string) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), 5_000);
      }),
    ]).finally(() => clearTimeout(timer));
  };
  const summariesOf = async () => {
    const metadata = JSON.parse((await chats.getById(tunnelled.id))!.metadata);
    return { status: metadata.gameSessionStatus, summaries: metadata.gamePreviousSessionSummaries ?? [] };
  };

  const first = endSession();
  for (let attempt = 0; summaryRequests < 1; attempt++) {
    if (attempt === 250) assert.fail("ending the session never called the model");
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const stream = await within(first.answered, "the answer waited for the summary, past a proxy's timeout");
  assert.equal(stream.statusCode, 200);
  assert.match(String(stream.headers["content-type"]), /^text\/event-stream/);
  // The proxy closes the request before the summary is written.
  first.sent.destroy();
  await new Promise((resolve) => setTimeout(resolve, 100));
  // The client tries again while the summary is still being written, then the model answers.
  const retried = app.inject({
    method: "POST",
    url: "/api/game/session/conclude",
    payload: { chatId: tunnelled.id, connectionId: patient.id, streaming: true },
  });
  writeSummary();
  const joined = await retried;
  assert.equal(joined.statusCode, 200, joined.body);
  assert.equal(joined.json().summary.summary, "The party crossed the tunnel.");
  const saved = await summariesOf();
  assert.equal(saved.status, "concluded", "the session ended after its client went away");
  assert.deepEqual(
    saved.summaries.map((summary: { summary: string }) => summary.summary),
    ["The party crossed the tunnel."],
  );

  // Coming back later reads the saved summary from the same stream; nothing is written twice.
  const later = endSession();
  const laterStream = await within(later.answered, "the later answer never came");
  let body = "";
  laterStream.setEncoding("utf8");
  for await (const part of laterStream) body += part;
  const events = body
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)));
  assert.deepEqual(events.at(-1), {
    type: "done",
    data: { summary: saved.summaries[0], alreadyConcluded: true },
  });
  assert.equal(summaryRequests, 1, "the summary was written once");
  assert.equal((await summariesOf()).summaries.length, 1);
  const endings = (await chats.listMessages(tunnelled.id)).filter((message) =>
    message.content.startsWith("**Session 1 Concluded**"),
  );
  assert.equal(endings.length, 1, "one Session Concluded message");

  // #10917: Start session, Regenerate summary, Campaign progression, Lorebook Keeper regeneration and map generation
  // answer the same way. Each stream sends a keepalive while the model works, the client goes away, and the result is
  // still saved, from one model call each.
  process.env.CHAT_GENERATION_TIMEOUT_MS = "60000"; // so only a client's leaving could stop a call
  const heldConnection = async (name: string) => {
    const created = await createConnectionsStorage(db).create({
      name: `Held ${name}`,
      provider: "custom",
      baseUrl: `http://127.0.0.1:${port}/held-${name}`,
      model: "slow-gm",
      apiKey: "",
    });
    assert(created);
    return created.id;
  };
  const oneSession = [{ sessionNumber: 1, summary: "The party crossed the tunnel." }];
  const heldChat = async (name: string, metadata: Record<string, unknown>, groupId?: string) => {
    const created = await chats.create({ name, mode: "game", characterIds: [], ...(groupId ? { groupId } : {}) });
    assert(created);
    await chats.patchMetadata(created.id, metadata);
    return created.id;
  };
  const metadataOf = async (chatId: string) => JSON.parse((await chats.getById(chatId))!.metadata);
  const regenerated = await heldChat("Regenerated", { gamePreviousSessionSummaries: oneSession });
  const plotted = await heldChat("Plotted", { gameSessionNumber: 1 });
  await chats.createMessage({ chatId: plotted, role: "user", characterId: null, content: "We walk into the tunnel." });
  const kept = await heldChat("Kept", { gameLorebookKeeperEnabled: true, gamePreviousSessionSummaries: oneSession });
  const mapped = await heldChat("Mapped", {});
  const settingUp = {
    gameSessionStatus: "setup",
    gameSetupConfig: {
      genre: "Fantasy",
      setting: "A mountain with a tunnel",
      tone: "Quiet",
      difficulty: "normal",
      playerGoals: "Cross the mountain",
      gmMode: "standalone",
      rating: "sfw",
      partyCharacterIds: [],
    },
  };
  const worldMade = await heldChat("A world, through a tunnel", settingUp);
  const worldStopped = await heldChat("A world, stopped", settingUp);
  const kitAsked = { genre: "Fantasy", setting: "A mountain with a tunnel", tone: "Quiet" };
  const gameId = "tunnel-game";
  await heldChat(
    "Tunnel Game — Session 1",
    { gameSessionNumber: 1, gameSessionStatus: "concluded", gamePreviousSessionSummaries: oneSession },
    gameId,
  );

  const openStream = (path: string, payload: Record<string, unknown>) => {
    const sent = httpRequest({
      host: "127.0.0.1",
      port: appPort,
      method: "POST",
      path: `/api/game/${path}`,
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      agent: false,
    });
    sent.on("error", () => undefined); // the test closes it
    let received = "";
    let ended = false;
    const answered = new Promise<IncomingMessage>((resolve) =>
      sent.once("response", (response) => {
        response.setEncoding("utf8");
        response.on("data", (part: string) => (received += part));
        response.on("end", () => (ended = true));
        response.on("error", () => undefined);
        resolve(response);
      }),
    );
    sent.end(JSON.stringify(payload));
    return { path, sent, answered, received: () => received, ended: () => ended };
  };
  const streams = [
    openStream("session/start", { gameId, connectionId: await heldConnection("recap") }),
    openStream("session/regenerate-conclusion", {
      chatId: regenerated,
      sessionNumber: 1,
      connectionId: await heldConnection("summary"),
    }),
    openStream("session/update-campaign-progression", {
      chatId: plotted,
      sessionNumber: 1,
      connectionId: await heldConnection("plot"),
    }),
    openStream("session/regenerate-lorebook", { chatId: kept, connectionId: await heldConnection("lore") }),
    openStream("map/generate", { chatId: mapped, locationType: "tunnel", connectionId: await heldConnection("map") }),
    // #10939: Create world and the world wizard.
    openStream("setup", { chatId: worldMade, connectionId: await heldConnection("setup"), streaming: false }),
    openStream("world-kit", { ...kitAsked, connectionId: await heldConnection("kit") }),
  ];
  // Stop (#10939): the chat's generation Stop ends world setup's model call while its stream is still open.
  const stopping = openStream("setup", {
    chatId: worldStopped,
    connectionId: await heldConnection("stopped"),
    streaming: false,
    stopId: "world-stopped",
  });
  const until = async (done: () => boolean | Promise<boolean>, seconds: number, label: string) => {
    for (const started = Date.now(); !(await done());) {
      if (Date.now() - started > seconds * 1000) assert.fail(label);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  };
  await until(
    () => heldCalls.size === streams.length + 1,
    5,
    `not every route called the model: ${[...heldCalls.keys()]}`,
  );
  for (const stream of [...streams, stopping]) {
    const response = await within(stream.answered, `${stream.path} waited for the model before answering`);
    assert.equal(response.statusCode, 200, stream.path);
    assert.match(String(response.headers["content-type"]), /^text\/event-stream/, stream.path);
  }
  // A wizard refusal's issues reach the stream's error event.
  const noKit = await createConnectionsStorage(db).create({
    name: "No kit",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${port}/no-kit`,
    model: "slow-gm",
    apiKey: "",
  });
  assert(noKit);
  const refused = openStream("world-kit", { ...kitAsked, connectionId: noKit.id });
  await until(refused.ended, 5, "the refused setting kit never ended");
  assert.deepEqual(lastEvent(refused.received()), {
    type: "error",
    status: 422,
    data: {
      error: "The model could not write a setting kit that holds together.",
      issues: ["kit: The reply was not JSON"],
    },
  });
  // The Stop names the setup by the id its request sent (#10955).
  const stopped = await app.inject({
    method: "POST",
    url: "/api/generate/abort",
    payload: { chatId: worldStopped, stopId: "world-stopped" },
  });
  assert.deepEqual(stopped.json(), { aborted: true, count: 1 }, "Stop finds the world setup");
  await until(() => heldStopped.has("stopped"), 5, "Stop did not end world setup's model call");
  await until(stopping.ended, 5, "world setup did not answer its Stop");
  assert.deepEqual(
    lastEvent(stopping.received()),
    { type: "error", status: 499, data: { error: "World setup stopped." } },
    "a stopped world setup says so",
  );
  assert.equal((await metadataOf(worldStopped)).gameSessionStatus, "setup", "a stopped world setup saves no world");
  const isGenerating = async (chatId: string) =>
    (await app.inject({ method: "GET", url: `/api/generate/status/${chatId}` })).json().active;
  assert.equal(await isGenerating(worldStopped), false, "a stopped world setup leaves the chat's generation Stop");
  // Another generation holds the chat's Stop: world setup is refused, and the other generation keeps its Stop.
  const worldBusy = await heldChat("A world, beside a reply", settingUp);
  const busyReply = { abortController: new AbortController(), backendUrl: null, messageId: null, swipeIndex: null };
  activeGenerations.set(worldBusy, busyReply);
  const busy = await app.inject({
    method: "POST",
    url: "/api/game/setup",
    payload: { chatId: worldBusy, connectionId: noKit.id, streaming: false },
  });
  assert.deepEqual({ status: busy.statusCode, code: busy.json().code }, { status: 409, code: "chat_busy" }, busy.body);
  assert.equal(activeGenerations.get(worldBusy), busyReply, "the other generation keeps the chat's Stop");
  activeGenerations.delete(worldBusy);

  // The keepalive comes every 15 s, well inside a Cloudflare Tunnel's 100.
  await until(() => streams.every((stream) => stream.received().includes(": keepalive")), 20, "no keepalive arrived");
  for (const stream of streams) stream.sent.destroy();
  await new Promise((resolve) => setTimeout(resolve, 100));
  // Player notes saved while the models work stay: each route writes its result into the metadata as it is now.
  const edited = [regenerated, plotted, kept, mapped];
  for (const chatId of edited) {
    const noted = await app.inject({
      method: "PUT",
      url: `/api/game/${chatId}/notes`,
      payload: { notes: "Mind the far end." },
    });
    assert.equal(noted.statusCode, 200, noted.body);
  }
  for (const release of releaseHeld.splice(0)) release();

  const startedSessions = async () => {
    const sessions = await chats.listByGroup(gameId);
    return sessions.filter((session) => JSON.parse(session.metadata).gameSessionNumber === 2);
  };
  // The new session is saved before its recap is asked for, and the recap message after the model answers.
  const nextSessionRecaps = async () => {
    const [nextSession] = await startedSessions();
    if (!nextSession) return [];
    const messages = await chats.listMessages(nextSession.id);
    return messages.filter((message) => message.role === "narrator").map((message) => message.content);
  };
  await until(
    async () =>
      (await startedSessions()).length === 1 &&
      (await nextSessionRecaps()).length > 0 &&
      (await metadataOf(regenerated)).gamePreviousSessionSummaries?.[0]?.summary ===
        "The party went back through the tunnel." &&
      (await metadataOf(plotted)).gameStoryArc === "The tunnel runs under the capital." &&
      (await metadataOf(kept)).gameLorebookKeeperLastRun?.status === "success" &&
      (await metadataOf(mapped)).gameMaps?.length === 1 &&
      (await metadataOf(worldMade)).gameSessionStatus === "ready",
    5,
    "a route stopped when its client went away",
  );
  assert.equal((await metadataOf(worldMade)).gameStoryArc, "The tunnel hides a city.", "the world is saved");
  // The wizard saves nothing, so it stops a call whose answer no one would read.
  assert.ok(heldStopped.has("kit"), "the world wizard stops when its client goes away");
  assert.deepEqual(await nextSessionRecaps(), [heldReplies.recap], "the next session starts with the recap");
  assert.equal((await metadataOf(kept)).gameLorebookKeeperLastRun.entryCount, 1);
  assert.equal((await metadataOf(mapped)).gameMaps[0].name, "The Long Tunnel");
  for (const chatId of edited) {
    assert.equal((await metadataOf(chatId)).gamePlayerNotes, "Mind the far end.", "notes saved during the call stay");
  }
  assert.deepEqual(
    Object.fromEntries(heldCalls),
    { recap: 1, summary: 1, plot: 1, lore: 1, map: 1, setup: 1, kit: 1, stopped: 1 },
    "one call each",
  );

  // A Stop that comes once world setup is saving its world stops nothing and says so; the world is saved.
  heldReplies.saving = heldReplies.setup!;
  const worldSaving = await heldChat("A world, saving", settingUp);
  const saving = openStream("setup", {
    chatId: worldSaving,
    connectionId: await heldConnection("saving"),
    streaming: false,
  });
  await until(() => heldCalls.has("saving"), 5, "world setup never called the model");
  // The store may start the callback after a flush in progress, so the model is released only once it holds the gate.
  let entered!: () => void;
  const holding = new Promise<void>((resolve) => (entered = resolve));
  const held = db.transaction(
    () =>
      new Promise<void>((resolve) => {
        endTransaction = resolve;
        entered();
      }),
  );
  await holding;
  for (const release of releaseHeld.splice(0)) release();
  await until(async () => !(await isGenerating(worldSaving)), 5, "world setup kept the chat's Stop while saving");
  const lateStop = await app.inject({ method: "POST", url: "/api/generate/abort", payload: { chatId: worldSaving } });
  endTransaction();
  await held;
  await until(saving.ended, 5, "world setup never answered");
  assert.equal(lateStop.json().aborted, false, "a Stop once the world is being saved stops nothing");
  assert.equal(lastEvent(saving.received())?.type, "done", "the setup answers with its world");
  assert.equal((await metadataOf(worldSaving)).gameSessionStatus, "ready", "the world is saved");

  // #10955: with Game tasks in sequence, a second world setup for the chat waits for the first. Its Stop, which names
  // it by its own id, cancels it in the queue: the first one keeps going and saves its world, and the second one never
  // calls the model.
  heldReplies.first = heldReplies.setup!;
  heldReplies.queued = heldReplies.setup!;
  const worldQueued = await heldChat("A world, queued", { ...settingUp, gameSequentialAgents: true });
  const firstSetup = openStream("setup", {
    chatId: worldQueued,
    connectionId: await heldConnection("first"),
    streaming: false,
    stopId: "first",
  });
  await until(() => heldCalls.has("first"), 5, "the first world setup never called the model");
  const queuedSetup = openStream("setup", {
    chatId: worldQueued,
    connectionId: await heldConnection("queued"),
    streaming: false,
    stopId: "queued",
  });
  const stopQueued = async () =>
    (
      await app.inject({
        method: "POST",
        url: "/api/generate/abort",
        payload: { chatId: worldQueued, stopId: "queued" },
      })
    ).json().aborted === true;
  try {
    await until(stopQueued, 5, "a Stop never found the world setup waiting its turn");
    assert.equal(await isGenerating(worldQueued), true, "the waiting setup's Stop leaves the first one running");
    for (const release of releaseHeld.splice(0)) release();
    await until(firstSetup.ended, 5, "the first world setup never answered");
    assert.equal(lastEvent(firstSetup.received())?.type, "done", "the first world setup answers with its world");
    assert.equal(heldStopped.has("first"), false, "the waiting setup's Stop left the first one's model call alone");
    await until(queuedSetup.ended, 5, "the stopped world setup never answered");
    assert.equal((await queuedSetup.answered).statusCode, 499, "the stopped world setup answers as stopped");
    assert.equal(heldCalls.has("queued"), false, "the stopped world setup never calls the model");
    assert.equal((await metadataOf(worldQueued)).gameSessionStatus, "ready", "the first setup's world is saved");
  } finally {
    // A check that failed first leaves the second setup waiting its turn; closing it lets the queue skip it.
    queuedSetup.sent.destroy();
  }
  console.log(
    "Game generations follow the Text generation timeout, thinking counts as progress, and a session ends past a proxy's timeout.",
  );
} finally {
  logger.warn = priorWarn;
  logger.error = priorError;
  writeSummary(); // a check that failed first leaves the summary waiting, and the route with it
  endTransaction();
  for (const release of releaseHeld.splice(0)) release();
  await app.close();
  await closeDB();
  server.closeAllConnections();
  await new Promise<void>((done) => server.close(() => done()));
  rmSync(dataDir, { recursive: true, force: true });
}
