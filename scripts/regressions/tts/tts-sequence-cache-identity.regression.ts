// Real sequence/cache boundary with synthetic audio: no network provider or browser playback.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { ttsConfigSchema } from "../../../packages/shared/src/types/tts.js";
import {
  buildTTSVoiceRequests,
  getTTSNarratorSourceCacheKeyParts,
  withTTSVoiceRequestCacheKeys,
} from "../../../packages/client/src/lib/tts-dialogue.js";
import {
  TTS_SOUND_CUE_WAIT_MS,
  ttsService,
  type TTSSpeakRequest,
} from "../../../packages/client/src/lib/tts-service.js";
import {
  buildExtractedRoleplayTTSVoiceRequests,
  buildMessageTTSVoiceRequests,
} from "../../../packages/client/src/lib/tts-roleplay-speaker-extractor.js";
import {
  failRoleplaySound,
  holdRoleplaySounds,
  openRoleplaySoundStream,
  placeRoleplaySoundCues,
  receiveRoleplaySound,
  roleplayTTSSoundCues,
} from "../../../packages/client/src/lib/roleplay-tts-sounds.js";
import {
  __readTTSAudioFromMemoryForTests,
  __resetTTSMemoryCacheForTests,
  __ttsMemoryCacheStatsForTests,
  setCachedTTSAudioBlob,
  TTS_EDITED_SPEAKER_SEGMENTS_KEY_PREFIX,
  deleteCachedTTSAudioKeys,
  getCachedTTSAudioBlob,
  getOrCreateCachedTTSAudioBlob,
} from "../../../packages/client/src/lib/tts-audio-cache.js";
import { queryClient } from "../../../packages/client/src/lib/query-client.js";

class FixtureAudio extends EventTarget {
  src = "";
  volume = 1;
  muted = false;
  paused = true;
  currentTime = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  async play() {
    this.paused = false;
    setTimeout(() => this.onended?.(), 0);
  }
  pause() {
    this.paused = true;
  }
  removeAttribute(name: string) {
    if (name === "src") this.src = "";
  }
  load() {}
}

const originalAudio = Object.getOwnPropertyDescriptor(globalThis, "Audio");
const originalFetch = globalThis.fetch;
const sent: Array<Record<string, string>> = [];
const failures: string[] = [];
const check = (condition: boolean, label: string) => {
  if (!condition) failures.push(label);
};
Object.defineProperty(globalThis, "Audio", { configurable: true, value: FixtureAudio });
globalThis.fetch = async (_url, init) => {
  const body = JSON.parse(String(init?.body)) as Record<string, string>;
  sent.push(body);
  return new Response(new Blob([JSON.stringify(body)], { type: "audio/mpeg" }));
};

