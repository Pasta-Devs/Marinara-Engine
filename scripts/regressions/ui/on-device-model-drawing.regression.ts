// A model on this device shares its processor and graphics chip with the window (#11698), so the window draws less
// while such a model writes: the rule for "on this device", the typewriter's paints, the batched reasoning and the pace
// of a live reply that holds HTML. The avatars' rate is in avatars/avatar-stage-logic.regression.ts.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import { runNamedCases } from "../fixtures/named-cases.ts";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react") as typeof import("react");
const { renderToStaticMarkup } = requireClient("react-dom/server") as typeof import("react-dom/server");
const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
const { LOCAL_SIDECAR_CONNECTION_ID } = await import("../../../packages/shared/src/constants/defaults.js");
const { modelRunsOnThisDevice } = await import("../../../packages/client/src/lib/on-device-model.js");
const { createLiveTextPacer } = await import("../../../packages/client/src/lib/stream-pacing.js");
const { chatKeys } = await import("../../../packages/client/src/lib/chat-keys.js");
const { connectionKeys } = await import("../../../packages/client/src/hooks/use-connections.js");
const { isOnDeviceModelWriting, useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
const { useSidecarStore } = await import("../../../packages/client/src/stores/sidecar.store.js");
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");

// The page: open on this machine, with a frame clock the cases drive, so a paint count does not depend on this
// computer's speed. The hook and the audio player it loads expect the rest.
const page = { hostname: "localhost", clock: 1_000 };
const frames = new Map<number, (now: number) => void>();
let nextFrame = 1;
const events = new EventTarget();
const stored = new Map<string, string>();
Object.assign(globalThis, {
  Audio: class extends EventTarget {},
  document: Object.assign(new EventTarget(), { visibilityState: "visible", hasFocus: () => true }),
  window: globalThis,
  location: page,
  addEventListener: events.addEventListener.bind(events),
  removeEventListener: events.removeEventListener.bind(events),
  dispatchEvent: events.dispatchEvent.bind(events),
  requestAnimationFrame: (run: (now: number) => void) => {
    frames.set(nextFrame, run);
    return nextFrame++;
  },
  cancelAnimationFrame: (id: number) => frames.delete(id),
});
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  },
});
Object.defineProperty(performance, "now", { configurable: true, value: () => page.clock });
/** Draws the next frame of a 60 Hz screen. */
const drawFrame = () => {
  page.clock += 1000 / 60;
  const due = [...frames.values()];
  frames.clear();
  for (const run of due) run(page.clock);
};
const until = async (done: () => boolean, what: string) => {
  const deadline = Date.now() + 10_000;
  while (!done() && Date.now() < deadline) await sleep(2);
  assert.ok(done(), what);
};

const { getCachedGenerationConnectionId, useGenerate } =
  await import("../../../packages/client/src/hooks/use-generate.js");
const { useBackgroundAutonomousPolling } =
  await import("../../../packages/client/src/hooks/use-background-autonomous.js");

const CHAT = "chat";
const LOCAL = "local";
const CLOUD = "cloud";
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
client.setQueryData(connectionKeys.list(), [
  { id: LOCAL, baseUrl: "http://localhost:11434/v1" },
  { id: CLOUD, baseUrl: "https://models.example/v1", isDefault: "true" },
]);
client.setQueryData(chatKeys.detail(CHAT), { id: CHAT, mode: "roleplay", metadata: {}, connectionId: LOCAL });
useUIStore.setState({ enableStreaming: true, streamingSpeed: 40, reduceAmbientEffects: false });
useChatStore.setState({ activeChatId: CHAT });
let hook!: ReturnType<typeof useGenerate>;
renderToStaticMarkup(
  React.createElement(
    QueryClientProvider,
    { client },
    React.createElement(() => {
      hook = useGenerate();
      return null;
    }),
  ),
);

