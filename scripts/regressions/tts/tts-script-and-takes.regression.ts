// Behavioral regression for #10313: edited TTS emotion scripts and per-line audio takes.
import assert from "node:assert/strict";
import { ttsConfigSchema, type TTSRoleplaySpeakerSegment } from "../../../packages/shared/src/types/tts.js";
import {
  __resetTTSMemoryCacheForTests,
  deleteCachedTTSAudioKeys,
  getCachedTTSAudioBlob,
  getOrCreateCachedTTSAudioBlob,
  setCachedTTSAudioBlob,
  ttsRequestCacheKey,
} from "../../../packages/client/src/lib/tts-audio-cache.js";
import {
  __resetTTSTakesForTests,
  allocateNextLineTake,
  allocateNextLineTakes,
  applyActiveTTSTakes,
  applyTakeToTTSVoiceRequest,
  clearLineTakes,
  collectAllTakeCacheRequests,
  getActiveLineTake,
  getLineTakeState,
  getTTSTakesSnapshotVersion,
  migrateLineTakesForRequests,
  removeLineTake,
  rollbackLineTake,
  selectLineTake,
  stripTakeFromCacheKey,
  subscribeTTSTakes,
  takeCacheKey,
} from "../../../packages/client/src/lib/tts-audio-takes.js";
import { withTTSVoiceRequestCacheKeys } from "../../../packages/client/src/lib/tts-dialogue.js";
import {
  buildExtractedRoleplayTTSVoiceRequests,
  buildMessageTTSVoiceRequests,
  computeTTSSpeakerSegmentsCacheKey,
  readCachedRoleplayTTSSegments,
  saveCachedRoleplayTTSSegments,
} from "../../../packages/client/src/lib/tts-roleplay-speaker-extractor.js";
import { ttsService } from "../../../packages/client/src/lib/tts-service.js";
import { runNamedCases } from "../fixtures/named-cases.js";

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

const config = ttsConfigSchema.parse({
  source: "openai",
  voice: "alloy",
  roleplaySpeakerExtractorEnabled: true,
  roleplaySpeakerExtractorEmotionsEnabled: true,
});

function createBaseRequests(messageId = "msg-takes-1") {
  return withTTSVoiceRequestCacheKeys(
    [
      { text: "[softly] Good evening.", speaker: "Mira", voice: "alloy" },
      { text: "She sets the lantern down.", speaker: "Narrator", voice: "alloy" },
    ],
    config,
    messageId,
  );
}

async function withMockAudioAndFetch(
  fn: (ctx: { getSynthCalls: () => number; setFailNextSynth: (fail: boolean) => void }) => Promise<void>,
) {
  const originalAudio = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  const originalFetch = globalThis.fetch;
  let synthCalls = 0;
  let failNextSynth = false;

  Object.defineProperty(globalThis, "Audio", { configurable: true, value: FixtureAudio });
  globalThis.fetch = async (_url, init) => {
    if (failNextSynth) {
      failNextSynth = false;
      return new Response(JSON.stringify({ error: "Upstream voice error" }), { status: 500 });
    }
    synthCalls += 1;
    const body = JSON.parse(String(init?.body)) as Record<string, string>;
    return new Response(new Blob([`synth-${synthCalls}:${body.text}`], { type: "audio/mpeg" }));
  };

  __resetTTSMemoryCacheForTests();
  __resetTTSTakesForTests();
  try {
    await fn({
      getSynthCalls: () => synthCalls,
      setFailNextSynth: (fail) => {
        failNextSynth = fail;
      },
    });
  } finally {
    ttsService.stop();
    __resetTTSMemoryCacheForTests();
    __resetTTSTakesForTests();
    globalThis.fetch = originalFetch;
    if (originalAudio) Object.defineProperty(globalThis, "Audio", originalAudio);
    else delete (globalThis as Record<string, unknown>).Audio;
  }
}