try {
  __resetTTSMemoryCacheForTests();
  const requests: TTSSpeakRequest[] = ["First line.", "Second line."].map((text, index) => ({
    text,
    voice: "voice-a",
    cacheKey: `identity-message:${index}`,
    cacheAliases: [`identity-text:${index}`],
  }));
  const play = (lines: TTSSpeakRequest[], audioConnectionId?: string) =>
    ttsService.speakSequence(lines, "identity", { audioConnectionId, throwOnError: true });
  await play(requests, "connection-a");
  check(sent.length === 2, "initial two chunks synthesize");
  await play(requests, "connection-a");
  check(sent.length === 2, "identical source and voice reuse both chunks");
  await play(requests, "connection-b");
  check(sent.length === 4, "another explicit connection synthesizes the same text again");
  const otherVoice = requests.map((line) => ({ ...line, voice: "voice-b" }));
  await play(otherVoice, "connection-b");
  check(sent.length === 6, "another explicit voice synthesizes the same text again");
  await play(otherVoice, "");
  check(sent.length === 8, "legacy empty sentinel has a distinct cache identity");
  await play(otherVoice);
  check(sent.length === 10, "default resolution is distinct from explicit legacy settings");
  const aliases = otherVoice.map((line) => ({ ...line, cacheKey: `another:${line.cacheKey}` }));
  await play(aliases);
  check(sent.length === 10, "same-context text aliases still share synthesis");
  const keyOnlyRequests = otherVoice.map(({ cacheKey, cacheAliases }) => ({ cacheKey, cacheAliases }));
  await ttsService.clearCachedAudio(keyOnlyRequests);
  await play(otherVoice);
  check(sent.length === 12, "clearing the current primary and aliases regenerates both clips");
  await ttsService.clearCachedAudio(keyOnlyRequests);
  await play(otherVoice, "connection-b");
  check(sent.length === 14, "key-only clearing removes other source variants of the same line");
  assert.deepEqual(
    sent.map(({ audioConnectionId, voice }) => [audioConnectionId, voice]),
    [
      ...Array.from({ length: 2 }, () => ["connection-a", "voice-a"]),
      ...Array.from({ length: 2 }, () => ["connection-b", "voice-a"]),
      ...Array.from({ length: 2 }, () => ["connection-b", "voice-b"]),
      ...Array.from({ length: 2 }, () => ["", "voice-b"]),
      ...Array.from({ length: 4 }, () => [undefined, "voice-b"]),
      ...Array.from({ length: 2 }, () => ["connection-b", "voice-b"]),
    ],
    "actual synthesis requests preserve the selected source and voice, including the legacy sentinel",
  );
  check(ttsService.getState() === "idle" && ttsService.getPlayback() === null, "sequence playback cleans up");

  // 1.835: a prepared clip plays later with no second synthesis, and preparing never starts or stops playback.
  const lineOptions = { voice: "voice-a", speaker: "Mari", audioConnectionId: "connection-a" };
  const beforePrepare = sent.length;
  await ttsService.prepareAudio("Prepared line.", { ...lineOptions, cacheKey: "prepared-line" });
  check(sent.length === beforePrepare + 1, "preparing a line synthesizes it once");
  check(ttsService.getState() === "idle" && ttsService.getPlayback() === null, "preparing never starts playback");
  await ttsService.prepareAudio("Prepared line.", { ...lineOptions, cacheKey: "prepared-line" });
  await play(
    [{ text: "Prepared line.", voice: "voice-a", speaker: "Mari", cacheKey: "prepared-line" }],
    "connection-a",
  );
  check(sent.length === beforePrepare + 1, "a prepared line plays, and prepares again, from the cache");
  await ttsService.prepareAudio("Unkeyed line.", lineOptions);
  await ttsService.prepareAudio("   ", { ...lineOptions, cacheKey: "blank-line" });
  check(sent.length === beforePrepare + 1, "a line without a cacheKey or text is skipped");
  // Preparing never stops the line playing: it calls no stop(), and that line still reaches playing and ends.
  const states: string[] = [];
  const unsubscribe = ttsService.subscribe((state, activeId) => states.push(`${state}:${activeId}`));
  const stop = ttsService.stop;
  let stops = 0;
  ttsService.stop = function (this: typeof ttsService) {
    stops += 1;
    return stop.call(this);
  };
  try {
    const playing = play([{ text: "Playing line.", voice: "voice-a", cacheKey: "playing-line" }], "connection-a");
    const stopsBefore = stops;
    const preparing = ttsService.prepareAudio("Next line.", { ...lineOptions, cacheKey: "next-line" });
    check(stops === stopsBefore, "preparing a line never stops the one playing");
    await preparing;
    check(stops === stopsBefore, "nor does finishing it");
    await playing;
  } finally {
    ttsService.stop = stop;
    unsubscribe();
  }
  check(states.includes("playing:identity"), "the line playing while another is prepared still plays");
  check(sent.length === beforePrepare + 3, "a line is prepared while another plays to its end");

  // 1.858: a package's line is cleaned with the saved TTS settings Speak reads (useTTSConfig's query), so it speaks
  // the text Speak would send, and "" means nothing is left to say.
  const packageLine = "<thought>Unsaid.</thought> **Hello** [sighs] there, [main] friend.\n```js\ncode()\n```";
  check(
    ttsService.cleanSpeechText(packageLine) === "Unsaid. Hello [sighs] there, friend.",
    "before the settings load, a package's line gets the default cleanup",
  );
  const skipAsides = ttsConfigSchema.parse({
    source: "openai",
    voice: "narrator",
    dialogueOnly: false,
    skipTagContent: true,
    skipBracketedText: true,
  });
  queryClient.setQueryData(["tts", "config"], skipAsides);
  try {
    const spoken = ttsService.cleanSpeechText(packageLine);
    check(spoken === "Hello there, friend.", "a package's line skips what the saved settings skip");
    check(
      spoken === buildTTSVoiceRequests(packageLine, skipAsides)[0]?.text,
      "a package's line speaks the text Speak would send",
    );
    check(ttsService.cleanSpeechText("<aside>Unsaid.</aside> [beat]") === "", "a line with nothing to say is empty");
    queryClient.setQueryData(["tts", "config"], {
      ...skipAsides,
      skipTagContent: false,
      skipBracketedText: false,
      skipCodeBlocks: false,
    });
    check(
      ttsService.cleanSpeechText(packageLine) === "Unsaid. Hello [sighs] there, friend. code()",
      "a changed setting applies to the next line",
    );
  } finally {
    queryClient.removeQueries({ queryKey: ["tts", "config"], exact: true });
  }

  // A minimal transaction fixture exercises the actual persistent-cache branch without adding a dependency.
  // The companion browser proof uses real Chromium IndexedDB; this fixture makes the regression portable in Node.
  const originalIndexedDB = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");
  const stores = new Map(["voiceLines", "voiceLineMeta"].map((name) => [name, new Map<string, any>()]));
  let denyOpen = true;
  let rejectWrites = false;
  const missFirstRead = new Set<string>();
  const db = {
    objectStoreNames: { contains: (name: string) => stores.has(name) },
    close() {},
    transaction() {
      let pending = 0;
      const tx = { oncomplete: null as (() => void) | null, objectStore };
      function request(read: () => unknown) {
        pending += 1;
        const result = { result: undefined as unknown, onsuccess: null as (() => void) | null };
        queueMicrotask(() => {
          result.result = read();
          result.onsuccess?.();
          if (--pending === 0) setTimeout(() => tx.oncomplete?.(), 0);
        });
        return result;
      }
      function objectStore(name: string) {
        const values = stores.get(name)!;
        return {
          get: (key: string) => request(() => (missFirstRead.delete(key) ? undefined : values.get(key))),
          getAllKeys: () => request(() => [...values.keys()]),
          getAll: () => request(() => [...values.values()]),
          put: (value: { key: string }) => {
            if (rejectWrites) throw new Error("Quota exceeded");
            return request(() => values.set(value.key, value));
          },
          delete: (key: string) => request(() => values.delete(key)),
        };
      }
      return tx;
    },
  };
  Object.defineProperty(globalThis, "indexedDB", {
    configurable: true,
    value: {
      open() {
        if (denyOpen) throw new Error("Storage denied");
        const request = { result: db, onsuccess: null as (() => void) | null };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    },
  });
  try {
    const old = new Blob(["old"]);
    const fresh = new Blob(["fresh"]);
    const unrelated = new Blob(["unrelated"]);
    assert.equal(await getOrCreateCachedTTSAudioBlob("denied", async () => old), old);
    assert.equal(await getCachedTTSAudioBlob("denied"), old, "denied storage falls back to memory");
    await assert.rejects(setCachedTTSAudioBlob("strict", old, { throwOnPersistError: true }), /Storage denied/);
    denyOpen = false;
    await getOrCreateCachedTTSAudioBlob("legacy", async () => old, ["legacy-text"]);
    for (const identity of ["source-a", "source-b"])
      await getOrCreateCachedTTSAudioBlob("persistent", async () => old, ["persistent-text"], identity);
    await getOrCreateCachedTTSAudioBlob("untouched", async () => unrelated, [], "other");
    __resetTTSMemoryCacheForTests();
    await deleteCachedTTSAudioKeys(["legacy", "legacy-text", "persistent", "persistent-text"]);
    for (const values of stores.values()) {
      assert.equal(values.size, 1, "persistent deletion preserves only the unrelated clip and its metadata");
      assert.ok([...values.keys()][0]?.includes("untouched"));
    }
    assert.equal(await getCachedTTSAudioBlob("legacy"), null, "legacy raw keys are deleted too");
    assert.equal(
      await getOrCreateCachedTTSAudioBlob(
        "untouched",
        async () => assert.fail("unrelated clip was purged"),
        [],
        "other",
      ),
      unrelated,
    );

    let start!: () => void;
    let finish!: (blob: Blob) => void;
    const started = new Promise<void>((resolve) => (start = resolve));
    const pending = getOrCreateCachedTTSAudioBlob(
      "pending-family",
      () => {
        start();
        return new Promise<Blob>((resolve) => (finish = resolve));
      },
      ["pending-alias"],
      "source-a",
    );
    await started;
    await deleteCachedTTSAudioKeys(["pending-family", "pending-alias"]);
    const replacement = await getOrCreateCachedTTSAudioBlob(
      "pending-family",
      async () => fresh,
      ["pending-alias"],
      "source-a",
    );
    finish(old);
    await pending;
    assert.equal(replacement, fresh, "a caller after the purge does not join the old in-flight synthesis");
    __resetTTSMemoryCacheForTests();
    assert.equal(
      await getOrCreateCachedTTSAudioBlob(
        "pending-family",
        async () => assert.fail("fresh clip is missing"),
        [],
        "source-a",
      ),
      fresh,
      "late completion cannot resurrect old audio in persistent storage",
    );

    let startEarly!: () => void;
    let finishEarly!: (blob: Blob) => void;
    const earlyStarted = new Promise<void>((resolve) => (startEarly = resolve));
    const early = getOrCreateCachedTTSAudioBlob(
      "early-family",
      () => {
        startEarly();
        return new Promise<Blob>((resolve) => (finishEarly = resolve));
      },
      ["early-alias"],
      "source-b",
    );
    await deleteCachedTTSAudioKeys(["early-family", "early-alias"]);
    await earlyStarted;
    await getOrCreateCachedTTSAudioBlob("early-family", async () => fresh, ["early-alias"], "source-b");
    finishEarly(old);
    await early;
    __resetTTSMemoryCacheForTests();
    assert.equal(
      await getOrCreateCachedTTSAudioBlob(
        "early-family",
        async () => assert.fail("early purge lost fresh audio"),
        [],
        "source-b",
      ),
      fresh,
      "a purge during initial asynchronous lookup fences later registration and persistence",
    );

    __resetTTSMemoryCacheForTests();
    const mib = 1024 * 1024;
    const clip = (size: number) => new Blob([new Uint8Array(size * mib)]);
    const shared = clip(2);
    await getOrCreateCachedTTSAudioBlob("cached", async () => shared, ["cached-alias"]);
    await setCachedTTSAudioBlob("older", clip(2));
    assert.deepEqual(__ttsMemoryCacheStatsForTests(), { entries: 3, bytes: 4 * mib });
    assert.equal(await getCachedTTSAudioBlob("cached"), shared);
    await setCachedTTSAudioBlob("recent", clip(2));
    assert.equal(__readTTSAudioFromMemoryForTests("older"), null, "saved clips use a smaller LRU");
    assert.equal(__readTTSAudioFromMemoryForTests("cached-alias"), shared, "aliases share one byte budget");
    assert.equal((await getCachedTTSAudioBlob("older"))?.size, 2 * mib, "evicted audio replays from disk");
    assert.equal(__ttsMemoryCacheStatsForTests().bytes, 4 * mib, "replay observes the same limit");

    const noSynthesis = async () => assert.fail("the alias already has audio");
    const large = clip(5);
    await setCachedTTSAudioBlob("long", large);
    for (const primary of ["first-lookup", "second-lookup"]) {
      if (primary === "second-lookup") missFirstRead.add("long");
      assert.equal(await getOrCreateCachedTTSAudioBlob(primary, noSynthesis, ["long"]), large);
      check(__readTTSAudioFromMemoryForTests(primary) === null, primary + " leaves large saved audio on disk");
      check(__ttsMemoryCacheStatsForTests().bytes <= 4 * mib, primary + " stays within the saved clip budget");
    }

    const saving = setCachedTTSAudioBlob("saving", large);
    assert.equal(await getOrCreateCachedTTSAudioBlob("during-save", noSynthesis, ["saving"]), large);
    await saving;
    check(__readTTSAudioFromMemoryForTests("during-save") === null, "an alias follows the pending write to disk");

    let begin!: () => void;
    let complete!: (blob: Blob) => void;
    const creating = new Promise<void>((resolve) => (begin = resolve));
    const creator = getOrCreateCachedTTSAudioBlob("creator", () => {
      begin();
      return new Promise<Blob>((resolve) => (complete = resolve));
    });
    await creating;
    const joiner = getOrCreateCachedTTSAudioBlob("joiner", noSynthesis, ["creator"]);
    // The fixture resolves reads in microtasks. Let the joiner find the pending synthesis.
    await new Promise<void>((resolve) => setImmediate(resolve));
    complete(large);
    assert.equal(await creator, large);
    assert.equal(await joiner, large);
    check(__readTTSAudioFromMemoryForTests("joiner") === null, "a joiner does not restore an evicted clip");

    __resetTTSMemoryCacheForTests();
    assert.equal(await getOrCreateCachedTTSAudioBlob("small", noSynthesis, ["cached-alias"]), shared);
    assert.equal(__readTTSAudioFromMemoryForTests("small"), shared, "a small alias stays ready for replay");
    await setCachedTTSAudioBlob("latest", clip(3));
    check(__readTTSAudioFromMemoryForTests("small") === null, "a later clip can evict both keys of a saved alias");
    await deleteCachedTTSAudioKeys(["saving", "creator", "latest"]);

    const scriptKey = TTS_EDITED_SPEAKER_SEGMENTS_KEY_PREFIX + "keep";
    const script = new Blob(["edited"]);
    await setCachedTTSAudioBlob(scriptKey, script);
    const unsaved = clip(5);
    rejectWrites = true;
    await setCachedTTSAudioBlob("unsaved", unsaved);
    rejectWrites = false;
    assert.equal(await getOrCreateCachedTTSAudioBlob("fallback", noSynthesis, ["unsaved"]), unsaved);
    await setCachedTTSAudioBlob("long", unsaved);
    assert.equal(
      __readTTSAudioFromMemoryForTests("fallback"),
      unsaved,
      "another key saving the same Blob leaves the failed write's alias usable",
    );
    assert.equal((await getCachedTTSAudioBlob("long"))?.size, 5 * mib);
    assert.equal(__readTTSAudioFromMemoryForTests("long"), null, "a long saved clip stays on disk");
    assert.equal(__readTTSAudioFromMemoryForTests("unsaved"), unsaved, "a failed write keeps its only copy");
    assert.equal(__readTTSAudioFromMemoryForTests(scriptKey), script, "the clip limit leaves scripts alone");
    await deleteCachedTTSAudioKeys([
      "cached",
      "cached-alias",
      "older",
      "recent",
      "long",
      "unsaved",
      "fallback",
      scriptKey,
    ]);
  } finally {
    if (originalIndexedDB) Object.defineProperty(globalThis, "indexedDB", originalIndexedDB);
    else delete (globalThis as Record<string, unknown>).indexedDB;
  }

  const config = ttsConfigSchema.parse({ source: "openai", connectionId: "connection-a", voice: "same-voice" });
  const alternate = { ...config, connectionId: "connection-b" };
  const line = [{ text: "Native line.", voice: "same-voice" }];
  check(
    withTTSVoiceRequestCacheKeys(line, config, "message")[0]?.cacheKey !==
      withTTSVoiceRequestCacheKeys(line, alternate, "message")[0]?.cacheKey,
    "native chat keys distinguish otherwise-identical speech connections",
  );
  for (const [file, names] of [
    ["GameNarration.tsx", ["hashVoiceKey", "buildVoiceConfigSignature", "buildVoiceLineTextCacheKey"]],
    ["GameCombatUI.tsx", ["buildCombatVoiceConfigSignature"]],
  ] as const) {
    const source = ts.createSourceFile(
      file,
      readFileSync(new URL(`../../../packages/client/src/components/game/${file}`, import.meta.url), "utf8"),
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );
    const code = names.map((name) => {
      const node = source.statements.find((entry) => ts.isFunctionDeclaration(entry) && entry.name?.text === name);
      assert.ok(node, name);
      return node.getText(source);
    });
    const signature = file === "GameNarration.tsx" ? "buildVoiceConfigSignature" : "buildCombatVoiceConfigSignature";
    const compiled = ts.transpileModule(code.join("\n"), { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
    const api = new Function(
      "getTTSNarratorSourceCacheKeyParts",
      `${compiled.outputText};return {signature:${signature}${file === "GameNarration.tsx" ? ",textKey:buildVoiceLineTextCacheKey" : ""}};`,
    )(getTTSNarratorSourceCacheKeyParts) as {
      signature: (value: typeof config) => string;
      textKey?: (value: typeof config, job: { chunk: string; voice: string }) => string;
    };
    check(api.signature(config) !== api.signature(alternate), `${file} invalidates local entries on connection change`);
    if (api.textKey)
      check(
        api.textKey(config, { chunk: "Same chunk.", voice: "same-voice" }) !==
          api.textKey(alternate, { chunk: "Same chunk.", voice: "same-voice" }),
        "Game narration persistent aliases distinguish connections",
      );
  }

  // #9969: Auto-play and the Speak button build a Roleplay reply's lines with buildMessageTTSVoiceRequests. The speaker
  // extractor's answer is kept beside the clips, so tapping Speak after Auto-play asks neither it nor the voice again.
  const extractorConfig = ttsConfigSchema.parse({
    source: "openai",
    voice: "same-voice",
    roleplaySpeakerExtractorEnabled: true,
    roleplaySpeakerExtractorEmotionsEnabled: true,
  });
  const audioFetch = globalThis.fetch;
  let extractorCalls = 0;
  globalThis.fetch = async (url, init) => {
    if (!String(url).endsWith("/tts/roleplay-speaker-extractor")) return audioFetch(url, init);
    extractorCalls += 1;
    return Response.json({ segments: [{ kind: "dialogue", speaker: "Mira", text: "[warmly] Welcome back." }] });
  };
  try {
    const reply = {
      text: 'Mira looks up. "Welcome back."',
      config: extractorConfig,
      fallbackSpeaker: "Mira",
      speakers: { chatName: "Tavern", characters: ["Mira"], user: "Ash", messageAuthor: "Mira", debugMode: false },
    };
    const keyed = async (input: typeof reply & { cachedOnly?: boolean }) =>
      withTTSVoiceRequestCacheKeys((await buildMessageTTSVoiceRequests(input)).requests, extractorConfig, "reply");
    const autoplay = await keyed(reply);
    const beforeReplay = sent.length;
    await ttsService.speakSequence(autoplay, "reply");
    check(sent.length === beforeReplay + 1, "Auto-play reads the extracted line once");
    let spokenText = "";
    await ttsService.speakSequence(keyed(reply), "reply", { onChunkStart: (line) => (spokenText = line.text) });
    check(extractorCalls === 1, "Speak reuses the extractor answer Auto-play kept");
    check(spokenText === "[warmly] Welcome back.", "Speak reads the extractor's line, emotion cue included");
    check(sent.length === beforeReplay + 1, "Speak replays the clip Auto-play cached");
    const unread = await keyed({ ...reply, text: "Another reply.", cachedOnly: true });
    check(extractorCalls === 1 && unread[0]?.text === "Another reply.", "a cache-only build never asks the extractor");

    let release!: (lines: TTSSpeakRequest[]) => void;
    const preparing = ttsService.speakSequence(
      new Promise<TTSSpeakRequest[]>((resolve) => (release = resolve)),
      "pending",
    );
    check(ttsService.getState() === "loading" && ttsService.getActiveId() === "pending", "preparing lines is loading");
    ttsService.stop();
    release([{ text: "Never read.", voice: "same-voice", cacheKey: "never-read" }]);
    await preparing;
    check(ttsService.getState() === "idle" && sent.length === beforeReplay + 1, "a stop while preparing reads nothing");
  } finally {
    globalThis.fetch = audioFetch;
  }

  // #10011: a Roleplay [sound] cue plays at its place in the reading, not when its audio arrives.
  const readAll = ttsConfigSchema.parse({ source: "openai", voice: "narrator", dialogueOnly: false });
  const knockText = 'She raps on the door.  "Come in," he calls.';
  const knockPlace = [{ offset: "She raps on the door.".length, description: "three knocks" }];
  const knockLines = placeRoleplaySoundCues(buildTTSVoiceRequests(knockText, readAll), knockText, knockPlace);
  assert.deepEqual(
    knockLines.lines.map((line) => [line.text, line.voice]),
    [
      ["She raps on the door.", "narrator"],
      ['"Come in," he calls.', "narrator"],
    ],
    "a line is cut where the sound was written, keeping its voice",
  );
  assert.deepEqual(knockLines.indexes, [1], "the knock plays between the narration and the reply");
  assert.deepEqual(
    placeRoleplaySoundCues(knockLines.lines, knockText, knockPlace, false),
    knockLines,
    "lines already cut place the cue again without cutting them further",
  );
  const dialogueOnly = ttsConfigSchema.parse({ source: "openai", voice: "narrator", dialogueOnly: true });
  const skipped = '"Wait." She knocks.  She leaves. "Bye."';
  assert.deepEqual(
    placeRoleplaySoundCues(buildTTSVoiceRequests(skipped, dialogueOnly), skipped, [
      { offset: skipped.indexOf(" She leaves"), description: "knock" },
      { offset: skipped.length, description: "door" },
    ]).indexes,
    [1, 2],
    "with Only read dialogues a cue in skipped narration plays at the next spoken line, and one at the end last",
  );
  const extracted = buildExtractedRoleplayTTSVoiceRequests(
    [
      { kind: "narration", text: "Mira looks up. " },
      { kind: "dialogue", speaker: "Mira", text: "[nervous] Hello. [sighs] Please sit." },
    ],
    ttsConfigSchema.parse({ source: "openai", voice: "narrator", roleplaySpeakerExtractorEmotionsEnabled: true }),
    "Mira",
  );
  const extractedText = 'Mira looks up. "Hello. Please sit."';
  assert.deepEqual(
    placeRoleplaySoundCues(extracted, extractedText, [
      { offset: extractedText.indexOf(" Please"), description: "chair" },
    ]).lines.map((line) => [line.text, line.speaker]),
    [
      ["Mira looks up.", "Narrator"],
      ["[nervous] Hello.", "Mira"],
      ["[sighs] Please sit.", "Mira"],
    ],
    "the speaker extractor's lines are cut at the cue too, with an emotion direction kept on the words it leads",
  );

  // Speech waits for each sound in order, a sound that fails is skipped at once, and a held sound never plays twice.
  const order: string[] = [];
  const soundStream = openRoleplaySoundStream();
  soundStream.saved("knock-reply");
  const releaseKnock = holdRoleplaySounds(["knock-reply"]);
  const knockReply = {
    id: "knock-reply",
    extra: {
      roleplayCommandActivity: [
        {
          command: { type: "sound", description: "three knocks" },
          raw: '[sound: description="three knocks"]',
          contentOffset: knockPlace[0]!.offset,
          contentAnchor: "She raps on the door.",
        },
        {
          command: { type: "sound", description: "a creak" },
          raw: '[sound: description="a creak"]',
          contentOffset: knockText.length,
          contentAnchor: "he calls.",
        },
      ],
    },
  };
  const knockReading = withTTSVoiceRequestCacheKeys(knockLines.lines, readAll, "knock-reply");
  const reading = ttsService.speakSequence(knockReading, "knock-reply", {
    progressive: true,
    onChunkStart: (line) => order.push(`line: ${line.text}`),
    soundCues: (lines) =>
      roleplayTTSSoundCues({
        message: knockReply,
        text: knockText,
        requests: lines,
        play: (path) => order.push(`sound: ${path}`),
      }),
  });
  setTimeout(() => {
    receiveRoleplaySound("knock-reply", "three knocks", "sfx/generated/knock.mp3", (path) =>
      order.push(`live: ${path}`),
    );
    // The creak fails while the stream is still open, so the reading goes on without it.
    setTimeout(() => failRoleplaySound("knock-reply", "a creak"), 20);
  }, 20);
  const readingStarted = Date.now();
  await reading;
  releaseKnock();
  assert.deepEqual(
    order,
    ["line: She raps on the door.", "sound: sfx/generated/knock.mp3", 'line: "Come in," he calls.'],
    "the knock plays once, between the lines, and the creak that failed is skipped",
  );
  check(Date.now() - readingStarted < TTS_SOUND_CUE_WAIT_MS, "a failed sound does not hold the reading");
  const knockCue = (id: string) =>
    roleplayTTSSoundCues({ message: { ...knockReply, id }, text: knockText, requests: knockLines.lines, play() {} })[0]!
      .ready;
  const settledSoon = (ready: Promise<unknown>) =>
    Promise.race([ready, new Promise((resolve) => setTimeout(() => resolve("waiting"), 50))]);
  check(
    (await settledSoon(knockCue("older-reply"))) === null,
    "a sound of a reply no open stream saved is skipped at once",
  );
  soundStream.saved("quiet-reply");
  const quietCue = knockCue("quiet-reply");
  check((await settledSoon(quietCue)) === "waiting", "a sound the open stream can still bring is waited for");
  soundStream.close();
  check((await quietCue) === null, "a sound its stream closed without bringing is skipped");
  const unread: string[] = [];
  receiveRoleplaySound("unread-reply", "a bell", "sfx/generated/bell.mp3", (path) => unread.push(path));
  const releaseUnplaced = holdRoleplaySounds(["unplaced-reply"]);
  receiveRoleplaySound("unplaced-reply", "a gong", "sfx/generated/gong.mp3", (path) => unread.push(path));
  check(unread.join() === "sfx/generated/bell.mp3", "a sound plays as it comes unless a reading holds it");
  releaseUnplaced();
  check(unread.length === 2, "a held sound the reading had no place for plays when the reading ends");
  assert.deepEqual(failures, [], `Cache identity failures: ${failures.join("; ")}`);
  console.log("TTS sequence cache identity: source, voice, aliases, cleanup and native chat/Game controls passed");
} finally {
  ttsService.stop();
  __resetTTSMemoryCacheForTests();
  globalThis.fetch = originalFetch;
  if (originalAudio) Object.defineProperty(globalThis, "Audio", originalAudio);
  else delete (globalThis as Record<string, unknown>).Audio;
}