// The Engine's answer to /generate, sent event by event; every other request finds nothing.
let send: ((...events: [type: string, data: unknown][]) => void) | null = null;
let closeStream = () => {};
/** What the next answer's header says when the asked connection could not be used. */
let headerNotice: object | null = null;
/** What the Engine answers to other requests, by the end of their address. */
let answers: Record<string, unknown> = {};
globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
  const url = String(input);
  if (!url.endsWith("/api/generate")) {
    const known = Object.keys(answers).find((address) => url.endsWith(address));
    const answer = known ? answers[known] : url.includes("/messages") ? [] : {};
    return new Response(JSON.stringify(answer), { headers: { "content-type": "application/json" } });
  }
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const encoder = new TextEncoder();
      send = (...sent) =>
        controller.enqueue(
          encoder.encode(sent.map(([type, data]) => `data: ${JSON.stringify({ type, data })}\n\n`).join("")),
        );
      closeStream = () => controller.close();
      init?.signal?.addEventListener("abort", () => controller.error(init.signal?.reason), { once: true });
    },
  });
  const headers = new Headers({ "content-type": "text/event-stream" });
  if (headerNotice) headers.set("X-Marinara-Fallback-Used", encodeURIComponent(JSON.stringify(headerNotice)));
  return new Response(body, { headers });
}) as typeof fetch;

const localModelWrites = () => isOnDeviceModelWriting(useChatStore.getState());
const thoughtsNow = () => useChatStore.getState().thinkingBuffer;

/** Starts a reply and records each change the live row is drawn for: its text, its reasoning and the frame's time. */
async function startReply(connectionId: string, fallback: object | null = null) {
  // A case that failed can have left its reply running.
  useChatStore.getState().setAbortController(CHAT, null);
  const drawn: { text: string; thoughts: string; at: number }[] = [];
  const stopRecording = useChatStore.subscribe((state, before) => {
    if (state.streamBuffer === before.streamBuffer && state.thinkingBuffer === before.thinkingBuffer) return;
    const { streamBuffer: text, thinkingBuffer: thoughts } = state;
    if (text || thoughts) drawn.push({ text, thoughts, at: page.clock });
  });
  send = null;
  headerNotice = fallback;
  let ended = false;
  const generation = hook.generate({ chatId: CHAT, connectionId }).finally(() => (ended = true));
  await until(() => send !== null, "the reply is asked for");
  return {
    drawn,
    async write(text: string) {
      send!(["token", text]);
      await until(() => frames.size > 0, "the letters wait for a frame");
    },
    /** Draws frames until the generation is over. */
    async ends() {
      await until(() => {
        drawFrame();
        return ended;
      }, "the reply ends");
      await generation;
      stopRecording();
    },
    /** The Engine saves the reply and closes its answer. */
    async finish(content: string) {
      const saved = { id: `saved-${page.clock}`, chatId: CHAT, role: "assistant", characterId: null, content };
      const createdAt = new Date().toISOString();
      send!(["message_saved", { ...saved, activeSwipeIndex: 0, extra: {}, createdAt }], ["done", null]);
      closeStream();
      await this.ends();
    },
  };
}

const PROSE = "The lamp by the harbour door burned low, and nobody had come to fill it since the storm. ".repeat(2);
/** The live text's length after each paint that added letters, and the time between those paints. */
const paintsOf = (drawn: { text: string; at: number }[]) => ({
  letters: drawn.map(({ text }, index) => text.length - (drawn[index - 1]?.text.length ?? 0)),
  gaps: drawn.slice(1).map(({ at }, index) => at - drawn[index]!.at),
});

/** Types a reply out and gives its paints; the live text must end whole. */
async function type(reply: Awaited<ReturnType<typeof startReply>>) {
  await reply.write(PROSE);
  const start = page.clock;
  for (let frame = 0; frame < 900; frame++) drawFrame();
  await reply.finish(PROSE);
  const drawn = reply.drawn.filter(({ text }, index) => text !== reply.drawn[index - 1]?.text);
  assert.equal(drawn.at(-1)?.text, PROSE, "every letter arrives");
  return { ...paintsOf(drawn), took: drawn.at(-1)!.at - start };
}