await runNamedCases([
  {
    name: "Take 0 vs Take 1+ cache keys and alias handling",
    run: () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      const [line0] = createBaseRequests();
      assert.ok(line0);

      assert.equal(takeCacheKey(line0.cacheKey, 0), line0.cacheKey, "Take 0 keeps the base cache key");
      assert.equal(
        takeCacheKey(line0.cacheKey, 2),
        `${line0.cacheKey}:take:2`,
        "Take 1+ appends the take delimiter and index",
      );
      assert.equal(
        stripTakeFromCacheKey(`${line0.cacheKey}:take:2`),
        line0.cacheKey,
        "stripTakeFromCacheKey recovers the base cache key",
      );
      assert.equal(
        stripTakeFromCacheKey(`${line0.cacheKey}:take:notanumber`),
        `${line0.cacheKey}:take:notanumber`,
        "non-numeric suffixes are left intact",
      );

      const appliedTake0 = applyTakeToTTSVoiceRequest(line0, 0);
      assert.equal(appliedTake0.cacheKey, line0.cacheKey);
      assert.deepEqual(appliedTake0.cacheAliases, line0.cacheAliases, "Take 0 preserves text-hash aliases");

      const appliedTake1 = applyTakeToTTSVoiceRequest(line0, 1);
      assert.equal(appliedTake1.cacheKey, `${line0.cacheKey}:take:1`);
      assert.deepEqual(
        appliedTake1.cacheAliases,
        [],
        "Take 1+ drops text-hash aliases so it never collides with Take 0",
      );
    },
  },
  {
    name: "Take store lifecycle: allocate, select, rollback, remove, collectAll, clear",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      const baseRequests = createBaseRequests();
      const line0 = baseRequests[0]!;
      const line1 = baseRequests[1]!;

      let notifications = 0;
      const unsubscribe = subscribeTTSTakes(() => {
        notifications += 1;
      });
      try {
        const versionBefore = getTTSTakesSnapshotVersion();

        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });
        const firstAlloc = allocateNextLineTake(line0.cacheKey);
        assert.deepEqual(firstAlloc, { nextTake: 1, previousActiveTake: 0 });
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 1 });
        assert.equal(getActiveLineTake(line0.cacheKey), 1);
        assert.equal(notifications, 1);
        assert.equal(getTTSTakesSnapshotVersion(), versionBefore + 1);

        const secondAlloc = allocateNextLineTake(line0.cacheKey);
        assert.deepEqual(secondAlloc, { nextTake: 2, previousActiveTake: 1 });
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1, 2], activeTake: 2 });

        rollbackLineTake(line0.cacheKey, secondAlloc.nextTake, secondAlloc.previousActiveTake);
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 1 });

        selectLineTake(line0.cacheKey, 0);
        assert.equal(getActiveLineTake(line0.cacheKey), 0);
        selectLineTake(line0.cacheKey, 99);
        assert.equal(getActiveLineTake(line0.cacheKey), 0);
        selectLineTake(line0.cacheKey, 1);
        assert.equal(getActiveLineTake(line0.cacheKey), 1);

        const activeBatch = applyActiveTTSTakes(baseRequests);
        assert.equal(activeBatch[0]!.cacheKey, `${line0.cacheKey}:take:1`);
        assert.deepEqual(activeBatch[0]!.cacheAliases, []);
        assert.equal(activeBatch[1]!.cacheKey, line1.cacheKey);
        assert.deepEqual(activeBatch[1]!.cacheAliases, line1.cacheAliases);

        const blobTake0 = new Blob(["take-0"]);
        const blobTake1 = new Blob(["take-1"]);
        await getOrCreateCachedTTSAudioBlob(line0.cacheKey, async () => blobTake0, line0.cacheAliases);
        await getOrCreateCachedTTSAudioBlob(takeCacheKey(line0.cacheKey, 1), async () => blobTake1);
        await removeLineTake(line0.cacheKey, 1, line0.cacheAliases);
        assert.equal(
          await getCachedTTSAudioBlob(takeCacheKey(line0.cacheKey, 1)),
          null,
          "removed take blob is deleted",
        );
        assert.equal(await getCachedTTSAudioBlob(line0.cacheKey), blobTake0, "remaining take blob is preserved");
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });

        allocateNextLineTake(line0.cacheKey); // take 1
        allocateNextLineTake(line0.cacheKey); // take 2
        allocateNextLineTake(line1.cacheKey); // take 1
        const collected = collectAllTakeCacheRequests(baseRequests);
        assert.deepEqual(
          collected.map((entry) => entry.cacheKey),
          [
            line0.cacheKey,
            `${line0.cacheKey}:take:1`,
            `${line0.cacheKey}:take:2`,
            line1.cacheKey,
            `${line1.cacheKey}:take:1`,
          ],
        );
        assert.deepEqual(collected[0]!.cacheAliases, line0.cacheAliases);
        assert.deepEqual(collected[3]!.cacheAliases, line1.cacheAliases);

        clearLineTakes([line0.cacheKey]);
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0], activeTake: 0 });
        assert.deepEqual(getLineTakeState(line1.cacheKey), { takes: [0, 1], activeTake: 1 });
        clearLineTakes([line1.cacheKey]);
      } finally {
        unsubscribe();
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "Playback caches takes, replays Take 0 without re-synthesizing, and rolls back failed takes",
    run: async () => {
      await withMockAudioAndFetch(async ({ getSynthCalls, setFailNextSynth }) => {
        const baseRequests = createBaseRequests();
        const line0 = baseRequests[0]!;

        await ttsService.speakSequence([applyActiveTTSTakes(baseRequests)[0]!], "msg-takes-1:line:0", {
          throwOnError: true,
        });
        assert.equal(getSynthCalls(), 1, "Take 0 synthesizes once");
        assert.equal(await ttsService.hasCachedAudio(line0), true, "Take 0 reports cached");

        const goodTake = allocateNextLineTake(line0.cacheKey);
        const take1Req = applyTakeToTTSVoiceRequest(line0, goodTake.nextTake);
        assert.equal(await ttsService.hasCachedAudio(take1Req), false, "new take is uncached before synthesis");
        await ttsService.speakSequence([take1Req], "msg-takes-1:line:0", { throwOnError: true });
        assert.equal(getSynthCalls(), 2, "Take 1 synthesizes a fresh clip");
        assert.equal(await ttsService.hasCachedAudio(take1Req), true, "Take 1 is cached after synthesis");

        selectLineTake(line0.cacheKey, 0);
        await ttsService.speakSequence([applyTakeToTTSVoiceRequest(line0, 0)], "msg-takes-1:line:0", {
          throwOnError: true,
        });
        assert.equal(getSynthCalls(), 2, "switching back to Take 0 replays from cache without re-synthesizing");

        const failedTake = allocateNextLineTake(line0.cacheKey);
        const take2Req = applyTakeToTTSVoiceRequest(line0, failedTake.nextTake);
        setFailNextSynth(true);
        await assert.rejects(
          () => ttsService.speakSequence([take2Req], "msg-takes-1:line:0", { throwOnError: true }),
          /Upstream voice error/,
        );
        assert.equal(await ttsService.hasCachedAudio(take2Req), false, "failed take was not cached");
        rollbackLineTake(line0.cacheKey, failedTake.nextTake, failedTake.previousActiveTake);
        assert.deepEqual(getLineTakeState(line0.cacheKey), { takes: [0, 1], activeTake: 0 });
      });
    },
  },
  {
    name: "Edited speaker script reuses unchanged clips and survives Clear cached voice",
    run: async () => {
      await withMockAudioAndFetch(async ({ getSynthCalls }) => {
        const disabledKey = computeTTSSpeakerSegmentsCacheKey({
          text: 'Mira says, "Hello."',
          config: { ...config, roleplaySpeakerExtractorEnabled: false },
          speakers: { chatName: "Tavern", characters: ["Mira"], user: "Ash", debugMode: false },
        });
        assert.equal(disabledKey, null, "extractor key is null when extractor is disabled");

        const scriptInput = {
          text: 'Mira smiles. "Welcome back!" She closes the door.',
          config,
          speakers: { chatName: "Tavern", characters: ["Mira"], user: "Ash", messageAuthor: "Mira", debugMode: false },
        };
        const computed = computeTTSSpeakerSegmentsCacheKey(scriptInput);
        assert.ok(computed, "extractor cache key is computed when enabled");
        assert.equal(
          await readCachedRoleplayTTSSegments(computed.speakersCacheKey),
          null,
          "uncached script reads null",
        );

        const initialSegments: TTSRoleplaySpeakerSegment[] = [
          { kind: "narration", text: "Mira smiles." },
          { kind: "dialogue", speaker: "Mira", text: "[warmly] Welcome back!" },
          { kind: "narration", text: "She closes the door." },
        ];
        const savedExtracted = await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, initialSegments, {
          userEdited: false,
        });
        assert.deepEqual(savedExtracted, initialSegments);
        assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), initialSegments);

        const initialRequests = withTTSVoiceRequestCacheKeys(
          buildExtractedRoleplayTTSVoiceRequests(savedExtracted, config, "Mira"),
          config,
          "msg-script-1",
        );
        await ttsService.speakSequence(initialRequests, "msg-script-1", { throwOnError: true });
        assert.equal(getSynthCalls(), 3, "all three initial lines synthesize once");

        const editedSegments: TTSRoleplaySpeakerSegment[] = [
          initialSegments[0]!,
          { kind: "dialogue", speaker: "Mira", text: "[whispering] Welcome back!" },
          initialSegments[2]!,
        ];
        await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, editedSegments, { userEdited: true });
        assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), editedSegments);

        const rebuilt = await buildMessageTTSVoiceRequests({
          ...scriptInput,
          fallbackSpeaker: "Mira",
          cachedOnly: true,
        });
        assert.equal(rebuilt.speakersCacheKey, computed.speakersCacheKey);
        const editedRequests = withTTSVoiceRequestCacheKeys(rebuilt.requests, config, "msg-script-1");
        assert.equal(editedRequests.length, 3);
        assert.deepEqual(editedRequests[0]!.cacheAliases, initialRequests[0]!.cacheAliases);
        assert.notEqual(editedRequests[1]!.cacheKey, initialRequests[1]!.cacheKey);
        assert.deepEqual(editedRequests[2]!.cacheAliases, initialRequests[2]!.cacheAliases);

        const callsBeforeEditedPlay = getSynthCalls();
        await ttsService.speakSequence(editedRequests, "msg-script-1", { throwOnError: true });
        assert.equal(
          getSynthCalls(),
          callsBeforeEditedPlay + 1,
          "replaying after editing one line synthesizes only that edited line and reuses unchanged clips",
        );

        // Clear cached voice deletes speakersCacheKey + clips, but preserves manual user script edits.
        await ttsService.clearCachedAudio([
          ...collectAllTakeCacheRequests(editedRequests),
          { cacheKey: computed.speakersCacheKey },
        ]);
        assert.deepEqual(
          await readCachedRoleplayTTSSegments(computed.speakersCacheKey),
          editedSegments,
          "Clear cached voice preserves user-edited speaker scripts",
        );
        const afterClear = await buildMessageTTSVoiceRequests({
          ...scriptInput,
          fallbackSpeaker: "Mira",
          cachedOnly: true,
        });
        assert.equal(afterClear.requests[1]?.text, "[whispering] Welcome back!");

        // Explicit re-extraction replaces the manual edit with fresh auto-extracted segments.
        await saveCachedRoleplayTTSSegments(computed.speakersCacheKey, initialSegments, { userEdited: false });
        assert.deepEqual(await readCachedRoleplayTTSSegments(computed.speakersCacheKey), initialSegments);
        await deleteCachedTTSAudioKeys([computed.speakersCacheKey]);
        assert.equal(
          await readCachedRoleplayTTSSegments(computed.speakersCacheKey),
          null,
          "clearing auto-extracted script forgets it when no manual edit exists",
        );
      });
    },
  },
  {
    name: "Saving a script migrates unchanged lines' takes and audio across shifted indices",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        const beforeRequests = withTTSVoiceRequestCacheKeys(
          [
            { text: "Line A", speaker: "Mira", voice: "alloy" },
            { text: "Line B", speaker: "Mira", voice: "alloy" },
          ],
          config,
          "msg-shift-1",
        );
        const reqB = beforeRequests[1]!;
        const alloc = allocateNextLineTake(reqB.cacheKey);
        assert.equal(alloc.nextTake, 1);
        const take1Blob = new Blob(["line-b-take-1"]);
        const identity = "openai:alloy";
        const qualifiedOldKey = ttsRequestCacheKey(takeCacheKey(reqB.cacheKey, 1), identity);
        await setCachedTTSAudioBlob(qualifiedOldKey, take1Blob);

        // Remove Line A -> Line B moves from index 1 to index 0.
        const afterRequests = withTTSVoiceRequestCacheKeys(
          [{ text: "Line B", speaker: "Mira", voice: "alloy" }],
          config,
          "msg-shift-1",
        );
        const shiftedB = afterRequests[0]!;
        assert.notEqual(shiftedB.cacheKey, reqB.cacheKey, "index shift produces a new base key");

        await migrateLineTakesForRequests(beforeRequests, afterRequests);

        assert.deepEqual(
          getLineTakeState(shiftedB.cacheKey),
          { takes: [0, 1], activeTake: 1 },
          "shifted unchanged line keeps its take inventory and active take selection",
        );
        const qualifiedNewKey = ttsRequestCacheKey(takeCacheKey(shiftedB.cacheKey, 1), identity);
        assert.equal(
          await getCachedTTSAudioBlob(qualifiedNewKey),
          take1Blob,
          "identity-qualified Take 1 audio blob moves to the shifted key",
        );
        assert.equal(
          await getCachedTTSAudioBlob(qualifiedOldKey),
          null,
          "old identity-qualified take key is cleaned up after migration",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
  {
    name: "setCachedTTSAudioBlob invalidates an older in-flight getOrCreateCachedTTSAudioBlob write",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      try {
        const key = "tts-speaker-segments-v1:race-check";
        let signalCreatorStarted!: () => void;
        const creatorStarted = new Promise<void>((resolve) => {
          signalCreatorStarted = resolve;
        });
        let releaseInFlight!: (blob: Blob) => void;
        const pendingCreate = new Promise<Blob>((resolve) => {
          releaseInFlight = resolve;
        });

        const inFlightPromise = getOrCreateCachedTTSAudioBlob(key, () => {
          signalCreatorStarted();
          return pendingCreate;
        });
        // Wait until create() is actually running before the user replacement lands.
        await creatorStarted;

        const replacementBlob = new Blob(['{"segments":[{"kind":"narration","text":"Edited"}]}']);
        await setCachedTTSAudioBlob(key, replacementBlob);

        const staleBlob = new Blob(['{"segments":[{"kind":"narration","text":"Stale"}]}']);
        releaseInFlight(staleBlob);
        await inFlightPromise;

        assert.equal(
          await getCachedTTSAudioBlob(key),
          replacementBlob,
          "older in-flight write must not overwrite a newer replacement",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
      }
    },
  },
  {
    name: "Batch take allocation preserves all 301 lines and coordinated eviction deletes evicted take audio",
    run: async () => {
      __resetTTSMemoryCacheForTests();
      __resetTTSTakesForTests();
      try {
        // Seed an older line with a cached Take 1 audio clip first.
        const oldKey = "chat-voice-line-v2:old-msg:0:hash-old";
        allocateNextLineTake(oldKey);
        await setCachedTTSAudioBlob(takeCacheKey(oldKey, 1), new Blob(["old-take-1"]));

        // Allocate takes for a 301-line script in one batch -> none of the 301 lines may be evicted.
        const scriptKeys = Array.from({ length: 301 }, (_, idx) => `chat-voice-line-v2:big-msg:${idx}:hash-${idx}`);
        const batch = allocateNextLineTakes(scriptKeys);
        assert.equal(batch.length, 301);
        assert.deepEqual(
          getLineTakeState(scriptKeys[0]!),
          { takes: [0, 1], activeTake: 1 },
          "first line of a 301-line script keeps its take metadata",
        );
        assert.deepEqual(
          getLineTakeState(scriptKeys[300]!),
          { takes: [0, 1], activeTake: 1 },
          "last line of a 301-line script keeps its take metadata",
        );

        // Wait a microtask for coordinated audio eviction on oldKey.
        await Promise.resolve();
        assert.deepEqual(
          getLineTakeState(oldKey),
          { takes: [0], activeTake: 0 },
          "older unprotected line beyond cap is evicted",
        );
        assert.equal(
          await getCachedTTSAudioBlob(takeCacheKey(oldKey, 1)),
          null,
          "evicted line's Take 1 audio blob is deleted together with its metadata",
        );
      } finally {
        __resetTTSMemoryCacheForTests();
        __resetTTSTakesForTests();
      }
    },
  },
]);

console.log("TTS script editor & per-line audio takes regression passed");