await runNamedCases([
  {
    name: "a model counts as on this device only on the page's own machine",
    run() {
      const onThisDevice = (baseUrl: string | null, pageHostname = "localhost", connectionId = "connection") =>
        modelRunsOnThisDevice({ connectionId, baseUrl, pageHostname });
      for (const address of [
        "http://localhost:11434/v1",
        "http://LOCALHOST.:5001",
        "localhost:5001",
        "http://models.localhost:8080",
        "http://127.0.0.1:1234/v1",
        "127.0.0.53:1234",
        "http://[::1]:8080/v1",
        "http://0.0.0.0:8000",
        " http://host.docker.internal:11434 ",
        "http://host.containers.internal:11434",
      ])
        assert.equal(onThisDevice(address), true, address);
      for (const address of [
        "http://192.168.1.20:11434/v1",
        "http://10.0.0.5:5001",
        "http://172.17.0.1:11434",
        "http://100.64.0.9:11434",
        "http://workstation:11434",
        "http://workstation.local:11434",
        "http://localhost.example:11434",
        "http://127.0.0.1.example/v1",
        "https://models.example/v1?next=http://localhost",
        "http://user:localhost@models.example",
        "not an address",
        "",
        null,
      ])
        assert.equal(onThisDevice(address), false, String(address));

      // The built-in model has no address. A pool or a row the page does not know has none either.
      assert.equal(onThisDevice(null, "localhost", LOCAL_SIDECAR_CONNECTION_ID), true, "the built-in model");
      assert.equal(onThisDevice(null, "localhost", "random"), false, "a pool");
      // The same computer's browser and the desktop app open the page on one of these.
      for (const host of ["localhost", "127.0.0.1", "[::1]", "engine.localhost"])
        assert.equal(onThisDevice("http://localhost:11434", host), true, host);
      // A phone's Engine address says nothing about the phone, whatever the model's address is.
      for (const host of ["192.168.1.20", "engine.example", "workstation.local", "100.64.0.9"]) {
        assert.equal(onThisDevice("http://localhost:11434", host), false, host);
        assert.equal(onThisDevice(null, host, LOCAL_SIDECAR_CONNECTION_ID), false, host);
      }
    },
  },
  {
    name: "a model on this device types two or three letters at a time, and finishes when it did before",
    async run() {
      const local = await type(await startReply(LOCAL));
      const cloud = await type(await startReply(CLOUD));
      assert.equal(Math.max(...cloud.letters), 1, "another connection's letters still come one by one");
      assert.ok(Math.min(...local.gaps) >= 50, `at most 20 paints a second (${Math.min(...local.gaps)} ms apart)`);
      assert.ok(Math.max(...local.letters) <= 3, `up to three letters a paint (${Math.max(...local.letters)})`);
      assert.ok(local.letters.length < cloud.letters.length * 0.6, "so the live row is drawn far less often");
      assert.ok(Math.abs(local.took - cloud.took) < 200, `at the same speed (${local.took} and ${cloud.took} ms)`);
    },
  },
  {
    name: "a model on this device is writing from the start of its reply to the end",
    async run() {
      assert.equal(localModelWrites(), false, "nothing is written yet");
      const reply = await startReply(LOCAL);
      assert.equal(localModelWrites(), true, "the wait for the first word counts");
      send!(["delayed", { characters: ["Robin"], status: "dnd" }]);
      await until(() => !localModelWrites(), "a character who is busy has not asked the model yet");
      send!(["typing", { characters: ["Robin"] }]);
      await until(localModelWrites, "the model is asked now");
      await reply.write("Good evening.");
      assert.equal(localModelWrites(), true);
      await reply.finish("Good evening.");
      assert.equal(localModelWrites(), false, "the reply is over");

      const cloud = await startReply(CLOUD);
      assert.equal(localModelWrites(), false, "another connection shares nothing with this device");
      await cloud.finish("Good evening.");
    },
  },
  {
    name: "the connection that answers decides, not the one the page asked for",
    async run() {
      const chat = client.getQueryData<object>(chatKeys.detail(CHAT));
      const writesLocally = async (connectionId: string | null) => {
        const reply = await startReply(connectionId as string);
        const local = localModelWrites();
        await reply.finish("Good evening.");
        return local;
      };
      assert.equal(await writesLocally(null), true, "the chat's own Model");
      client.setQueryData(chatKeys.detail(CHAT), { ...chat, connectionId: null });
      assert.equal(await writesLocally(null), false, "Main, another machine's model here");
      const { config, modelDownloaded } = useSidecarStore.getState();
      useSidecarStore.setState({ config: { ...config, useAsMainDefault: true }, modelDownloaded: true });
      assert.equal(await writesLocally(null), true, "Main, the built-in model");
      const notLoaded = getCachedGenerationConnectionId(client, { chatId: "not loaded", connectionId: null });
      assert.equal(notLoaded, null, "a chat the page has not loaded can have any Model of its own");
      useSidecarStore.setState({ config, modelDownloaded });
      client.setQueryData(chatKeys.detail(CHAT), chat);

      const reply = await startReply(LOCAL);
      send!(["fallback_used", { category: "main", connectionId: CLOUD, agents: ["Tracker"] }]);
      send!(["fallback_used", { category: "images", connectionId: CLOUD }]);
      await reply.write("Good ");
      assert.equal(localModelWrites(), true, "an agent's or a picture's fallback does not write the reply");
      send!(["fallback_used", { category: "main", connectionId: CLOUD }]);
      await until(() => !localModelWrites(), "the fallback connection took the reply over");
      await reply.finish("Good evening.");

      // A call that failed over leaves the next character's turn to the first connection; one that is switched off does
      // not, and its notice comes in the answer's header.
      const secondTurn = ["group_turn", { characterId: "b", characterName: "Blair", index: 1 }] as [string, unknown];
      const failed = await startReply(CLOUD);
      send!(["fallback_used", { category: "main", connectionId: LOCAL, failed: { connectionId: CLOUD } }]);
      await until(localModelWrites, "the local fallback writes this turn");
      send!(secondTurn);
      await until(() => !localModelWrites(), "the next turn asks the first connection again");
      await failed.finish("Good evening.");

      const switchedOff = await startReply(CLOUD, { category: "main", connectionId: LOCAL, reason: "off" });
      await until(localModelWrites, "the local fallback writes the whole reply");
      send!(secondTurn);
      const { gaps } = await type(switchedOff);
      assert.ok(Math.min(...gaps) >= 50, `its letters keep the calmer pace (${Math.min(...gaps)} ms apart)`);
      const localOff = await startReply(LOCAL, { category: "main", connectionId: CLOUD, reason: "off" });
      await until(() => !localModelWrites(), "a cloud fallback shares nothing with this device");
      await localOff.finish("Good evening.");
    },
  },
  {
    name: "an automatic reply in another chat counts as well",
    async run() {
      const AWAY = "away";
      client.setQueryData(chatKeys.detail(AWAY), { id: AWAY, mode: "conversation", metadata: {}, connectionId: LOCAL });
      answers = {
        "/chats/autonomous-candidates": [{ id: AWAY }],
        "/conversation/autonomous/check": {
          shouldTrigger: true,
          characterIds: ["a"],
          autonomousIntentKey: "exchange_opener",
          chainExchangeReplies: false,
        },
      };
      // The server renderer runs no effects, so the poller's is kept and started here, its first wait skipped.
      const renderer = (React as unknown as Record<string, { H: object }>)[
        "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE"
      ]!;
      let startPolling!: () => () => void;
      const Poller = () => {
        const hooks = renderer.H;
        renderer.H = { ...hooks, useEffect: (effect: typeof startPolling) => (startPolling = effect) };
        useBackgroundAutonomousPolling();
        renderer.H = hooks;
        return null;
      };
      renderToStaticMarkup(React.createElement(QueryClientProvider, { client }, React.createElement(Poller)));
      const realTimeout = globalThis.setTimeout;
      let poll!: () => Promise<void>;
      globalThis.setTimeout = ((run: typeof poll) => (poll = run)) as unknown as typeof setTimeout;
      const stopPolling = startPolling();
      globalThis.setTimeout = realTimeout;
      const answered = async (fallback: object | null, local: boolean) => {
        send = null;
        headerNotice = fallback;
        // The chat is free for another reply a moment after its last one.
        for (let tries = 0; !send && tries < 500; tries++) await poll().then(() => sleep(5));
        assert.ok(send, "the character writes on its own");
        await until(() => localModelWrites() === local, `a model on this device writes it: ${local}`);
      };
      try {
        await answered(null, true);
        send!(["fallback_used", { category: "main", connectionId: CLOUD }]);
        await until(() => !localModelWrites(), "the fallback connection took the reply over");
        closeStream();
        await until(() => !useChatStore.getState().abortControllers.has(AWAY), "the reply ends");

        await answered({ category: "main", connectionId: CLOUD, reason: "off" }, false);
        send!(["fallback_used", { category: "main", connectionId: LOCAL }]);
        await until(localModelWrites, "the local fallback writes it now");
        closeStream();
        await until(() => !localModelWrites(), "the reply is over");
      } finally {
        stopPolling();
        answers = {};
        headerNotice = null;
      }
    },
  },
  {
    name: "reasoning is written ten times a second, in order and before the words it led to",
    async run() {
      const reply = await startReply(CLOUD);
      const start = Date.now();
      let thoughts = "";
      for (let step = 0; step < 400; step++) {
        const thought = `Step ${step}. `;
        thoughts += thought;
        send!(["thinking", thought]);
      }
      await until(() => thoughtsNow() !== "", "the first thought shows");
      await until(() => thoughtsNow() === thoughts, "the rest follows by a timer, without a frame or another event");
      const most = 2 + Math.ceil((Date.now() - start) / 100);
      assert.ok(reply.drawn.length <= most, `400 thoughts are drawn ${reply.drawn.length} times, at most ${most}`);

      // The last thoughts, one of them in a tag inside the text, arrive together with the first words.
      thoughts += "One more thing. That settles it.";
      send!(["thinking", "One more "], ["thinking", "thing. "], ["token", "<think>That settles it.</think>Good "]);
      await until(() => frames.size > 0, "the words wait for a frame");
      assert.equal(thoughtsNow(), thoughts, "the thoughts come first");
      await reply.finish("Good evening.");
      assert.equal(reply.drawn.find(({ text }) => text)?.thoughts, thoughts);
    },
  },
  {
    name: "a reply that ends or is stopped while it thinks keeps every thought",
    async run() {
      const ended = await startReply(CLOUD);
      send!(["thinking", "First. "], ["thinking", "Second. "], ["token", "<think>Third.</think>"]);
      await ended.finish("Good evening.");
      assert.equal(ended.drawn.at(-1)?.thoughts, "First. Second. Third.");

      // In a group each character's thoughts stay out of the next one's reply.
      const group = await startReply(CLOUD);
      send!(
        ["group_turn", { characterId: "a", characterName: "Alex", index: 0 }],
        ["thinking", "Alex wonders. "],
        ["thinking", "Alex decides."],
        ["group_turn", { characterId: "b", characterName: "Blair", index: 1 }],
        ["thinking", "Blair listens."],
      );
      await until(() => thoughtsNow().includes("Blair"), "the second character thinks");
      assert.equal(thoughtsNow(), "Blair listens.");
      assert.ok(group.drawn.some(({ thoughts }) => thoughts === "Alex wonders. Alex decides."));
      await group.finish("Good evening.");

      // Stopped as the first thought arrives, before its turn to be drawn.
      const stopped = await startReply(CLOUD);
      let kept: string | null = null;
      const stopAtFirstThought = useChatStore.subscribe((state, before) => {
        if (state.typingCharacterName || !before.typingCharacterName) return;
        stopAtFirstThought();
        useChatStore.getState().stopGeneration(CHAT);
        kept = thoughtsNow();
      });
      send!(["typing", { characters: ["Robin"] }], ["thinking", "First."]);
      await until(() => kept !== null, "the reply is stopped");
      assert.equal(kept, "First.");
      await stopped.ends();
      assert.equal(stopped.drawn.at(-1)?.thoughts, "First.");
    },
  },
  {
    name: "a live reply that shows HTML is drawn five times a second, its last piece included",
    async run() {
      const shown: string[] = [];
      let html = false;
      const live = createLiveTextPacer(
        (text) => shown.push(text),
        () => html,
      );
      let text = "";
      const write = (piece: string) => live.next((text += piece));
      for (const letter of "Plain words ") write(letter);
      assert.equal(shown.length, 12, "plain text is drawn as it comes");

      html = true;
      const start = Date.now();
      shown.length = 0;
      for (let piece = 0; piece < 60; piece++) {
        write(`<b>${piece}</b>`);
        await sleep(10);
      }
      await until(() => shown.at(-1) === text, "the last piece is drawn without another one after it");
      const most = Math.ceil((Date.now() - start) / 200);
      assert.ok(
        shown.length >= 2 && shown.length <= most,
        `60 pieces are drawn ${shown.length} times, at most ${most}`,
      );

      // A cleaned-up or shortened text replaces what is shown at once, and nothing older follows it.
      write("<i>late</i>");
      live.next("Rewritten");
      assert.equal(shown.at(-1), "Rewritten");
      const drawn = shown.length;
      live.next("Rewritten and more");
      live.stop();
      await sleep(250);
      assert.equal(shown.length, drawn, "a reply that left the screen draws nothing more");
    },
  },
]);
